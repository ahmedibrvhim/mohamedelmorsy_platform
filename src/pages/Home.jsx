import { Link } from 'react-router-dom';

// Temporary page: the platform's main page will be built here.
export default function Home() {
  return (
    <main className="screen">
      <div className="intro-text">
        <h1>أهلاً بك</h1>
        <p className="teacher">الصفحة الرئيسية قريباً</p>
        <Link to="/" className="btn">رجوع</Link>
      </div>
    </main>
  );
}
