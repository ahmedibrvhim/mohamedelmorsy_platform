import { useEffect, useState } from 'react';
import Avatar from './Avatar.jsx';
import { useAuth } from '../auth.jsx';

// The portal shown after signing in. It stays until the button is pressed.
export default function Welcome() {
  const { loading, name, isAdmin, isNew, endWelcome } = useAuth();
  const [waited, setWaited] = useState(false); // so the ring never just flashes
  const [leaving, setLeaving] = useState(false);
  const ready = waited && !loading;

  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), 1800);
    return () => clearTimeout(timer);
  }, []);

  function enter() {
    setLeaving(true);
    setTimeout(endWelcome, 700);
  }

  return (
    <div className={['portal', ready && 'is-ready', leaving && 'is-leaving'].filter(Boolean).join(' ')} role="dialog" aria-modal="true" aria-label="مرحبًا">
      <div className="portal-ring">
        <Avatar />
      </div>
      {ready && (
        <div className="portal-text">
          <p className="portal-role">{isAdmin ? 'بوابة المعلم' : 'بوابة الطالب'}</p>
          <h2>أهلًا يا {name}</h2>
          <p>{isNew ? 'تم إنشاء حسابك بنجاح ✓' : 'تم تسجيل الدخول بنجاح ✓'}</p>
          <button type="button" className="btn" onClick={enter} disabled={leaving} autoFocus>ادخل المنصة</button>
        </div>
      )}
    </div>
  );
}
