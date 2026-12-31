import { auth } from './firebase.js';

export async function askServer(body, path = '/api/bunstream') {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || `HTTP ${res.status}`), { shown: data.message });
  return data;
}

const scripts = {};
export const loadScript = (src) => (scripts[src] ||= new Promise((done, failed) => {
  const tag = Object.assign(document.createElement('script'), { src, onload: done });
  tag.onerror = () => { delete scripts[src]; tag.remove(); failed(new Error(src)); };
  document.head.append(tag);
}));

export async function uploadVideo(file, onProgress) {
  await loadScript('https://bunstream.net/js/bunstream-upload.js');
  const session = await askServer({ action: 'upload', filename: file.name, size: file.size });
  const lesson = await window.BunStreamUpload(file, session, { onProgress });
  return lesson.uuid;
}
