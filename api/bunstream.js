// Server side (Vercel): the BunStream keys stay here and never reach the browser.
import { createHmac } from 'node:crypto';
import { ADMIN_EMAILS } from '../src/admin.js';

// the same public values as in src/firebase.js
const API_KEY = 'AIzaSyAffGPMDGvk8Xecxg786gwp_vTntLTOX8g';
const DOCS = 'https://firestore.googleapis.com/v1/projects/mohamedelmorsy/databases/(default)/documents';

// BunStream's cover links work for 6 hours
const covers = new Map(); // uuid -> { url, at }

let library = { uuids: null, at: 0 };

// Every video BunStream holds now, kept for 5 minutes. null = the list could not be read whole,
// and then no video may be treated as deleted. The covers are saved on the way.
async function readLibrary() {
  if (library.uuids && Date.now() - library.at < 5 * 60e3) return library.uuids;
  const key = process.env.BUNSTREAM_READ_KEY;
  if (!key) return null;
  const uuids = new Set();
  const totals = new Set();
  let last = 1;
  for (let page = 1; page <= last; page++) {
    if (page > 40) return null;
    const res = await fetch(`https://bunstream.net/api/integration/v1/lessons?per_page=50&page=${page}`,
      { headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' } });
    if (!res.ok) { console.error('covers', res.status); return null; }
    const { data, meta } = await res.json();
    for (const l of data) {
      uuids.add(l.uuid);
      covers.set(l.uuid, { url: l.thumbnail_url, at: l.thumbnail_url ? Date.now() : 0 });
    }
    last = meta.last_page;
    totals.add(meta.total);
  }
  // a video added or removed while the pages were read could make another one be skipped
  const total = [...totals][0];
  if (!uuids.size || totals.size !== 1 || (total === undefined ? last > 1 : total !== uuids.size)) return null;
  library = { uuids, at: Date.now() };
  return uuids;
}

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
      const answer = await started.json().catch(() => ({}));
      if (!started.ok) {
        const reason = answer.message || answer.reason || answer.error || JSON.stringify(answer);
        console.error('upload', started.status, reason);
        return reply(started.status, { message: `رفض BunStream الرفع (${started.status}): ${reason}` });
      }
      return reply(started.status, answer);
    }

    if (action === 'covers') {
      const { lessonId, ids } = req.body;
      if (!Array.isArray(ids) || ids.length > 100 || ![lessonId, ...ids].every((id) => /^[A-Za-z0-9]+$/.test(id))) return reply(400, {});
      // each video is read as the caller, so he gets covers only for what he may watch
      const found = await Promise.all(ids.map(async (id) => {
        const r = await fetch(`${DOCS}/lessons/${lessonId}/videos/${id}`, { headers: { Authorization: `Bearer ${token}` } });
        if (!r.ok) return null;
        const video = await r.json();
        return [id, video.fields.uuid.stringValue, video.createTime];
      }));
      const mine = found.filter(Boolean);
      const held = await readLibrary().catch((e) => { console.error(e); return null; });
      // deleted from BunStream; a video added in the last hour may simply not be listed yet
      const gone = held ? mine.filter(([, uuid, made]) => !held.has(uuid) && Date.now() - Date.parse(made) > 3600e3).map(([id]) => id) : [];
      return reply(200, { covers: Object.fromEntries(mine.map(([id, uuid]) => [id, covers.get(uuid)?.url || null])), gone });
    }

    if (action === 'play') {
      const { lessonId, videoId } = req.body;
      if (![lessonId, videoId].every((id) => /^[A-Za-z0-9]+$/.test(id))) return reply(400, {});
      // read as the student himself, so firestore.rules decide: his level and a running subscription
      const read = (path) => fetch(`${DOCS}/${path}`, { headers: { Authorization: `Bearer ${token}` } });
      const video = await read(`lessons/${lessonId}/videos/${videoId}`);
      if (!video.ok) return reply(403, { message: 'هذا الفيديو غير متاح لك.' });
      const uuid = (await video.json()).fields.uuid.stringValue;
      let url = `https://play.bunstream.net/embed/${encodeURIComponent(uuid)}`;
      // the teacher watches with no number on the video; students get theirs, signed
      if (!(user.emailVerified && ADMIN_EMAILS.includes(user.email))) {
        const profile = await (await read(`users/${user.localId}`)).json();
        const sid = profile.fields?.phone?.stringValue || user.email;
        const secret = process.env.BUNSTREAM_SIGNING_SECRET;
        if (!secret) throw new Error('BUNSTREAM_SIGNING_SECRET is missing');
        const exp = Math.floor(Date.now() / 1000) + 4 * 3600;
        const sig = createHmac('sha256', secret).update(`${sid}|${uuid}|${exp}`).digest('hex');
        url += `?${new URLSearchParams({ sid, exp, sig })}`;
      }
      return reply(200, { url });
    }
    return reply(400, {});
  } catch (e) {
    console.error(e);
    return reply(500, { message: 'حدث خطأ في الخادم.' });
  }
}
