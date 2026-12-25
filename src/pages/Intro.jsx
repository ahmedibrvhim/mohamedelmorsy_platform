import { Link } from 'react-router-dom';
import heroPic from '../assets/hero-pic.jpg';

export default function Intro() {
  return (
    <main className="screen">
      <h1>منصة المرسي</h1>

      <div className="hero">
        <div className="hero-float">
          <div className="hero-frame">
            <img src={heroPic} alt="الأستاذ محمد المرسي" width="960" height="1050" draggable="false" />
          </div>
        </div>
        <div className="hero-glow" aria-hidden="true" />
      </div>

      <div className="intro-text">
        <h2>الأستاذ محمد المرسي</h2>
        <p className="teacher">أستاذ التاريخ للبكالوريا والثانوية العامة</p>
        <a className="teacher" href="tel:01096344332" dir="ltr">01096344332</a>
        <Link to="/home" className="btn">انقر للدخول</Link>
      </div>
    </main>
  );
}
