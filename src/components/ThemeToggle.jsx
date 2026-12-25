import { useState } from 'react';
import Icon from './Icon.jsx';

// The saved theme is applied in index.html before the page is drawn.
export default function ThemeToggle() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'dark');
  const light = theme === 'light';

  function toggle() {
    const next = light ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    document.querySelector('meta[name="theme-color"]').content = next === 'light' ? '#f0fafc' : '#030611';
    try { localStorage.setItem('theme', next); } catch { /* storage blocked: lasts until reload */ }
    setTheme(next);
  }

  const label = light ? 'التبديل إلى الوضع الغامق' : 'التبديل إلى الوضع الفاتح';
  return (
    <button type="button" className="icon-btn theme-toggle" onClick={toggle} aria-label={label} title={label}>
      <Icon name={light ? 'moon' : 'sun'} />
    </button>
  );
}
