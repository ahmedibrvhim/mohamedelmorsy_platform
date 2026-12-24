import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Intro from './pages/Intro.jsx';
import Home from './pages/Home.jsx';

export default function App() {
  return (
    <Routes>
      <Route index element={<Intro />} />
      <Route element={<Layout />}>
        <Route path="home" element={<Home />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
