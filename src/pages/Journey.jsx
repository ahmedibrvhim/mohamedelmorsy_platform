import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { statusOf } from '../subscription.js';
import Payment from './Payment.jsx';
import JourneyTicker from '../components/JourneyTicker.jsx';

export default function Journey() {
  const { loading, signedIn, isAdmin, subscription, subscriptionError, refreshSubscription } = useAuth();
  const status = statusOf(subscription);

  // ask again on opening the page and on returning to it: the teacher may have confirmed meanwhile
  useEffect(() => {
    if (!signedIn || isAdmin) return;
    const check = () => !document.hidden && refreshSubscription();
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [signedIn, isAdmin]);

  // wait for the account check, so a signed-in student is never sent away by mistake
  if (loading) return <p className="journey">جارٍ التحقق من حسابك…</p>;
  if (!signedIn) return <Navigate to="/home" replace state={{ needLogin: true }} />;

  if (!isAdmin && status !== 'active') {
    // never ask someone to pay when we could not read whether he already did
    if (subscriptionError) {
      return (
        <section className="journey">
          <p role="alert">تعذّر التحقق من اشتراكك. تأكد من الإنترنت.</p>
          <button type="button" className="btn" onClick={refreshSubscription}>حاول مرة أخرى</button>
        </section>
      );
    }
    return (
      <div className="journey-wrap">
        <JourneyTicker />
        <Payment />
      </div>
    );
  }

  return (
    <div className="journey-wrap">
      <JourneyTicker canEdit={isAdmin} />
      <section className="journey">
        <h1>قريبًا</h1>
      </section>
    </div>
  );
}
