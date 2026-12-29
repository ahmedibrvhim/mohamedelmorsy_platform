import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { addDoc, collection, deleteDoc, doc, getDocs, query, serverTimestamp, updateDoc, where } from 'firebase/firestore/lite';
import { db } from '../firebase.js';
import { askServer, loadScript, uploadVideo } from '../bunstream.js';
import { useAuth } from '../auth.jsx';
import { levels } from '../levels.js';
import { statusOf } from '../subscription.js';
import Icon from '../components/Icon.jsx';

const list = async (q) => (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }))
  .sort((a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0));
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
  const [name, setName] = useState('');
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
  const loadLessons = () => list(query(collection(db, 'lessons'), where('level', '==', level))).then(setLessons);
  const open = (next) => {
    setLesson(next); setVideos(null); setPlaying(null); setError('');
    if (next) loadVideos(next.id).catch(fail);
  };

  useEffect(() => {
    open(null); setLessons(null);
    if (allowed && level) loadLessons().catch(fail);
  }, [allowed, level, key]);

  // needed for the full-screen button on iPhone
  useEffect(() => { loadScript('https://bunstream.net/js/bunstream-embed.js').catch(console.error); }, []);

  async function addLesson(e) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await addDoc(collection(db, 'lessons'), { name: name.trim(), level, createdAt: serverTimestamp() });
      setName('');
      await loadLessons();
    } catch (err) { fail(err); }
  }

  async function upload(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const folder = lesson.id;
    const warn = (ev) => ev.preventDefault();
    window.addEventListener('beforeunload', warn);
    setError(''); setProgress(0);
    try {
      const uuid = await uploadVideo(file, (p) => setProgress(Math.round(p)));
      await addDoc(videosOf(folder), { title: file.name.replace(/\.[^.]+$/, ''), uuid, hidden: false, createdAt: serverTimestamp() });
      await loadVideos(folder);
    } catch (err) { fail(err); }
    window.removeEventListener('beforeunload', warn);
    setProgress(null);
  }

  // removes it from the site only: BunStream's API cannot delete a lesson
  const removeVideo = (video) => deleteDoc(doc(db, 'lessons', lesson.id, 'videos', video.id));

  async function onDeleteVideo(video) {
    if (!window.confirm(`حذف فيديو «${video.title}» من الموقع؟ لمسحه نهائيًا احذفه من BunStream أيضًا.`)) return;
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
    if (!window.confirm(`حذف مجلد «${lesson.name}» وكل فيديوهاته من الموقع؟ لمسحها نهائيًا احذفها من BunStream أيضًا.`)) return;
    try {
      for (const video of await list(videosOf(lesson.id))) await removeVideo(video);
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

  return (
    <section className="students lessons">
      <h1>{lesson ? lesson.name : 'مجلد الشروحات'}</h1>
      {lesson ? (
        <button type="button" className="login-btn is-quiet" disabled={busy} onClick={() => open(null)}>رجوع للمجلدات</button>
      ) : isAdmin ? (
        <>
          <label className="field">الصف
            <select value={chosen} onChange={(e) => setChosen(e.target.value)}>
              {levels.map((l) => <option key={l}>{l}</option>)}
            </select>
          </label>
          <form className="lessons-add" onSubmit={addLesson}>
            <label className="field">اسم الدرس
              <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            </label>
            <button type="submit" className="login-btn">إضافة مجلد</button>
          </form>
        </>
      ) : <p>{level}</p>}

      {error && <p role="alert">{error}</p>}

      {!lesson ? (
        !lessons ? (!error && <p>جارٍ التحميل…</p>) : lessons.length === 0 ? <p>لا توجد دروس هنا بعد.</p> : (
          <ul>
            {lessons.map((l) => (
              <li key={l.id}>
                <button type="button" className="lesson-folder" onClick={() => open(l)}>
                  <Icon name="folder" />{l.name}
                </button>
              </li>
            ))}
          </ul>
        )
      ) : (
        <>
          {isAdmin && (
            <>
              <label className="field">{busy ? `جارٍ الرفع ${progress}%` : 'رفع فيديو'}
                <input type="file" accept="video/*" disabled={busy} onChange={upload} />
              </label>
              <button type="button" className="login-btn is-quiet" disabled={busy} onClick={onDeleteLesson}>حذف المجلد</button>
            </>
          )}
          {!videos ? (!error && <p>جارٍ التحميل…</p>) : videos.length === 0 ? <p>لا توجد فيديوهات بعد.</p> : (
            <ul>
              {videos.map((v) => (
                <li key={v.id} className={v.hidden ? 'lesson-video is-hidden' : 'lesson-video'}>
                  {playing?.id === v.id
                    ? <iframe src={playing.url} title={v.title} referrerPolicy="origin" allow="autoplay; fullscreen; picture-in-picture; accelerometer; gyroscope" allowFullScreen />
                    : (
                      <button type="button" className="lesson-cover" aria-label={`تشغيل ${v.title}`} onClick={() => play(v)}>
                        {images[v.id] && <img src={images[v.id]} alt="" loading="lazy" onError={(e) => e.target.remove()} />}
                        <span aria-hidden="true">▶</span>
                      </button>
                    )}
                  <strong>{v.title}</strong>
                  {isAdmin && v.hidden && <small>مخفي عن الطلاب</small>}
                  {isAdmin && (
                    <div className="lesson-actions">
                      <button type="button" className="login-btn" onClick={() => toggle(v)}>{v.hidden ? 'إظهار' : 'إخفاء'}</button>
                      <button type="button" className="login-btn is-quiet" onClick={() => onDeleteVideo(v)}>حذف</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
