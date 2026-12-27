import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore/lite';
import { db } from '../firebase.js';

const EVERY_MS = 5000;
const MAX = 20; // sentences (the database rules allow the same number)
const tickerRef = () => doc(db, 'site', 'ticker');
const toList = (text) => text.split('\n').map((line) => line.trim().slice(0, 150)).filter(Boolean).slice(0, MAX);

// shows one sentence at a time
function Banner({ sentences }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (sentences.length < 2) return;
    const timer = setInterval(() => setIndex((i) => i + 1), EVERY_MS);
    return () => clearInterval(timer);
  }, [sentences.length]);

  if (!sentences.length) return null;
  const at = index % sentences.length;
  // the key restarts the animation for each new sentence
  return <div className="ticker"><p key={`${at}-${sentences[at]}`}>{sentences[at]}</p></div>;
}

// The sentences at the top of the journey page. Only the teacher gets the box to write them.
export default function JourneyTicker({ canEdit }) {
  const [saved, setSaved] = useState([]);
  const [text, setText] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    getDoc(tickerRef())
      .then((snap) => {
        const list = snap.data()?.sentences || [];
        setSaved(list);
        setText(list.join('\n'));
        setLoaded(true);
      })
      .catch((e) => {
        console.error(e);
        setMessage('تعذّر تحميل الجمل. حدّث الصفحة.');
      });
  }, []);

  async function save(e) {
    e.preventDefault();
    const sentences = toList(text);
    setBusy(true);
    setMessage('');
    try {
      await setDoc(tickerRef(), { sentences });
      setSaved(sentences);
      setText(sentences.join('\n'));
      setMessage('تم الحفظ ✓');
    } catch (err) {
      console.error(err);
      setMessage(`لم يتم الحفظ (${err.code || err.message})`);
    }
    setBusy(false);
  }

  if (!canEdit) return <Banner sentences={saved} />;

  return (
    <>
      <Banner sentences={toList(text)} />
      <form className="ticker-editor" onSubmit={save}>
        <label className="field">
          الجمل المتحركة (كل جملة في سطر)
          <textarea
            rows={5}
            value={text}
            disabled={!loaded}
            onChange={(e) => { setText(e.target.value); setMessage(''); }}
            placeholder={'أهلًا بيكم في رحلة التاريخ\nالحصة الجاية يوم السبت'}
          />
        </label>
        {/* never save before loading, or the old sentences would be lost */}
        <button type="submit" className="btn" disabled={!loaded || busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ للطلاب'}</button>
        <p role="status">{message}</p>
      </form>
    </>
  );
}
