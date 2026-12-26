import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import JourneyButton from '../components/JourneyButton.jsx';
import VisitorCount from '../components/VisitorCount.jsx';
import WhyMorsi from '../components/WhyMorsi.jsx';

export default function Home() {
  const { loading, signedIn } = useAuth();

  return (
    <section className="home">
      <h1>
        <span className="home-kicker">اكتشف الدراسات و التاريخ بطريقة جديدة !</span>
        <span className="home-name">المُرسي</span>
      </h1>
      <p className="home-tagline">الدراسات و التاريخ كما لم تراهم من قبل 💪</p>
      <p className="home-call">دلدل ويلا بينا نبدأ</p>

      <div className="home-actions">
        <JourneyButton />
        {loading || signedIn ? (
          <button type="button" className="btn is-outline" disabled>
            {loading ? 'جارٍ التحميل…' : 'تم تسجيل الدخول ✓'}
          </button>
        ) : (
          <Link to="/login" className="btn is-outline login-target">لديك حساب؟ سجل دخول</Link>
        )}
      </div>

      <VisitorCount />
      <WhyMorsi />
    </section>
  );
}
