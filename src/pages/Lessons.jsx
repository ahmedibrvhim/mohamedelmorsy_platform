import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { addDoc, collection, deleteDoc, doc, getCount, getDocs, query, serverTimestamp, updateDoc, where } from 'firebase/firestore/lite';
import { db } from '../firebase.js';
import { askServer, uploadVideo } from '../bunstream.js';
import { useAuth } from '../auth.jsx';
import { levels } from '../levels.js';
import { statusOf } from '../subscription.js';
import VideoScreen from '../components/VideoScreen.jsx';
import Sheet from '../components/Sheet.jsx';
import Icon from '../components/Icon.jsx';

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

// the whole picture, whatever its shape; a blurred copy of it fills the rest of the frame
function Cover({ src }) {
  if (!src) return null;
  return (
    <>
      <img className="cover-back" src={src} alt="" loading="lazy" draggable="false" />
      <img className="cover-front" src={src} alt="" loading="lazy" draggable="false" />
    </>
  );
}

export default function Lessons() {
  const { loading, signedIn, isAdmin, profile, subscription } = useAuth();
  const { key } = useLocation(); // changes when the sidebar link is pressed again
  const [chosen, setChosen] = useState(levels[0]);
  const level = isAdmin ? chosen : profile?.level;
  const allowed = signedIn && (isAdmin || statusOf(subscription) === 'active');
  const [lessons, setLessons] = useState(null);
  const [lesson, setLesson] = useState(null); // the open folder
  const [videos, setVideos] = useState(null);
  const [playing, setPlaying] = useState(null); // { id, title, url } of the open video
  const wentFull = useRef(false); // true if opening the video put the page in full screen
  const [images, setImages] = useState({}); // video id -> cover link
  const [counts, setCounts] = useState({}); // folder id -> { videos, files }
  const [draft, setDraft] = useState(null); // the form: { type, id, title, details, cover, file }
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [asking, setAsking] = useState(null); // the folder waiting for "yes, delete"
  const [blocked, setBlocked] = useState(null); // folder that still has videos, so it cannot be deleted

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
      .then((r) => {
        setImages(r.covers);
        // deleted from BunStream: students no longer see the card, and the teacher's visit removes it
        const gone = r.gone || [];
        setVideos((now) => now?.filter((v) => !gone.includes(v.id)));
        if (isAdmin) gone.forEach((id) => removeVideo(folder, id));
      }).catch(console.error);
  }
  const countOf = (ref) => getCount(isAdmin ? ref : query(ref, where('hidden', '==', false))).then((r) => r.data().count).catch(() => null);
  async function loadLessons() {
    const all = await list(query(collection(db, 'lessons'), where('level', '==', level)));
    setLessons(all);
    Promise.all(all.map(async (l) => [l.id, await countOf(videosOf(l.id))]))
      .then((entries) => setCounts(Object.fromEntries(entries)));
  }
  const open = (next) => {
    setLesson(next); setDraft(null); setVideos(null); stop(); setError(''); setBlocked(null); setAsking(null);
    if (next) {
      loadVideos(next.id).catch(fail);
    } else if (lesson) loadLessons().catch(fail); // refresh the counts
  };

  useEffect(() => {
    open(null); setLessons(null);
    if (allowed && level) loadLessons().catch(fail);
  }, [allowed, level, key]);

  // leaving the page closes the video's full screen too
  useEffect(() => () => leaveFull(), []);

  const edit = (type, item) => setError('') || setDraft({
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

  // the card of a video that was deleted from BunStream
  async function removeVideo(folder, id) {
    try {
      await deleteDoc(doc(db, 'lessons', folder, 'videos', id));
      setVideos((all) => all?.filter((v) => v.id !== id));
    } catch (err) { fail(err); }
  }

  async function toggle(video) {
    const hidden = !video.hidden;
    try {
      await updateDoc(doc(db, 'lessons', lesson.id, 'videos', video.id), { hidden });
      setVideos((all) => all.map((v) => (v.id === video.id ? { ...v, hidden } : v)));
    } catch (err) { fail(err); }
  }

  // a folder is deleted only when it is empty
  async function onDeleteLesson(folder) {
    setError(''); setBlocked(null);
    try {
      // asks Firebase again: the number on the card may be old
      const left = await list(videosOf(folder.id));
      if (left.length) {
        setCounts((all) => ({ ...all, [folder.id]: left.length }));
        setBlocked(folder.id);
        return;
      }
      await deleteDoc(doc(db, 'lessons', folder.id));
      setAsking(null);
      await loadLessons();
    } catch (err) { fail(err); }
  }

  function leaveFull() {
    if (wentFull.current && document.fullscreenElement) document.exitFullscreen().catch(console.error);
    wentFull.current = false;
    window.screen.orientation?.unlock?.();
  }
  function stop() {
    setPlaying(null);
    leaveFull();
  }
  const play = (video) => {
    setError('');
    setPlaying({ id: video.id, title: video.title, url: null });
    // must be asked during the press itself. iPhone has no page full screen: the video still fills the window.
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => {
        wentFull.current = true;
        // turns Android phones sideways
        window.screen.orientation?.lock?.('landscape').catch(() => {});
      }).catch(console.error);
    }
    // the answer is ignored if the video was closed, or another one opened, meanwhile
    const still = (p) => p?.id === video.id;
    askServer({ action: 'play', lessonId: lesson.id, videoId: video.id })
      .then(({ url }) => setPlaying((p) => (still(p) ? { ...p, url } : p)))
      .catch((e) => { stop(); fail(e); });
  };
  const busy = progress !== null;

  const closeSheet = () => { setDraft(null); setAsking(null); setError(''); };
  const problem = error && <p role="alert" className="lesson-error">⚠️ {error}</p>;
  const names = { folder: draft?.id ? 'تعديل الدرس' : 'إضافة درس', video: draft?.id ? 'تعديل الفيديو' : 'إضافة فيديو' };

  const form = draft && (
    <Sheet title={names[draft.type]} onClose={closeSheet} locked={busy}>
      <form className="lesson-form" onSubmit={save}>
        {draft.type === 'video' && !draft.id && (
          <label className="field">ملف الفيديو
            <input type="file" accept="video/*" required disabled={busy} onChange={(e) => {
              const file = e.target.files[0];
              if (file) change({ file, title: draft.title || file.name.replace(/\.[^.]+$/, '') });
            }} />
          </label>
        )}
        <label className="field">{draft.type === 'folder' ? 'اسم الدرس' : 'عنوان الفيديو'}
          <input value={draft.title} maxLength={80} required disabled={busy} onChange={(e) => change({ title: e.target.value })} />
        </label>
        {draft.type === 'video' && (
          <>
            <label className="field">التفاصيل
              <textarea value={draft.details} maxLength={300} rows={3} disabled={busy} onChange={(e) => change({ details: e.target.value })} />
            </label>
            <label className="field">صورة الغلاف
              <input type="file" accept="image/*" disabled={busy} onChange={pickCover} />
            </label>
            {draft.cover && <div className="lesson-preview"><Cover src={draft.cover} /></div>}
          </>
        )}
        {problem}
        {busy && draft.type === 'video' && !draft.id && <progress max="100" value={progress} />}
        <div className="sheet-actions">
          <button type="button" className="login-btn is-quiet" disabled={busy} onClick={closeSheet}>إلغاء</button>
          <button type="submit" className="login-btn" disabled={busy}>{busy ? `جارٍ الحفظ ${progress}%` : 'حفظ'}</button>
        </div>
      </form>
    </Sheet>
  );

  const full = asking && (counts[asking.id] > 0 || blocked === asking.id); // has videos
  const confirm = asking && (
    <Sheet title="حذف الدرس" onClose={closeSheet}>
      <p>{full ? 'لا يمكن حذف درس به فيديوهات. تُزال بطاقة الفيديو بعد حذفه من BunStream.' : <>هل تريد حذف درس <bdi>«{asking.name}»</bdi>؟</>}</p>
      {problem}
      <div className="sheet-actions">
        <button type="button" className="login-btn is-quiet" onClick={closeSheet}>{full ? 'حسنًا' : 'إلغاء'}</button>
        {!full && <button type="button" className="login-btn is-danger" onClick={() => onDeleteLesson(asking)}>تأكيد الحذف</button>}
      </div>
    </Sheet>
  );

  return (
    <section className={lesson ? 'students lessons has-videos' : 'students lessons'}>
      {!lesson ? (
        <>
          <h1>المحاضرات والدروس</h1>
          {isAdmin && (
            <label className="field">الصف
              <select value={chosen} disabled={busy} onChange={(e) => setChosen(e.target.value)}>
                {levels.map((l) => <option key={l}>{l}</option>)}
              </select>
            </label>
          )}
          <div className="lesson-bar">
            <h2 className="lesson-title">الدروس</h2>
            {isAdmin && <button type="button" className="login-btn" onClick={() => edit('folder')}><Icon name="plus" />إضافة درس</button>}
          </div>
        </>
      ) : (
        <>
          <nav className="lesson-nav" aria-label="مسار الصفحة">
            <button type="button" className="lesson-back" disabled={busy} onClick={() => open(null)}>
              <span aria-hidden="true">→</span> رجوع للدروس
            </button>
          </nav>
          <header className="lesson-head">
            <span className="lesson-badge"><Icon name="folder" /></span>
            <div>
              <h1 dir="auto">{lesson.name}</h1>
              <small>{videos ? videos.length : '…'} فيديو</small>
            </div>
            {isAdmin && <button type="button" className="login-btn" onClick={() => edit('video')}><Icon name="plus" />إضافة فيديو</button>}
          </header>
        </>
      )}

      {!draft && !asking && problem}

      {!lesson ? (
        !lessons ? (!error && <p>جارٍ التحميل…</p>) : lessons.length === 0 ? <p>📭 لا توجد دروس هنا بعد.</p> : (
          <ul className="lesson-grid">
            {lessons.map((l) => (
              <li key={l.id} className="lesson-card folder-card">
                <button type="button" className="lesson-open" disabled={busy} onClick={() => open(l)}>
                  <span className="lesson-badge"><Icon name="folder" /></span>
                  <span className="folder-name">
                    <strong dir="auto">{l.name}</strong>
                    <small>{counts[l.id] ?? '…'} فيديو</small>
                  </span>
                  <span className="folder-arrow" aria-hidden="true">‹</span>
                </button>
                {isAdmin && (
                  <div className="card-tools">
                    <button type="button" disabled={busy} onClick={() => edit('folder', l)}><Icon name="edit" />تعديل</button>
                    <button type="button" className="is-danger" disabled={busy} onClick={() => { setError(''); setAsking(l); }}><Icon name="trash" />حذف</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )
      ) : (
        !videos ? (!error && <p>جارٍ التحميل…</p>) : videos.length === 0 ? <p>📭 لا توجد فيديوهات بعد.</p> : (
          <ul className="lesson-grid">
            {videos.map((v) => (
              <li key={v.id} className={v.hidden ? 'lesson-card lesson-video is-hidden' : 'lesson-card lesson-video'}>
                <button type="button" className="lesson-cover" aria-label={`تشغيل ${v.title}`} onClick={() => play(v)} onContextMenu={(e) => e.preventDefault()}>
                  <Cover src={v.cover || images[v.id]} />
                  {isAdmin && v.hidden && <small className="video-badge">مخفي عن الطلاب</small>}
                </button>
                <div className="video-body">
                  <strong dir="auto">{v.title}</strong>
                  {v.details && <p dir="auto">{v.details}</p>}
                  <button type="button" className="lesson-play" onClick={() => play(v)}><Icon name="play" />تشغيل الفيديو</button>
                  {isAdmin && (
                    <div className="card-tools">
                      <button type="button" disabled={busy} onClick={() => edit('video', v)}><Icon name="edit" />تعديل</button>
                      <button type="button" disabled={busy} onClick={() => toggle(v)}><Icon name={v.hidden ? 'eye' : 'eyeOff'} />{v.hidden ? 'إظهار' : 'إخفاء'}</button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )
      )}
      {form}
      {confirm}
      {playing && <VideoScreen source={`${lesson.id}/${playing.id}`} title={playing.title} url={playing.url} onClose={stop}
        onRefused={(code) => { if (isAdmin && code === 'not_found') removeVideo(lesson.id, playing.id); }} />}
    </section>
  );
}
