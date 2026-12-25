import { useState } from 'react';
import Avatar from './Avatar.jsx';
import { useAuth } from '../auth.jsx';

// A gate that greets the user after signing in. It stays until the button is pressed.
export default function Welcome() {
  const { loading, name, isNew, endWelcome } = useAuth();
  const [opening, setOpening] = useState(false);

  function open() {
    setOpening(true);
    setTimeout(endWelcome, 1500); // the doors take 1.4s
  }

  return (
    <div className={opening ? 'gate is-opening' : 'gate'} role="dialog" aria-modal="true" aria-label="مرحبًا">
      <div className="gate-door" />
      <div className="gate-door" />
      <div className="gate-content">
        {loading ? (
          <p role="status">جارٍ فتح البوابة…</p>
        ) : (
          <>
            <Avatar />
            <h2>أهلًا يا {name} 👋</h2>
            <p>{isNew ? 'تم إنشاء حسابك بنجاح ✓' : 'تم تسجيل الدخول بنجاح ✓'}</p>
            <button type="button" className="btn" onClick={open} disabled={opening} autoFocus>ادخل المنصة</button>
          </>
        )}
      </div>
    </div>
  );
}
