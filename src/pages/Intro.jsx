import { Link } from 'react-router-dom';
import heroPic from '../assets/hero-pic.jpg';

export default function Intro() {
  return (
    <main className="screen intro">
      <h1>منصة المرسي</h1>

      <div className="poster">
        <img src={heroPic} alt="الأستاذ محمد المرسي يحمل مجسم الكرة الأرضية" width="960" height="1050" draggable="false" />
      </div>

      <div className="intro-text">
        <h2>الأستاذ محمد المرسي</h2>
        <p className="teacher">أستاذ التاريخ للبكالوريا والثانوية العامة</p>
        <a className="phone" href="tel:01096344332" dir="ltr">01096344332</a>
        <Link to="/home" className="btn">انقر للدخول</Link>
      </div>
    </main>
  );
}
