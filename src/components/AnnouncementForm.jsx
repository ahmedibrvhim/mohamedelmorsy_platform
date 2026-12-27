import { useEffect, useState } from 'react';
import { deleteDoc, serverTimestamp, setDoc } from 'firebase/firestore/lite';
import { announcementRef, liveAnnouncement } from '../announcement.js';

// On the teacher's students page: write a message to everyone, or remove it early.
export default function AnnouncementForm() {
  const [text, setText] = useState('');
  const [current, setCurrent] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = () => liveAnnouncement().then(setCurrent).catch(console.error);
  useEffect(() => void load(), []);

  async function run(write, done) {
    setBusy(true);
    setMessage('');
    try {
      await write();
      await load();
      window.dispatchEvent(new Event('announcement')); // the bell reads it again
      setMessage(done);
    } catch (e) {
      console.error(e);
      setMessage(`لم يتم الحفظ (${e.code || e.message})`);
    }
    setBusy(false);
  }

  function send(e) {
    e.preventDefault();
    if (!text.trim()) return setMessage('اكتب الرسالة الأول.');
    run(async () => {
      await setDoc(announcementRef(), { text: text.trim(), sentAt: serverTimestamp() });
      setText('');
    }, 'تم الإرسال للجميع ✓');
  }

  return (
    <form className="announce" onSubmit={send}>
      <h2>الإشعارات</h2>
      <label className="field">
        إشعار مهم لكل الطلاب (يختفي بعد يوم)
        <textarea rows={3} maxLength={300} value={text} onChange={(e) => { setText(e.target.value); setMessage(''); }} />
      </label>
      <button type="submit" className="btn" disabled={busy}>إرسال للجميع</button>
      {current && (
        <div className="announce-current">
          <p><b>الإشعار الحالي:</b> {current.text}</p>
          <button type="button" className="text-btn" disabled={busy} onClick={() => run(() => deleteDoc(announcementRef()), 'تم مسح الإشعار')}>مسح الإشعار</button>
        </div>
      )}
      <p role="status">{message}</p>
    </form>
  );
}
