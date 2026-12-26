import { Link } from 'react-router-dom';

export default function LoginNotice({ onDone, onLoginPage }) {
  return (
    <div className="notice" role="alert">
      <span aria-hidden="true">🔒</span>
      <p>لازم تسجّل الدخول الأول</p>
      {!onLoginPage && <Link to="/login" className="login-btn" onClick={onDone}>دخول</Link>}
    </div>
  );
}
