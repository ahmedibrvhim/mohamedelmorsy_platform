// PDFs are private files in the teacher's Google Drive. The keys stay on the server.
import { Readable } from 'node:stream';
import { ADMIN_EMAILS } from '../src/admin.js';

const API_KEY = 'AIzaSyAffGPMDGvk8Xecxg786gwp_vTntLTOX8g';
const DOCS = 'https://firestore.googleapis.com/v1/projects/mohamedelmorsy/databases/(default)/documents';
const DRIVE = 'https://www.googleapis.com';

async function driveToken() {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) throw new Error(`Google token ${res.status}: ${await res.text()}`);
  return (await res.json()).access_token;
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
    const teacher = user.emailVerified && ADMIN_EMAILS.includes(user.email);
    const { action } = req.body;

    // the browser sends the file straight to Drive (Vercel accepts only small requests)
    if (action === 'upload') {
      if (!teacher) return reply(403, { message: 'للمعلم فقط.' });
      const started = await fetch(`${DRIVE}/upload/drive/v3/files?uploadType=resumable`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${await driveToken()}`,
          'Content-Type': 'application/json',
          'X-Upload-Content-Type': 'application/pdf',
          Origin: req.headers.origin,
        },
        body: JSON.stringify({ name: String(req.body.filename), mimeType: 'application/pdf' }),
      });
      if (!started.ok) throw new Error(`Drive upload ${started.status}: ${await started.text()}`);
      return reply(200, { url: started.headers.get('location') });
    }

    const { lessonId, pdfId } = req.body;
    if (![lessonId, pdfId].every((id) => /^[A-Za-z0-9]+$/.test(id))) return reply(400, {});
    // read as the caller, so firestore.rules decide who may see it
    const found = await fetch(`${DOCS}/lessons/${lessonId}/pdfs/${pdfId}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!found.ok) return reply(403, { message: 'هذا الملف غير متاح لك.' });
    const fileId = encodeURIComponent((await found.json()).fields.fileId.stringValue);
    const auth = { Authorization: `Bearer ${await driveToken()}` };

    if (action === 'open') {
      const file = await fetch(`${DRIVE}/drive/v3/files/${fileId}?alt=media`, { headers: auth });
      if (!file.ok) throw new Error(`Drive open ${file.status}`);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Cache-Control', 'private, no-store');
      // lets the viewer show how much has loaded
      const size = file.headers.get('content-length');
      if (size && !file.headers.get('content-encoding')) res.setHeader('Content-Length', size);
      return Readable.fromWeb(file.body).pipe(res);
    }
    if (action === 'remove') {
      if (!teacher) return reply(403, { message: 'للمعلم فقط.' });
      // to the Drive bin, so a mistake can be undone for 30 days
      const gone = await fetch(`${DRIVE}/drive/v3/files/${fileId}`, {
        method: 'PATCH', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }),
      });
      if (!gone.ok && gone.status !== 404) throw new Error(`Drive remove ${gone.status}`);
      return reply(200, {});
    }
    return reply(400, {});
  } catch (e) {
    console.error(e);
    return reply(500, { message: 'حدث خطأ في الخادم.' });
  }
}
