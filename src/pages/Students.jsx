import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { collection, deleteDoc, doc, getDocs, setDoc, Timestamp } from 'firebase/firestore/lite';
import { db } from '../firebase.js';
import { useAuth } from '../auth.jsx';
import { levels, subjects } from '../levels.js';
import Icon from '../components/Icon.jsx';
import AnnouncementForm from '../components/AnnouncementForm.jsx';
import { setBlocked } from '../chat.js';
import { METHODS, formatDate, oneMonthAfter, statusOf } from '../subscription.js';

const statuses = { pending: 'في انتظار التأكيد', active: 'مشترك', expired: 'انتهى الاشتراك', rejected: 'مرفوض', none: 'لم يدفع' };

// The student's subscription, with the teacher's buttons to confirm, refuse or cancel it.
function Subscription({ id, name, sub, onChange }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  // the action waiting for "yes"; asked inside the card, because some phones block the browser's pop-up box
  const [asked, setAsked] = useState(null);
  const status = statusOf(sub);

  const run = (question, write) => {
    setFailed('');
    setAsked({ question, write });
  };

  async function yes() {
    setBusy(true);
    try {
      await asked.write(doc(db, 'subscriptions', id));
      setAsked(null);
    } catch (e) {
      console.error(e);
      setFailed(e.code || e.message);
    }
    setBusy(false);
  }

  const save = (ref, next) => setDoc(ref, next, { merge: true }).then(() => onChange(id, { ...sub, ...next }));
  const activate = () => run('تأكيد استلام المبلغ وتفعيل الاشتراك لمدة شهر؟', (ref) =>
    save(ref, { status: 'active', method: sub?.method || 'center', paidUntil: Timestamp.fromDate(oneMonthAfter()) }));
  const reject = () => run('رفض طلب الدفع؟', (ref) => save(ref, { status: 'rejected' }));
  const cancel = () => run('إلغاء الاشتراك؟', (ref) => deleteDoc(ref).then(() => onChange(id, null)));

  return (
    <div className={`sub is-${status}`}>
      <p>
        <b>{statuses[status]}</b>
        {status === 'active' && <span>حتى {formatDate(sub.paidUntil)}</span>}
        {status === 'pending' && <span>{METHODS[sub.method]?.name} {sub.sender && <bdi dir="ltr">{sub.sender}</bdi>}</span>}
      </p>
      {asked ? (
        <>
          <p role="alert"><b>{asked.question}</b><span>{name}</span></p>
          <div>
            <button type="button" className="is-yes" onClick={yes} disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'نعم، متأكد'}</button>
            <button type="button" onClick={() => setAsked(null)} disabled={busy}>رجوع</button>
          </div>
        </>
      ) : (
        <div>
          {status === 'active'
            ? <button type="button" className="is-no" onClick={cancel}>إلغاء الاشتراك</button>
            : <button type="button" className="is-yes" onClick={activate}>{status === 'pending' ? 'تأكيد الدفع' : 'دفع في المقر (تفعيل)'}</button>}
          {status === 'pending' && <button type="button" className="is-no" onClick={reject}>رفض</button>}
        </div>
      )}
      {failed && <p className="login-error" role="alert">لم يتم الحفظ ({failed}). حاول مرة أخرى.</p>}
    </div>
  );
}

// Stops a student from sending chat messages, or allows it again.
function Block({ id, name, blocked, onChange }) {
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');

  async function yes() {
    setBusy(true);
    setFailed('');
    try {
      await setBlocked(id, !blocked);
      onChange(id, !blocked);
      setAsked(false);
    } catch (e) {
      console.error(e);
      setFailed(e.code || e.message);
    }
    setBusy(false);
  }

  return (
    <div className="sub">
      {blocked && <p><b>محظور من المحادثة</b></p>}
      {asked ? (
        <>
          <p role="alert"><b>{blocked ? 'إلغاء حظر الطالب؟' : 'حظر الطالب من إرسال الرسائل؟'}</b><span>{name}</span></p>
          <div>
            <button type="button" className="is-yes" onClick={yes} disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'نعم، متأكد'}</button>
            <button type="button" onClick={() => setAsked(false)} disabled={busy}>رجوع</button>
          </div>
        </>
      ) : (
        <div>
          <button type="button" className={blocked ? 'is-yes' : 'is-no'} onClick={() => setAsked(true)}>{blocked ? 'إلغاء الحظر' : 'حظر من المحادثة'}</button>
        </div>
      )}
      {failed && <p className="login-error" role="alert">لم يتم الحفظ ({failed}). حاول مرة أخرى.</p>}
    </div>
  );
}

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
  const [subs, setSubs] = useState(null);
  const [status, setStatus] = useState('');
  const [blocks, setBlocks] = useState(null);
  const waiting = (list || []).filter((s) => statusOf(subs?.[s.id]) === 'pending').length;
  const hadRequests = useRef(false);

  // after the last request is answered, show all the students again
  useEffect(() => {
    if (hadRequests.current && waiting === 0 && status === 'pending') setStatus('');
    hadRequests.current = waiting > 0;
  }, [waiting]);

  useEffect(() => {
    if (!isAdmin) return;
    getDocs(collection(db, 'users'))
      // the teacher's own record has no grade, so it is left out
      .then((snap) => setList(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => s.level)))
      .catch((e) => {
        console.error(e);
        setError(`تعذّر تحميل الطلاب (${e.code || e.message})`);
      });
    getDocs(collection(db, 'subscriptions'))
      .then((snap) => setSubs(Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]))))
      .catch((e) => {
        console.error(e);
        setError(`تعذّر تحميل الاشتراكات (${e.code || e.message})`);
      });
    getDocs(collection(db, 'blocks'))
      .then((snap) => setBlocks(Object.fromEntries(snap.docs.map((d) => [d.id, true]))))
      .catch((e) => {
        console.error(e);
        setError(`تعذّر تحميل المحظورين (${e.code || e.message})`);
      });
  }, [isAdmin]);

  if (loading) return <p className="students">جارٍ التحميل…</p>;
  if (!isAdmin) return <Navigate to="/home" replace />;

  const statusFor = (s) => statusOf(subs?.[s.id]);
  const shown = search(
    (list || []).filter((s) => (!level || s.level === level) && (!subject || s.subject === subject)
      && (!status || statusFor(s) === status)),
    query
  );
  const change = (id, next) => setSubs((all) => ({ ...all, [id]: next }));

  const filter = (label, value, set, items) => (
    <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
      <option value="">{label}</option>
      {items.map((item) => <option key={item}>{item}</option>)}
    </select>
  );

  return (
    <section className="students">
      <AnnouncementForm />
      <h1>طلابي {list && <span>({shown.length})</span>}</h1>
      <div className="filters">
        <input type="search" aria-label="بحث" placeholder="ابحث بالاسم أو الكود" value={query} onChange={(e) => setQuery(e.target.value)} />
        {filter('كل الصفوف', level, setLevel, levels)}
        {filter('كل المواد', subject, setSubject, subjects)}
        <select aria-label="حالة الاشتراك" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">كل الاشتراكات</option>
          {Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
      {waiting > 0 && (
        <button type="button" className="waiting" onClick={() => setStatus(status === 'pending' ? '' : 'pending')}>
          {status === 'pending' ? 'عرض كل الطلاب' : `⏳ طلبات دفع في انتظارك: ${waiting}`}
        </button>
      )}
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
            {subs && <Subscription id={s.id} name={s.name} sub={subs[s.id]} onChange={change} />}
            {blocks && <Block id={s.id} name={s.name} blocked={Boolean(blocks[s.id])} onChange={(id, on) => setBlocks((all) => ({ ...all, [id]: on }))} />}
          </li>
        ))}
      </ul>
    </section>
  );
}
