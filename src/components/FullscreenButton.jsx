import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';

// iPhone Safari has no full screen for web pages, so the button is not shown there.
export default function FullscreenButton({ className, withText }) {
  const [full, setFull] = useState(() => Boolean(document.fullscreenElement));

  useEffect(() => {
    const update = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  if (!document.fullscreenEnabled) return null;

  const label = full ? 'الخروج من ملء الشاشة' : 'ملء الشاشة';
  function toggle() {
    const done = full ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    done.catch(console.error);
  }

  return (
    <button type="button" className={className} onClick={toggle} aria-label={label} title={label}>
      <Icon name={full ? 'shrink' : 'expand'} />
      {withText && label}
    </button>
  );
}
