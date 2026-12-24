import { useEffect, useRef } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { links } from '../links.js';
import Icon from './Icon.jsx';

export default function Sidebar({ open, onClose }) {
  const closeRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  return (
    <div className={open ? 'drawer is-open' : 'drawer'}>
      <div className="backdrop" onClick={onClose} aria-hidden="true" />
      <aside id="sidebar" className="sidebar" role="dialog" aria-modal="true" aria-label="القائمة الجانبية">
        <div className="sidebar-head">
          <div>
            <p className="sidebar-title">منصة الحوت</p>
            <p className="sidebar-sub">للأستاذ محمد المرسي</p>
          </div>
          <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق القائمة">
            <Icon name="close" />
          </button>
        </div>

        <nav className="sidebar-links" aria-label="القائمة الجانبية">
          {links.map(({ to, label, icon }, i) => (
            <NavLink key={to} to={to} onClick={onClose} style={{ '--i': i }}>
              <Icon name={icon} />
              {label}
            </NavLink>
          ))}
        </nav>

        <Link to="/" className="sidebar-exit" onClick={onClose}>
          <Icon name="back" />
          الصفحة الأولى
        </Link>
      </aside>
    </div>
  );
}
