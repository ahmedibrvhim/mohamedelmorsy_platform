import { forwardRef } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { links } from '../links.js';
import Icon from './Icon.jsx';
import Avatar from './Avatar.jsx';
import { user } from '../user.js';

const Navbar = forwardRef(function Navbar({ open, onMenu }, menuRef) {
  return (
    <header className="navbar">
      <button
        ref={menuRef}
        type="button"
        className="icon-btn"
        onClick={onMenu}
        aria-label="فتح القائمة"
        aria-expanded={open}
        aria-controls="sidebar"
      >
        <Icon name="menu" />
      </button>

      <Link to="/home" className="brand">
        <span aria-hidden="true">🧭</span> منصة الحوت
      </Link>

      <nav className="nav-links" aria-label="التنقل الرئيسي">
        {links.map(({ to, label }) => (
          <NavLink key={to} to={to}>{label}</NavLink>
        ))}
      </nav>

      <div className="user-chip">
        <Avatar />
        <p>
          <small>مسجل الدخول كـ</small>
          <strong>{user.name}</strong>
        </p>
      </div>
    </header>
  );
});

export default Navbar;
