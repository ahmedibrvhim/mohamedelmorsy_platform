import { useEffect, useState } from 'react';
import Avatar from './Avatar.jsx';
import { useAuth } from '../auth.jsx';

const CHECK_MS = 2400; // the doors stay closed at least this long
const HOLD_MS = 3000; // time to read the welcome before the platform appears
const LEAVE_MS = 700; // same as the .is-leaving animation

// The gate shown after signing in: the doors close, the account is checked,
// then they open on the teacher or student portal, which leads into the platform by itself.
export default function Welcome({ onChecked }) {
  const { loading, profileOpen, name, isAdmin, isNew, endWelcome } = useAuth();
  const [waited, setWaited] = useState(false);
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // a new account fills the profile in front of the closed doors first
  const ready = waited && !loading && !profileOpen;

  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), CHECK_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (waited && !loading) onChecked();
  }, [waited, loading, onChecked]);

  // once open, the doors stay open
  useEffect(() => {
    if (ready) setOpen(true);
  }, [ready]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => setLeaving(true), HOLD_MS);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(endWelcome, LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  const role = isAdmin ? 'بوابة المعلم' : 'بوابة الطالب';

  return (
    <div className={['portal', isAdmin && 'is-admin', open && 'is-open', leaving && 'is-leaving'].filter(Boolean).join(' ')} role="dialog" aria-modal="true" aria-label="مرحبًا">
      {open && (
        <div className="portal-view">
          <div className="portal-content">
            <p className="portal-role">{role}</p>
            <div className="portal-ring">
              <Avatar />
            </div>
            <h2>أهلًا يا {name}</h2>
            <p className="portal-done">{isNew ? 'تم إنشاء حسابك بنجاح ✓' : 'تم تسجيل الدخول بنجاح ✓'}</p>
          </div>
        </div>
      )}

      <div className="door door-left" aria-hidden="true" />
      <div className="door door-right" aria-hidden="true" />

      <div className="gate-lock" aria-hidden={open}>
        <div className="gate-emblem">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle className="gate-track" cx="50" cy="50" r="46" />
            <circle className="gate-progress" cx="50" cy="50" r="46" pathLength="100" />
          </svg>
          <span>المُرسي</span>
        </div>
        <p className="gate-status" role="status">
          <span>جارٍ التحقق من حسابك…</span>
          <span>جارٍ تجهيز بوابتك…</span>
        </p>
      </div>
    </div>
  );
}
