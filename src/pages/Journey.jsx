import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function Journey() {
  const { loading, signedIn } = useAuth();

  // wait for the account check, so a signed-in student is never sent away by mistake
  if (loading) return <p className="journey">جارٍ التحقق من حسابك…</p>;
  if (!signedIn) return <Navigate to="/home" replace state={{ needLogin: true }} />;

  return (
    <section className="journey">
      <span className="journey-icon" aria-hidden="true">📩</span>
      <h1>طلب الانضمام للمنصة</h1>
      <p>قدّم طلبك علشان تدخل المنصة وتبدأ رحلتك</p>
      <button type="button" className="btn" disabled>
        إرسال الطلب
        <span className="soon">قريبًا</span>
      </button>
    </section>
  );
}
