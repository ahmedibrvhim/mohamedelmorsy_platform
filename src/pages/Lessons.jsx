import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { addDoc, collection, deleteDoc, doc, getCount, getDoc, getDocs, query, setDoc, serverTimestamp, updateDoc, where } from 'firebase/firestore/lite';
import { db } from '../firebase.js';
import { askServer, loadScript, uploadVideo } from '../bunstream.js';
import { useAuth } from '../auth.jsx';
import { levels } from '../levels.js';
import { statusOf } from '../subscription.js';

const list = async (q) => (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }))
  .sort((a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0));
// shrinks the picture so it fits inside the Firestore document
async function toCover(file) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 640 / img.width);
  const canvas = Object.assign(document.createElement('canvas'), { width: img.width * scale, height: img.height * scale });
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  for (const q of [0.8, 0.6, 0.4, 0.25]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length < 200000) return url;
  }
  throw Object.assign(new Error('big'), { shown: 'الصورة كبيرة جدًا، اختر صورة أخرى.' });
}

// asks on the page itself: some phone browsers block the confirm() window
function DeleteButton({ onDelete, disabled, label = '🗑️ حذف' }) {
  const [sure, setSure] = useState(false);
  if (!sure) return <button type="button" className="login-btn is-quiet" disabled={disabled} onClick={() => setSure(true)}>{label}</button>;
  return (
    <>
      <button type="button" className="login-btn is-danger" disabled={disabled} onClick={() => { setSure(false); onDelete(); }}>تأكيد الحذف</button>
      <button type="button" className="login-btn is-quiet" onClick={() => setSure(false)}>إلغاء</button>
    </>
  );
}

const PART = 700000; // characters per document (Firestore allows 1 MB)
const readBase64 = (file) => new Promise((done, failed) => {
  const reader = new FileReader();
  reader.onload = () => done(reader.result.split(',')[1]);
  reader.onerror = () => failed(reader.error);
  reader.readAsDataURL(file);
});

export default function Lessons() {
  const { loading, signedIn, isAdmin, profile, subscription } = useAuth();
  const { key } = useLocation(); // changes when the sidebar link is pressed again
  const [chosen, setChosen] = useState(levels[0]);
  const level = isAdmin ? chosen : profile?.level;
  const allowed = signedIn && (isAdmin || statusOf(subscription) === 'active');
  const [lessons, setLessons] = useState(null);
  const [lesson, setLesson] = useState(null); // the open folder
  const [videos, setVideos] = useState(null);
  const [playing, setPlaying] = useState(null); // { id, url }
  const [images, setImages] = useState({}); // video id -> cover link
  const [counts, setCounts] = useState({}); // folder id -> { videos, files }
  const [files, setFiles] = useState(null); // the PDFs of the open folder
  const [ready, setReady] = useState(null); // { id, url } of a loaded PDF
  const [draft, setDraft] = useState(null); // the form: { type, id, title, details, cover, file }
  const [shownFolder, setShownFolder] = useState(true); // مجلد الدروس starts open
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');

  const fail = (e) => {
    console.error(e);
    setError(e.shown || (e.code === 'permission-denied'
      ? 'Firebase رفض العملية. انشر ملف firestore.rules الجديد.'
      : `لم تنجح العملية (${e.code || e.message}).`));
  };
  const videosOf = (id) => collection(db, 'lessons', id, 'videos');
  // a student may only ask for the videos that are shown
  async function loadVideos(folder) {
    const all = await list(isAdmin ? videosOf(folder) : query(videosOf(folder), where('hidden', '==', false)));
    // videos added before the hide button get the field, or students would not find them
    if (isAdmin) await Promise.all(all.filter((v) => v.hidden === undefined)
      .map((v) => updateDoc(doc(db, 'lessons', folder, 'videos', v.id), { hidden: false })));
    setVideos(all);
    if (all.length) askServer({ action: 'covers', lessonId: folder, ids: all.map((v) => v.id) })
      .then((r) => setImages(r.covers)).catch(console.error);
  }
  const filesOf = (id) => collection(db, 'lessons', id, 'files');
  const shownOnly = (ref) => (isAdmin ? ref : query(ref, where('hidden', '==', false)));
  const countOf = (ref) => getCount(shownOnly(ref)).then((r) => r.data().count).catch(() => null);
  const loadFiles = (folder) => list(shownOnly(filesOf(folder))).then(setFiles);
  async function loadLessons() {
    const all = await list(query(collection(db, 'lessons'), where('level', '==', level)));
    setLessons(all);
    Promise.all(all.map(async (l) => [l.id, { videos: await countOf(videosOf(l.id)), files: await countOf(filesOf(l.id)) }]))
      .then((entries) => setCounts(Object.fromEntries(entries)));
  }
  const open = (next) => {
    setLesson(next); setDraft(null); setVideos(null); setFiles(null); setReady(null); setPlaying(null); setError('');
    if (next) {
      loadVideos(next.id).catch(fail);
      loadFiles(next.id).catch(fail);
    } else if (lesson) loadLessons().catch(fail); // refresh the counts
  };

  useEffect(() => {
    open(null); setLessons(null);
    if (allowed && level) loadLessons().catch(fail);
  }, [allowed, level, key]);

  // needed for the full-screen button on iPhone
  useEffect(() => { loadScript('https://bunstream.net/js/bunstream-embed.js').catch(console.error); }, []);

  const edit = (type, item) => setDraft({
    type, id: item?.id, title: item?.title || item?.name || '', details: item?.details || '', cover: item?.cover || '', file: null,
  });
  const change = (patch) => setDraft((d) => ({ ...d, ...patch }));

  async function pickCover(e) {
    const file = e.target.files[0];
    if (!file) return;
    try { change({ cover: await toCover(file) }); setError(''); }
    catch (err) { fail(err.shown ? err : { shown: 'تعذّر فتح الصورة. جرّب صورة JPG أو PNG.' }); }
  }

  async function save(e) {
    e.preventDefault();
    const { type, id, file, details, cover } = draft;
    const title = draft.title.trim();
    if (!title || (type === 'video' && !id && !file)) return;
    const warn = (ev) => ev.preventDefault();
    window.addEventListener('beforeunload', warn);
    setError(''); setProgress(0);
    try {
      if (type === 'folder') {
        const data = { name: title };
        if (id) await updateDoc(doc(db, 'lessons', id), data);
        else await addDoc(collection(db, 'lessons'), { ...data, level, createdAt: serverTimestamp() });
        if (id && lesson?.id === id) setLesson({ ...lesson, ...data });
        await loadLessons();
      } else {
        const data = { title, details, cover };
        if (id) await updateDoc(doc(db, 'lessons', lesson.id, 'videos', id), data);
        else {
          const uuid = await uploadVideo(file, (p) => setProgress(Math.round(p)));
          await addDoc(videosOf(lesson.id), { ...data, uuid, hidden: false, createdAt: serverTimestamp() });
        }
        await loadVideos(lesson.id);
      }
      setDraft(null);
    } catch (err) { fail(err); }
    window.removeEventListener('beforeunload', warn);
    setProgress(null);
  }

  // removes it from the site only: BunStream's API cannot delete a lesson
  const removeVideo = (video) => deleteDoc(doc(db, 'lessons', lesson.id, 'videos', video.id));

  async function addPdf(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return setError('أقصى حجم للملف 5 ميجا.');
    const warn = (ev) => ev.preventDefault();
    window.addEventListener('beforeunload', warn);
    setError(''); setProgress(0);
    try {
      const data = await readBase64(file);
      const ref = doc(filesOf(lesson.id));
      const parts = Math.ceil(data.length / PART);
      for (let i = 0; i < parts; i += 1) {
        await setDoc(doc(ref, 'parts', String(i)), { data: data.slice(i * PART, (i + 1) * PART) });
        setProgress(Math.round(((i + 1) / parts) * 100));
      }
      await setDoc(ref, { title: file.name.replace(/\.pdf$/i, ''), parts, hidden: false, createdAt: serverTimestamp() });
      await loadFiles(lesson.id);
    } catch (err) { fail(err); }
    window.removeEventListener('beforeunload', warn);
    setProgress(null);
  }

  async function loadPdf(file) {
    setError('');
    try {
      const chunks = await Promise.all(Array.from({ length: file.parts }, (_, i) =>
        getDoc(doc(db, 'lessons', lesson.id, 'files', file.id, 'parts', String(i)))));
      const bytes = Uint8Array.from(atob(chunks.map((c) => c.data().data).join('')), (c) => c.charCodeAt(0));
      setReady({ id: file.id, url: URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })) });
    } catch (err) { fail(err); }
  }

  async function removeFile(file) {
    const ref = doc(db, 'lessons', lesson.id, 'files', file.id);
    for (let i = 0; i < file.parts; i += 1) await deleteDoc(doc(ref, 'parts', String(i)));
    await deleteDoc(ref);
  }

  async function onDeletePdf(file) {
    setError('');
    try {
      await removeFile(file);
      setFiles((all) => all.filter((f) => f.id !== file.id));
    } catch (err) { fail(err); }
  }

  async function onDeleteVideo(video) {
    setError('');
    try {
      await removeVideo(video);
      setVideos((all) => all.filter((v) => v.id !== video.id));
    } catch (err) { fail(err); }
  }

  async function toggle(video) {
    const hidden = !video.hidden;
    try {
      await updateDoc(doc(db, 'lessons', lesson.id, 'videos', video.id), { hidden });
      setVideos((all) => all.map((v) => (v.id === video.id ? { ...v, hidden } : v)));
    } catch (err) { fail(err); }
  }

  async function onDeleteLesson() {
    try {
      for (const video of await list(videosOf(lesson.id))) await removeVideo(video);
      for (const file of await list(filesOf(lesson.id))) await removeFile(file);
      await deleteDoc(doc(db, 'lessons', lesson.id));
      open(null);
      await loadLessons();
    } catch (err) { fail(err); }
  }

  const play = (video) => {
    setError('');
    askServer({ action: 'play', lessonId: lesson.id, videoId: video.id })
      .then(({ url }) => setPlaying({ id: video.id, url })).catch(fail);
  };
  const busy = progress !== null;

  const form = draft && (
    <form className="lesson-form" onSubmit={save}>
      <label className="field">{draft.type === 'folder' ? 'اسم الدرس' : 'عنوان الفيديو'}
        <input value={draft.title} maxLength={80} required onChange={(e) => change({ title: e.target.value })} />
      </label>
      {draft.type === 'video' && (
        <>
        <label className="field">التفاصيل
            <textarea value={draft.details} maxLength={300} rows={3} onChange={(e) => change({ details: e.target.value })} />
          </label>
          <label className="field">🖼️ صورة الغلاف
            <input type="file" accept="image/*" onChange={pickCover} />
          </label>
          {draft.cover && <img src={draft.cover} alt="" />}
        </>
      )}
      {draft.type === 'video' && !draft.id && (
        <label className="field">🎬 ملف الفيديو
          <input type="file" accept="video/*" required onChange={(e) => {
            const file = e.target.files[0];
            if (file) change({ file, title: draft.title || file.name.replace(/\.[^.]+$/, '') });
          }} />
        </label>
      )}
      <div className="lesson-actions">
        <button type="submit" className="login-btn" disabled={busy}>{busy ? `جارٍ الحفظ ${progress}%` : '💾 حفظ'}</button>
        <button type="button" className="login-btn is-quiet" disabled={busy} onClick={() => setDraft(null)}>إلغاء</button>
      </div>
    </form>
  );

  return (
    <section className="students lessons">
      <h1>📚 المحاضرات والدروس</h1>
      {isAdmin && !lesson ? (
        <label className="field">🎓 الصف
          <select value={chosen} disabled={busy} onChange={(e) => setChosen(e.target.value)}>
            {levels.map((l) => <option key={l}>{l}</option>)}
          </select>
        </label>
      ) : <p>🎓 {level}</p>}

      <button type="button" className="lesson-section" aria-expanded={shownFolder} onClick={() => setShownFolder(!shownFolder)}>
        <span>🗂️ مجلد الدروس</span><span aria-hidden="true">{shownFolder ? '▾' : '◂'}</span>
      </button>

      {error && <p role="alert" className="lesson-error">⚠️ {error}</p>}

      {shownFolder && (!lesson ? (
        <>
          {isAdmin && !draft && <button type="button" className="login-btn" onClick={() => edit('folder')}>➕ إضافة درس</button>}
          {form}
          {!lessons ? (!error && <p>جارٍ التحميل…</p>) : lessons.length === 0 ? <p>📭 لا توجد دروس هنا بعد.</p> : (
            <ul className="lesson-grid">
              {lessons.map((l) => (
                <li key={l.id} className="lesson-card">
                  <button type="button" className="lesson-open" disabled={busy} onClick={() => open(l)}>
                    <span className="lesson-thumb" aria-hidden="true">📘</span>
                    <strong>{l.name}</strong>
                    <span className="lesson-chips">
                      <span>🎬 فيديوهات: {counts[l.id]?.videos ?? '…'}</span>
                      <span>📄 ملفات PDF: {counts[l.id]?.files ?? '…'}</span>
                    </span>
                    <span className="lesson-go">👆 اضغط للفتح</span>
                  </button>
                  {isAdmin && <button type="button" className="login-btn is-quiet" disabled={busy} onClick={() => edit('folder', l)}>✏️ تعديل</button>}
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <>
          <button type="button" className="login-btn is-quiet" disabled={busy} onClick={() => open(null)}>➡️ رجوع للدروس</button>
          <h2>📂 {lesson.name}</h2>
          {isAdmin && !draft && (
            <div className="lesson-actions">
              <button type="button" className="login-btn" onClick={() => edit('video')}>➕ إضافة فيديو</button>
              <DeleteButton label="🗑️ حذف الدرس وكل فيديوهاته" disabled={busy} onDelete={onDeleteLesson} />
            </div>
          )}
          {form}
          {!videos ? (!error && <p>جارٍ التحميل…</p>) : videos.length === 0 ? <p>📭 لا توجد فيديوهات بعد.</p> : (
            <ul className="lesson-grid">
              {videos.map((v) => (
                <li key={v.id} className={v.hidden ? 'lesson-card lesson-video is-hidden' : 'lesson-card lesson-video'}>
                  {playing?.id === v.id
                    ? <iframe src={playing.url} title={v.title} referrerPolicy="origin" allow="autoplay; fullscreen; picture-in-picture; accelerometer; gyroscope" allowFullScreen />
                    : (
                      <button type="button" className="lesson-cover" aria-label={`تشغيل ${v.title}`} onClick={() => play(v)}>
                        {(v.cover || images[v.id]) && <img src={v.cover || images[v.id]} alt="" loading="lazy" />}
                        <span aria-hidden="true">▶</span>
                      </button>
                    )}
                  <strong>{v.title}</strong>
                  {v.details && <p>{v.details}</p>}
                  {isAdmin && v.hidden && <small>🙈 مخفي عن الطلاب</small>}
                  {isAdmin && (
                    <div className="lesson-actions">
                      <button type="button" className="login-btn is-quiet" disabled={busy} onClick={() => edit('video', v)}>✏️ تعديل</button>
                      <button type="button" className="login-btn is-quiet" disabled={busy} onClick={() => toggle(v)}>{v.hidden ? '👁️ إظهار' : '🙈 إخفاء'}</button>
                      <DeleteButton disabled={busy} onDelete={() => onDeleteVideo(v)} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <h2>📄 ملفات PDF</h2>
          {isAdmin && (
            <label className="field">{busy ? `جارٍ الرفع ${progress}%` : '➕ رفع ملف PDF (حتى 5 ميجا)'}
              <input type="file" accept="application/pdf" disabled={busy} onChange={addPdf} />
            </label>
          )}
          {!files ? (!error && <p>جارٍ التحميل…</p>) : files.length === 0 ? <p>📭 لا توجد ملفات بعد.</p> : (
            <ul className="lesson-grid">
              {files.map((f) => (
                <li key={f.id} className="lesson-card">
                  <strong>📄 {f.title}</strong>
                  {ready?.id === f.id
                    ? <a className="login-btn" href={ready.url} download={`${f.title}.pdf`}>⬇️ تحميل الملف</a>
                    : <button type="button" className="login-btn" onClick={() => loadPdf(f)}>📖 فتح الملف</button>}
                  {isAdmin && <DeleteButton disabled={busy} onDelete={() => onDeletePdf(f)} />}
                </li>
              ))}
            </ul>
          )}
        </>
      ))}
    </section>
  );
}
