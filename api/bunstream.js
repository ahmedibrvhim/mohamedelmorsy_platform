// Server side (Vercel): the BunStream keys stay here and never reach the browser.
import { createHmac } from 'node:crypto';
import { ADMIN_EMAILS } from '../src/admin.js';

// the same public values as in src/firebase.js
const API_KEY = 'AIzaSyAffGPMDGvk8Xecxg786gwp_vTntLTOX8g';
const DOCS = 'https://firestore.googleapis.com/v1/projects/mohamedelmorsy/databases/(default)/documents';

export default async function handler(req, res) {
  const reply = (code, data) => res.status(code).json(data);
  if (req.method !== 'POST') return reply(405, {});
  try {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    const check = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${API_KEY}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }),
    });
    const user = check.ok && (await check.json()).users?.[0];
    if (!user) return reply(401, { message: 'سجّل الدخول مرة أخرى.' });
    const { action } = req.body;

    if (action === 'upload') {
      if (!user.emailVerified || !ADMIN_EMAILS.includes(user.email)) return reply(403, { message: 'للمعلم فقط.' });
      const { filename, size } = req.body;
      const started = await fetch('https://bunstream.net/api/v1/uploads', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.BUNSTREAM_UPLOAD_KEY}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ title: String(filename).replace(/\.[^.]+$/, ''), filename, total_size: size }),
      });
      return reply(started.status, await started.json());
    }

    if (action === 'play') {
      const { lessonId, videoId } = req.body;
      if (![lessonId, videoId].every((id) => /^[A-Za-z0-9]+$/.test(id))) return reply(400, {});
      // read as the student himself, so firestore.rules decide: his level and a running subscription
      const read = (path) => fetch(`${DOCS}/${path}`, { headers: { Authorization: `Bearer ${token}` } });
      const video = await read(`lessons/${lessonId}/videos/${videoId}`);
      if (!video.ok) return reply(403, { message: 'هذا الفيديو غير متاح لك.' });
      const uuid = (await video.json()).fields.uuid.stringValue;
      const profile = await (await read(`users/${user.localId}`)).json();
      const sid = profile.fields?.phone?.stringValue || user.email;
      const secret = process.env.BUNSTREAM_SIGNING_SECRET;
      if (!secret) throw new Error('BUNSTREAM_SIGNING_SECRET is missing');
      const exp = Math.floor(Date.now() / 1000) + 4 * 3600;
      const sig = createHmac('sha256', secret).update(`${sid}|${uuid}|${exp}`).digest('hex');
      const url = `https://play.bunstream.net/embed/${encodeURIComponent(uuid)}?${new URLSearchParams({ sid, exp, sig })}`;
      return reply(200, { url });
    }
    return reply(400, {});
  } catch (e) {
    console.error(e);
    return reply(500, { message: 'حدث خطأ في الخادم.' });
  }
}
