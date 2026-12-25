import { useEffect, useState } from 'react';
import { doc, getDoc, increment, setDoc } from 'firebase/firestore/lite';
import { db } from '../firebase.js';
import { useAuth } from '../auth.jsx';

const KEY = 'visit-counted';

// Each browser is counted once. The teacher is not counted.
export default function VisitorCount() {
  const { loading, isAdmin } = useAuth();
  const [count, setCount] = useState(null);

  useEffect(() => {
    if (loading) return;
    let current = true;
    const ref = doc(db, 'stats', 'visits');

    async function run() {
      if (!isAdmin && !localStorage.getItem(KEY)) {
        localStorage.setItem(KEY, '1'); // set first, so it can't be counted twice
        try {
          await setDoc(ref, { count: increment(1) }, { merge: true });
        } catch (e) {
          localStorage.removeItem(KEY); // try again next visit
          console.error(e);
        }
      }
      const snap = await getDoc(ref);
      if (current) setCount(snap.data()?.count ?? 0);
    }

    run().catch(console.error);
    return () => { current = false; };
  }, [loading, isAdmin]);

  return (
    <p className="visitors">
      <strong>{count === null ? '…' : count.toLocaleString('ar-EG')}</strong>
      <span>عدد الطلاب الذين زاروا المنصة</span>
    </p>
  );
}
