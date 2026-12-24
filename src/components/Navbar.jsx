import { forwardRef } from 'react';
import { Link } from 'react-router-dom';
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

      <div className="user-chip">
        <span className="user-pic">
          <Avatar />
          <span className="status-dot" aria-hidden="true" />
        </span>
        <p>
          <small>مسجل الدخول كـ</small>
          <strong>{user.name}</strong>
        </p>
      </div>
    </header>
  );
});

export default Navbar;
