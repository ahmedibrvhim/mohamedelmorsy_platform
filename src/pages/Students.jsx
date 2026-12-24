import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore/lite';
import { db } from '../firebase.js';
import { useAuth } from '../auth.jsx';
import { levels, subjects } from '../levels.js';
import Icon from '../components/Icon.jsx';

export default function Students() {
  const { loading, isAdmin } = useAuth();
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('');
  const [subject, setSubject] = useState('');

  useEffect(() => {
    if (!isAdmin) return;
    getDocs(collection(db, 'users'))
      // the teacher's own record has no grade, so it is left out
      .then((snap) => setList(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => s.level)))
      .catch((e) => {
        console.error(e);
        setError(`تعذّر تحميل الطلاب (${e.code || e.message})`);
      });
  }, [isAdmin]);

  if (loading) return <p className="students">جارٍ التحميل…</p>;
  if (!isAdmin) return <Navigate to="/home" replace />;

  const shown = (list || []).filter(
    (s) =>
      (!level || s.level === level) &&
      (!subject || s.subject === subject) &&
      `${s.name} ${s.phone}`.includes(query.trim())
  );

  const filter = (label, value, set, items) => (
    <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
      <option value="">{label}</option>
      {items.map((item) => <option key={item}>{item}</option>)}
    </select>
  );

  return (
    <section className="students">
      <h1>طلابي {list && <span>({shown.length})</span>}</h1>
      <div className="filters">
        <input type="search" aria-label="بحث" placeholder="ابحث بالاسم أو الموبايل" value={query} onChange={(e) => setQuery(e.target.value)} />
        {filter('كل الصفوف', level, setLevel, levels)}
        {filter('كل المواد', subject, setSubject, subjects)}
      </div>
      {error && <p className="login-error" role="alert">{error}</p>}
      {!list && !error && <p>جارٍ التحميل…</p>}
      {list && shown.length === 0 && <p>{list.length ? 'لا توجد نتائج لهذا البحث.' : 'لم يسجل أي طالب بعد.'}</p>}
      <ul>
        {shown.map((s) => (
          <li key={s.id}>
            <span className="avatar">{s.photo ? <img src={s.photo} alt="" /> : <Icon name="user" />}</span>
            <div>
              <strong>{s.name}</strong>
              <small>{[s.level, s.subject].filter(Boolean).join(' - ')}</small>
            </div>
            <a href={`tel:${s.phone}`} dir="ltr">{s.phone}</a>
          </li>
        ))}
      </ul>
    </section>
  );
}
