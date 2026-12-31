import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { addDoc, collection, deleteDoc, doc, getDocs, query, serverTimestamp, updateDoc, where } from 'firebase/firestore/lite';
import { db } from '../firebase.js';
import { askServer } from '../bunstream.js';
import { useAuth } from '../auth.jsx';
import { Cover, toCover } from './Cover.jsx';
import PdfScreen from './PdfScreen.jsx';
import Sheet from './Sheet.jsx';
import Icon from './Icon.jsx';

// The PDF cards of one lesson folder
export default function PdfSection({ folder, addTo }) {
  const { isAdmin } = useAuth();
  const [pdfs, setPdfs] = useState(null);
  const [draft, setDraft] = useState(null);
  const [asking, setAsking] = useState(null);
  const [reading, setReading] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pdfsOf = collection(db, 'lessons', folder, 'pdfs');
  const fail = (e) => { console.error(e); setError(e.shown || `لم تنجح العملية (${e.code || e.message}).`); };

  async function load() {
    const snap = await getDocs(isAdmin ? pdfsOf : query(pdfsOf, where('hidden', '==', false)));
    setPdfs(snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0)));
  }
  useEffect(() => { load().catch(fail); }, [folder]);

  async function run(work) {
    setBusy(true);
    setError('');
    try { await work(); await load(); setDraft(null); setAsking(null); } catch (e) { fail(e); }
    setBusy(false);
  }

  const save = (e) => {
    e.preventDefault();
    const { id, file, cover } = draft;
    const data = { title: draft.title.trim(), details: draft.details, cover };
    if (!data.title) return;
    run(async () => {
      if (id) return updateDoc(doc(db, 'lessons', folder, 'pdfs', id), data);
      const { url } = await askServer({ action: 'upload', filename: file.name }, '/api/pdf');
      const sent = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/pdf' }, body: file });
      if (!sent.ok) throw new Error(`Drive ${sent.status}`);
      await addDoc(pdfsOf, { ...data, fileId: (await sent.json()).id, hidden: false, createdAt: serverTimestamp() });
    });
  };
  const toggle = (p) => run(() => updateDoc(doc(db, 'lessons', folder, 'pdfs', p.id), { hidden: !p.hidden }));
  const remove = () => run(async () => {
    await askServer({ action: 'remove', lessonId: folder, pdfId: asking.id }, '/api/pdf');
    await deleteDoc(doc(db, 'lessons', folder, 'pdfs', asking.id));
  });
  const edit = (p) => { setError(''); setDraft({ id: p?.id, title: p?.title || '', details: p?.details || '', cover: p?.cover || '', file: null }); };
  const close = () => { setDraft(null); setAsking(null); setError(''); };
  const change = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const problem = error && <p role="alert" className="lesson-error">⚠️ {error}</p>;

  return (
    <>
      <div className="lesson-bar">
        <h2 className="lesson-title">ملفات PDF</h2>
      </div>
      {isAdmin && addTo && createPortal(<button type="button" className="login-btn" onClick={() => edit()}><Icon name="plus" />إضافة ملف PDF</button>, addTo)}
      {!draft && !asking && problem}
      {!pdfs ? (!error && <p>جارٍ التحميل…</p>) : pdfs.length === 0 ? <p>📭 لا توجد ملفات بعد.</p> : (
        <ul className="lesson-grid">
          {pdfs.map((p) => (
            <li key={p.id} className={p.hidden ? 'lesson-card lesson-video is-hidden' : 'lesson-card lesson-video'}>
              <div className="lesson-cover" style={{ cursor: 'default' }} onContextMenu={(e) => e.preventDefault()}>
                <Cover src={p.cover} />
                {isAdmin && p.hidden && <small className="video-badge">مخفي عن الطلاب</small>}
              </div>
              <div className="video-body">
                <strong dir="auto">{p.title}</strong>
                {p.details && <p dir="auto">{p.details}</p>}
                <button type="button" className="lesson-play" onClick={() => setReading(p)}>📄 فتح الملف</button>
                {isAdmin && (
                  <div className="card-tools">
                    <button type="button" disabled={busy} onClick={() => edit(p)}><Icon name="edit" />تعديل</button>
                    <button type="button" disabled={busy} onClick={() => toggle(p)}><Icon name={p.hidden ? 'eye' : 'eyeOff'} />{p.hidden ? 'إظهار' : 'إخفاء'}</button>
                    <button type="button" className="is-alone" disabled={busy} onClick={() => { setError(''); setAsking(p); }}>🗑️ حذف</button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {draft && (
        <Sheet title={draft.id ? 'تعديل الملف' : 'إضافة ملف'} onClose={close} locked={busy}>
          <form className="lesson-form" onSubmit={save}>
            {!draft.id && (
              <label className="field">ملف PDF
                <input type="file" accept="application/pdf" required disabled={busy} onChange={(e) => {
                  const file = e.target.files[0];
                  if (file) change({ file, title: draft.title || file.name.replace(/\.pdf$/i, '') });
                }} />
              </label>
            )}
            <label className="field">عنوان الملف
              <input value={draft.title} maxLength={80} required disabled={busy} onChange={(e) => change({ title: e.target.value })} />
            </label>
            <label className="field">التفاصيل
              <textarea value={draft.details} maxLength={300} rows={3} disabled={busy} onChange={(e) => change({ details: e.target.value })} />
            </label>
            <label className="field">صورة الغلاف
              <input type="file" accept="image/*" disabled={busy} onChange={async (e) => {
                const file = e.target.files[0];
                if (file) try { change({ cover: await toCover(file) }); } catch (err) { fail(err); }
              }} />
            </label>
            {draft.cover && <div className="lesson-preview"><Cover src={draft.cover} /></div>}
            {problem}
            <div className="sheet-actions">
              <button type="button" className="login-btn is-quiet" disabled={busy} onClick={close}>إلغاء</button>
              <button type="submit" className="login-btn" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
            </div>
          </form>
        </Sheet>
      )}
      {asking && (
        <Sheet title="حذف الملف" onClose={close} locked={busy}>
          <p>هل تريد حذف <bdi>«{asking.title}»</bdi>؟</p>
          {problem}
          <div className="sheet-actions">
            <button type="button" className="login-btn is-quiet" disabled={busy} onClick={close}>إلغاء</button>
            <button type="button" className="login-btn is-danger" disabled={busy} onClick={remove}>تأكيد الحذف</button>
          </div>
        </Sheet>
      )}
      {reading && <PdfScreen lessonId={folder} pdf={reading} onClose={() => setReading(null)} />}
    </>
  );
}
