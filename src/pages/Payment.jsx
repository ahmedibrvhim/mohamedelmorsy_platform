import { useState } from 'react';
import { useAuth } from '../auth.jsx';
import { METHODS, PRICE, statusOf } from '../subscription.js';
import { cleanPhone, isPhone } from '../profile.js';

const price = PRICE.toLocaleString('ar-EG');

// Shown inside the journey page until the teacher confirms the payment.
export default function Payment() {
  const { subscription, requestSubscription, refreshSubscription } = useAuth();
  const status = statusOf(subscription);
  const [editing, setEditing] = useState(false);
  const [method, setMethod] = useState(subscription?.method || 'vodafone');
  const [sender, setSender] = useState(subscription?.sender || '');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const chosen = METHODS[method];

  function pick(key) {
    setMethod(key);
    setSender('');
    setCopied(false);
    setError('');
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(chosen.number);
      setCopied(true);
    } catch {
      setError('تعذّر النسخ. اكتب الرقم يدويًا.');
    }
  }

  async function submit(e) {
    e.preventDefault();
    const from = method === 'center' ? '' : sender.trim();
    if (method === 'vodafone' && !isPhone(from)) return setError('اكتب رقم المحفظة اللي حوّلت منه (11 رقم).');
    if (method === 'instapay' && from.length < 3) return setError('اكتب رقم الموبايل أو عنوان إنستاباي اللي حوّلت منه.');
    setBusy(true);
    setError('');
    try {
      await requestSubscription(method, from);
      setEditing(false);
      setMessage('');
    } catch (err) {
      console.error(err);
      setError('لم يتم إرسال الطلب. تأكد من الإنترنت وحاول مرة أخرى.');
    }
    setBusy(false);
  }

  async function check() {
    setBusy(true);
    setMessage('');
    const ok = await refreshSubscription();
    setMessage(ok ? 'طلبك لسه في انتظار تأكيد المستر.' : 'تعذّر التحقق. تأكد من الإنترنت.');
    setBusy(false);
  }

  if (status === 'pending' && !editing) {
    const sent = METHODS[subscription.method];
    return (
      <section className={`pay is-pending m-${subscription.method}`}>
        <div className="pay-card">
          <span className="pay-hourglass" aria-hidden="true">⏳</span>
          <h1>طلبك قيد المراجعة</h1>
          <p>أول ما المستر يأكد الدفع، رحلتك هتتفتح على طول.</p>
          <dl className="pay-summary">
            <div><dt>طريقة الدفع</dt><dd>{sent?.name}</dd></div>
            <div><dt>المبلغ</dt><dd>{price} جنيه</dd></div>
            {subscription.sender && <div><dt>حوّلت من</dt><dd><bdi dir="ltr">{subscription.sender}</bdi></dd></div>}
          </dl>
          {subscription.method === 'center' && <p>ادفع للمستر في المقر علشان يأكد اشتراكك.</p>}
          <button type="button" className="pay-btn" onClick={check} disabled={busy}>{busy ? 'جارٍ التحقق…' : 'تحديث حالة الطلب'}</button>
          <button type="button" className="text-btn" onClick={() => setEditing(true)}>تعديل الطلب</button>
          <p role="status">{message}</p>
        </div>
      </section>
    );
  }

  return (
    <section className={`pay m-${method}`}>
      <header className="pay-head">
        <h1>اشترك وابدأ رحلتك</h1>
        <p className="pay-price"><strong>{price}</strong> جنيه / شهريًا</p>
      </header>

      {status === 'expired' && <p className="pay-note">اشتراكك الشهري انتهى. جدّده علشان تكمل رحلتك.</p>}
      {status === 'rejected' && <p className="pay-note is-bad" role="alert">لم يتم تأكيد الدفع. راجع البيانات وابعت الطلب تاني.</p>}

      <form className="pay-card" onSubmit={submit} noValidate>
        <fieldset className="pay-methods">
          <legend>اختر طريقة الدفع</legend>
          {Object.entries(METHODS).map(([key, m]) => (
            <label key={key} className={`pay-method m-${key}`}>
              <input type="radio" name="method" value={key} checked={method === key} onChange={() => pick(key)} />
              <span aria-hidden="true">{m.icon}</span>
              <b>{m.name}</b>
            </label>
          ))}
        </fieldset>

        {chosen.number ? (
          <>
            <div className="pay-to">
              <span>حوّل <b>{price} جنيه</b> {method === 'vodafone' ? 'على محفظة فودافون كاش' : 'بإنستاباي على الرقم'}</span>
              <bdi dir="ltr">{chosen.number}</bdi>
              <button type="button" onClick={copy}>{copied ? 'تم النسخ ✓' : 'نسخ الرقم'}</button>
            </div>
            <label className="field">
              {method === 'vodafone' ? 'رقم المحفظة اللي حوّلت منه' : 'رقم الموبايل أو عنوان إنستاباي اللي حوّلت منه'}
              <input
                dir="ltr"
                type={method === 'vodafone' ? 'tel' : 'text'}
                inputMode={method === 'vodafone' ? 'numeric' : 'text'}
                autoCapitalize="none"
                maxLength={method === 'vodafone' ? undefined : 60}
                value={sender}
                onChange={(e) => setSender(method === 'vodafone' ? cleanPhone(e.target.value) : e.target.value)}
              />
            </label>
          </>
        ) : (
          <div className="pay-to">
            <span>ادفع <b>{price} جنيه</b> للمستر في المقر</span>
            <span>ابعت الطلب دلوقتي، والمستر هيأكده لما يستلم المبلغ.</span>
          </div>
        )}

        {error && <p className="login-error" role="alert">{error}</p>}
        <button type="submit" className="pay-btn" disabled={busy}>
          {busy ? 'جارٍ الإرسال…' : chosen.number ? 'حوّلت المبلغ، ابعت الطلب' : 'ابعت الطلب'}
        </button>
        {editing && <button type="button" className="text-btn" onClick={() => setEditing(false)}>إلغاء التعديل</button>}
      </form>
    </section>
  );
}
