import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './visits.js';
import { AuthProvider } from './auth.jsx';
import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/el-messiri/700.css';
import '@fontsource/amiri/700.css';
import './styles.css';

// iPhone Safari ignores the viewport zoom limit, so block its pinch gesture too
document.addEventListener('gesturestart', (e) => e.preventDefault());

// every time the site is opened or reloaded it starts at the intro page
if (window.location.pathname !== '/') window.history.replaceState(null, '', '/');

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <AuthProvider>
      <App />
    </AuthProvider>
  </BrowserRouter>
);
