import { Navigate, Route, Routes } from 'react-router-dom';
import Intro from './pages/Intro.jsx';
import Home from './pages/Home.jsx';

export default function App() {
  return (
    <Routes>
      <Route index element={<Intro />} />
      <Route path="home" element={<Home />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
