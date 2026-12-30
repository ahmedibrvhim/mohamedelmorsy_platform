import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore/lite';
import { db } from '../firebase.js';
import { clock } from '../videoNow.js';

// مفكرتي: the student's notes on one video, each with its moment.
export default function Notebook({ uid, video, onJump }) {
  const [notes, setNotes] = useState(null); // null = not loaded, so nothing can be overwritten
  const [text, setText] = useState('');
  const [min, setMin] = useState('');
  const [sec, setSec] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ref = doc(db, 'notebooks', uid, 'videos', video.id);

  useEffect(() => {
    getDoc(ref)
      .then((snap) => setNotes(snap.data()?.notes || []))
      .catch((e) => { console.error(e); setError('تعذّر تحميل مفكرتك. اقفل المحادثة وافتحها تاني.'); });
  }, [uid, video.id]);

  async function save(next) {
    setBusy(true);
    setError('');
    try {
      await setDoc(ref, { notes: next });
      setNotes(next);
      return true;
    } catch (e) {
      console.error(e);
      setError('لم يتم الحفظ. تأكد من الإنترنت وحاول مرة أخرى.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    const at = Number(min || 0) * 60 + Number(sec || 0);
    const next = [...notes, { id: Date.now(), at, text: text.trim() }].sort((a, b) => a.at - b.at);
    if (!(await save(next))) return;
    video.setStart(at); // closing the chat continues from this moment
    setText('');
    setMin('');
    setSec('');
  }

  const digits = (value, max) => (value === '' ? '' : String(Math.min(max, Math.max(0, Math.floor(value)))));

  return (
    <>
      <ul className="chat-list">
        {!notes && !error && <li className="chat-empty">جارٍ التحميل…</li>}
        {notes?.length === 0 && <li className="chat-empty">اكتب ملاحظتك ووقتها، وارجع لها في أي وقت.</li>}
        {notes?.map((n) => (
          <li key={n.id} className="note">
            <button type="button" className="note-go" onClick={() => onJump(n.at)}>
              <b><bdi>▶ {clock(n.at)}</bdi></b>
              <span dir="auto">{n.text}</span>
            </button>
            <button type="button" className="text-btn" disabled={busy} onClick={() => save(notes.filter((x) => x.id !== n.id))}>حذف</button>
          </li>
        ))}
      </ul>
      {error && <p className="chat-error" role="alert">{error}</p>}
      <div className="chat-mark">
        <b>وقت الملاحظة:</b>
        <label>دقيقة <input type="number" inputMode="numeric" min="0" value={min} onChange={(e) => setMin(digits(e.target.value, 599))} /></label>
        <label>ثانية <input type="number" inputMode="numeric" min="0" max="59" value={sec} onChange={(e) => setSec(digits(e.target.value, 59))} /></label>
      </div>
      <div className="chat-write">
        <textarea rows="1" maxLength={300} value={text} aria-label="ملاحظتك" placeholder="اكتب ملاحظتك" onChange={(e) => setText(e.target.value)} />
        <button type="button" className="text-btn" onClick={add} disabled={busy || !notes || notes.length >= 50 || !text.trim() || (min === '' && sec === '')}>حفظ</button>
      </div>
    </>
  );
}
