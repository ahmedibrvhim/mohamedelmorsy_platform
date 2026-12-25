import { useEffect } from 'react';
import Avatar from './Avatar.jsx';
import { useAuth } from '../auth.jsx';

const DURATION = 3000; // keep in step with the gate animation in styles.css

// A gate that greets the user after signing in, then opens onto the page.
export default function Welcome() {
  const { loading, name, isNew, endWelcome } = useAuth();

  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(endWelcome, DURATION);
    return () => clearTimeout(timer);
  }, [loading]);

  return (
    <div className={loading ? 'gate' : 'gate is-ready'} role="status" onClick={loading ? undefined : endWelcome}>
      <div className="gate-door" />
      <div className="gate-door" />
      <div className="gate-content">
        {loading ? (
          <p>جارٍ فتح البوابة…</p>
        ) : (
          <>
            <Avatar />
            <h2>أهلًا يا {name} 👋</h2>
            <p>{isNew ? 'تم إنشاء حسابك بنجاح ✓' : 'تم تسجيل الدخول بنجاح ✓'}</p>
          </>
        )}
      </div>
    </div>
  );
}
