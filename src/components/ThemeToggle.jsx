import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';

// The saved theme is applied in index.html before the page is drawn.
// there is one in the navbar and one in the menu, so each hears when the other changes the theme
export default function ThemeToggle({ className = 'icon-btn theme-toggle', withText }) {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'dark');
  const light = theme === 'light';

  useEffect(() => {
    const update = () => setTheme(document.documentElement.dataset.theme || 'dark');
    window.addEventListener('themechange', update);
    return () => window.removeEventListener('themechange', update);
  }, []);

  function toggle() {
    const next = light ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    document.querySelector('meta[name="theme-color"]').content = next === 'light' ? '#f0fafc' : '#030611';
    try { localStorage.setItem('theme', next); } catch { /* storage blocked: lasts until reload */ }
    window.dispatchEvent(new Event('themechange'));
  }

  const label = light ? 'التبديل إلى الوضع الغامق' : 'التبديل إلى الوضع الفاتح';
  return (
    <button type="button" className={className} onClick={toggle} aria-label={label} title={label}>
      <Icon name={light ? 'moon' : 'sun'} />
      {withText && label}
    </button>
  );
}
