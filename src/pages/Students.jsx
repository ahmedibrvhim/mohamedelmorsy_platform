import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore/lite';
import { db } from '../firebase.js';
import { useAuth } from '../auth.jsx';
import { levels, subjects } from '../levels.js';
import Icon from '../components/Icon.jsx';

// same text for أ/إ/آ/ا, ى/ي, ة/ه, Arabic or English digits, and capital or small letters
const normalize = (v = '') =>
  v.trim().toLowerCase()
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

// order of the results; the phone is also the student's code
const fields = ['phone', 'name'];
const compare = (a = '', b = '') => a.localeCompare(b, 'ar', { numeric: true });

// Keep students whose phone (code) or name starts with the typed text, sorted by the field that matched.
function search(list, query) {
  const q = normalize(query);
  return list
    .map((s) => ({ s, rank: q ? fields.findIndex((f) => normalize(s[f]).startsWith(q)) : 1 }))
    .filter(({ rank }) => rank >= 0)
    .sort((a, b) => a.rank - b.rank || compare(a.s[fields[a.rank]], b.s[fields[b.rank]]))
    .map(({ s }) => s);
}

// Keeps the whole name on one row: a long one gets smaller letters until it fits.
function FullName({ children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const fit = () => {
      el.style.fontSize = '';
      el.style.whiteSpace = '';
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (el.scrollWidth <= el.clientWidth) return;
      const fitted = Math.floor((size * el.clientWidth * 10) / el.scrollWidth) / 10 - 0.2;
      el.style.fontSize = `${Math.max(fitted, 11)}px`;
      // too long even for small letters: two rows are better than a cut name
      if (fitted < 11) el.style.whiteSpace = 'normal';
    };
    fit();
    const watcher = new ResizeObserver(fit);
    watcher.observe(el.parentElement);
    return () => watcher.disconnect();
  }, [children]);
  return <h2 ref={ref}>{children}</h2>;
}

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

  const shown = search(
    (list || []).filter((s) => (!level || s.level === level) && (!subject || s.subject === subject)),
    query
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
        <input type="search" aria-label="بحث" placeholder="ابحث بالاسم أو الكود" value={query} onChange={(e) => setQuery(e.target.value)} />
        {filter('كل الصفوف', level, setLevel, levels)}
        {filter('كل المواد', subject, setSubject, subjects)}
      </div>
      {error && <p className="login-error" role="alert">{error}</p>}
      {!list && !error && <p>جارٍ التحميل…</p>}
      {list && shown.length === 0 && <p>{list.length ? 'لا توجد نتائج لهذا البحث.' : 'لم يسجل أي طالب بعد.'}</p>}
      <ul>
        {shown.map((s) => (
          <li key={s.id} className="student">
            <header>
              <span className="avatar">{s.photo ? <img src={s.photo} alt="" /> : <Icon name="user" />}</span>
              <div><FullName>{s.name}</FullName></div>
            </header>
            <dl>
              {/* the student's code is the mobile number; pressing it calls him */}
              <div className="student-code">
                <dt>الكود (الموبايل)</dt>
                <dd><a href={`tel:${s.phone}`} dir="ltr">{s.phone}</a></dd>
              </div>
              {[['الصف', s.level], ['المادة', s.subject], ['المحافظة', s.governorate], ['المدينة', s.city]].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value || '—'}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}
