import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

// Phones often keep the page alive instead of loading it again.
// After this long in the background, coming back counts as opening the site again.
const AWAY_MS = 5 * 60 * 1000;

export default function useIntroOnReturn() {
  const navigate = useNavigate();

  useEffect(() => {
    let hiddenAt = null;
    const restart = () => {
      // never throw away a form that is being filled (students leave to pay, then come back), or interrupt the gate
      if (!document.querySelector('dialog[open], .portal, .pay, .ticker-editor')) navigate('/', { replace: true });
    };
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt >= AWAY_MS) restart();
    };
    // the page restored from the back/forward memory
    const onShow = (e) => e.persisted && restart();

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onShow);
    };
  }, [navigate]);
}
