import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { stages, subjects, levels, stageOf } from '../levels.js';
import { governorates, cleanName, isFullName, cleanPhone, isPhone } from '../profile.js';
import Icon from './Icon.jsx';
import PhotoEditor from './PhotoEditor.jsx';

async function loadImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const takenMessage = 'رقم الموبايل ده مسجل بحساب تاني. اكتب رقم مختلف.';

export default function ProfileDialog() {
  const { isAdmin, mustFill, profile, profileError, saveProfile, closeProfile, logout, phoneTaken } = useAuth();
  const ref = useRef(null);
  // once saved, these cannot be changed; only the name, mobile number and picture can
  const locked = {
    level: levels.includes(profile?.level),
    subject: subjects.includes(profile?.subject),
    governorate: governorates.includes(profile?.governorate),
    city: Boolean(profile?.city),
  };
  const [form, setForm] = useState(() => {
    const saved = { name: '', level: '', subject: '', phone: '', governorate: '', city: '', photo: '', ...profile };
    const stage = stageOf(saved.level);
    return {
      ...saved,
      stage: stage?.name || '',
      level: stage ? saved.level : '',
      // the subject follows the level; a saved one stays, as it cannot be changed
      subject: locked.subject ? saved.subject : stage?.subject || '',
    };
  });
  const [picked, setPicked] = useState(null); // picture being edited
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(phoneTaken ? takenMessage : profileError);

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);

  // A phone keyboard covers the page without resizing it, so keep the window inside the part still visible.
  useEffect(() => {
    const view = window.visualViewport;
    const dialog = ref.current;
    if (!view) return;
    const fit = () => {
      dialog.style.setProperty('--view-top', `${view.offsetTop}px`);
      dialog.style.setProperty('--view-height', `${view.height}px`);
    };
    // when the keyboard opens or closes, bring the field being typed in to the middle
    const resize = () => {
      fit();
      const field = document.activeElement;
      if (dialog.contains(field) && field.matches('input, select')) field.scrollIntoView({ block: 'center' });
    };
    fit();
    view.addEventListener('resize', resize);
    view.addEventListener('scroll', fit);
    return () => {
      view.removeEventListener('resize', resize);
      view.removeEventListener('scroll', fit);
    };
  }, []);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  // a new stage clears the grade and picks that stage's subject
  const setStage = (e) => {
    const stage = stages.find((s) => s.name === e.target.value);
    setForm((f) => ({ ...f, stage: stage.name, level: '', subject: locked.subject ? f.subject : stage.subject }));
  };

  async function pickPhoto(e) {
    const file = e.target.files[0];
    e.target.value = ''; // allows choosing the same file again
    if (!file) return;
    try {
      setPicked(await loadImage(file));
      setError('');
    } catch {
      setError('تعذّر فتح الصورة. اختر صورة JPG أو PNG.');
    }
  }

  async function submit(e) {
    e.preventDefault();
    const name = cleanName(form.name);
    const phone = cleanPhone(form.phone);
    const city = form.city.trim();
    if (isAdmin) {
      if (name.length < 2) return setError('اكتب اسمك.');
      if (phone && !isPhone(phone)) return setError('اكتب رقم موبايل صحيح من 11 رقمًا.');
    } else {
      if (!isFullName(name)) return setError('اكتب اسمك رباعي (4 كلمات) بالعربي أو بالإنجليزي.');
      if (!isPhone(phone)) return setError('اكتب رقم موبايل صحيح من 11 رقمًا.');
      if (!form.level || !form.subject) return setError('اختر الصف والمادة.');
      if (!form.governorate) return setError('اختر المحافظة.');
      if (city.length < 2) return setError('اكتب اسم المدينة.');
    }
    setBusy(true);
    setError('');
    try {
      // the student's code is the mobile number itself
      const student = { level: form.level, subject: form.subject, governorate: form.governorate, city, code: phone };
      await saveProfile({ name, phone, ...(!isAdmin && student), photo: form.photo });
    } catch (err) {
      console.error(err);
      setError(err.code === 'phone-taken' ? takenMessage : 'لم يتم الحفظ. تأكد من الإنترنت وحاول مرة أخرى.');
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      className="profile-dialog"
      onCancel={(e) => mustFill && e.preventDefault()}
      // some browsers close on a second Escape anyway, so open it again
      onClose={() => (mustFill ? ref.current.showModal() : closeProfile())}
      aria-labelledby="profile-title"
    >
      <form onSubmit={submit}>
        <h2 id="profile-title">ملفك الشخصي</h2>

        {picked ? (
          <PhotoEditor
            image={picked}
            onCancel={() => setPicked(null)}
            onDone={(photo) => { setForm((f) => ({ ...f, photo })); setPicked(null); }}
          />
        ) : (
          <label className="photo-pick">
            <span className="avatar">
              {form.photo ? <img src={form.photo} alt="" /> : <Icon name="user" />}
            </span>
            <span className="text-btn">{form.photo ? 'تغيير الصورة' : 'إضافة صورة (اختياري)'}</span>
            <input type="file" accept="image/*" className="sr-only" onChange={pickPhoto} />
          </label>
        )}

        <label className="field">
          {isAdmin ? 'الاسم' : 'الاسم رباعي'}
          <input value={form.name} onChange={set('name')} autoComplete="name" maxLength={60} placeholder={isAdmin ? undefined : 'بالعربي أو بالإنجليزي'} required />
        </label>
        {!isAdmin && (
          <>
        <label className="field">
          المرحلة الدراسية
          <select value={form.stage} onChange={setStage} required disabled={locked.level}>
            <option value="" disabled>اختر المرحلة</option>
            {stages.map((s) => <option key={s.name}>{s.name}</option>)}
          </select>
        </label>
        <label className="field">
          الصف
          <select value={form.level} onChange={set('level')} required disabled={locked.level || !form.stage}>
            <option value="" disabled>{form.stage ? 'اختر صفك' : 'اختر المرحلة أولًا'}</option>
            {stages.find((s) => s.name === form.stage)?.levels.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="field">
          المادة
          <select value={form.subject} required disabled>
            <option value="" disabled>تتحدد حسب المرحلة</option>
            {subjects.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="field">
          المحافظة
          <select value={form.governorate} onChange={set('governorate')} required disabled={locked.governorate}>
            <option value="" disabled>اختر المحافظة</option>
            {governorates.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="field">
          المدينة
          <input value={form.city} onChange={set('city')} autoComplete="address-level2" maxLength={40} required disabled={locked.city} />
        </label>
          </>
        )}
        <label className="field">
          رقم الموبايل
          <input type="tel" inputMode="numeric" dir="ltr" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: cleanPhone(e.target.value) }))} autoComplete="tel" required={!isAdmin} />
        </label>

        {!isAdmin && locked.level && <p className="locked-note">تقدر تعدّل الاسم والموبايل والصورة بس. لتغيير باقي البيانات كلّم المستر.</p>}

        {error && <p className="login-error" role="alert">{error}</p>}

        <button type="submit" className="btn" disabled={busy || Boolean(picked)}>{busy ? 'جارٍ الحفظ…' : 'حفظ البيانات'}</button>
        {mustFill ? (
          <button type="button" className="text-btn" onClick={logout}>تسجيل الخروج</button>
        ) : (
          <button type="button" className="text-btn" onClick={closeProfile}>إغلاق</button>
        )}
      </form>
    </dialog>
  );
}
