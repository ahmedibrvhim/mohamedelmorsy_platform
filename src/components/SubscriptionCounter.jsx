import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { colorOf, daysLeft } from '../subscription.js';

// The student's days left, in a colored circle. Pressing it opens the journey (or payment) page.
export default function SubscriptionCounter() {
  const { loading, signedIn, isAdmin, subscription, subscriptionError, refreshSubscription } = useAuth();
  const show = !loading && signedIn && !isAdmin;

  // the teacher may have confirmed while the student was away
  useEffect(() => {
    if (!show) return;
    const check = () => !document.hidden && refreshSubscription();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [show]);

  if (!show || subscriptionError) return null;

  const days = daysLeft(subscription);
  const number = days.toLocaleString('ar-EG');
  const label = days ? `باقي ${number} يوم في اشتراكك` : 'لا يوجد اشتراك فعّال';

  return (
    <Link to="/journey" className={`counter is-${colorOf(subscription)}`} style={{ '--left': Math.min(days / 31, 1) || 1 }} aria-label={label} title={label}>
      <b>{number}</b>
      <small>يوم</small>
    </Link>
  );
}
