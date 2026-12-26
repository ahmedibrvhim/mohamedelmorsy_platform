import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

// Opens the journey page for signed-in users. For guests it stays locked and explains why when pressed.
export default function JourneyButton({ inNavbar = false }) {
  const { loading, signedIn } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const base = inNavbar ? 'journey-nav' : 'btn journey-hero';
  // the navbar is narrow on phones, so only the last word stays there
  const label = inNavbar
    ? <span><span className="journey-long">ابدأ </span>رحلتك</span>
    : <span>ابدأ رحلتك دلوقتي</span>;

  if (signedIn) {
    return (
      <Link to="/journey" className={`${base} is-ready`}>
        <span aria-hidden="true">🚀</span>
        {label}
      </Link>
    );
  }

  return (
    <button
      type="button"
      className={`${base} is-locked`}
      disabled={loading}
      title={loading ? undefined : 'سجّل الدخول لتفعيل الزر'}
      // the message travels with the page, so the same notice serves the button and the blocked address
      onClick={() => navigate(pathname, { replace: true, state: { needLogin: true } })}
    >
      <span aria-hidden="true">🔒</span>
      {label}
      {!inNavbar && !loading && <span className="soon">سجّل دخول</span>}
      {!loading && <span className="sr-only"> (سجّل الدخول أولًا)</span>}
    </button>
  );
}
