import { Navigate, Route, Routes } from 'react-router-dom';
import useIntroOnReturn from './useIntroOnReturn.js';
import Layout from './components/Layout.jsx';
import Intro from './pages/Intro.jsx';
import Home from './pages/Home.jsx';
import Journey from './pages/Journey.jsx';
import Login from './pages/Login.jsx';
import Lessons from './pages/Lessons.jsx';
import Students from './pages/Students.jsx';

export default function App() {
  useIntroOnReturn();

  return (
    <Routes>
      <Route index element={<Intro />} />
      <Route element={<Layout />}>
        <Route path="home" element={<Home />} />
        <Route path="journey" element={<Journey />} />
        <Route path="lessons" element={<Lessons />} />
        <Route path="students" element={<Students />} />
        <Route path="login" element={<Login />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
