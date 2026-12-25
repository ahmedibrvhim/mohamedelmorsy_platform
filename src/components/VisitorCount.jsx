import { useEffect, useState } from 'react';
import { getDoc } from 'firebase/firestore/lite';
import { visitSaved, visitsRef } from '../visits.js';

export default function VisitorCount() {
  const [count, setCount] = useState(null);

  useEffect(() => {
    let current = true;
    visitSaved
      .then(() => getDoc(visitsRef))
      .then((snap) => current && setCount(snap.data()?.count ?? 0))
      .catch(console.error);
    return () => { current = false; };
  }, []);

  return (
    <p className="visitors">
      <strong>{count === null ? '…' : count.toLocaleString('ar-EG')}</strong>
      <span>عدد الطلاب الذين زاروا المنصة</span>
    </p>
  );
}
