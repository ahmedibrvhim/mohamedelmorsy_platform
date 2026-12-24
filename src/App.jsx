import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Intro from './pages/Intro.jsx';
import Home from './pages/Home.jsx';
import { links } from './links.js';

export default function App() {
  return (
    <Routes>
      <Route index element={<Intro />} />
      <Route element={<Layout />}>
        <Route path="home" element={<Home />} />
        {/* Empty pages for now: give each one its own component when ready. */}
        {links.slice(1).map(({ to, label }) => (
          <Route key={to} path={to} element={<h1 className="sr-only">{label}</h1>} />
        ))}
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
