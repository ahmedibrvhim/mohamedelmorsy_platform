import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './visits.js';
import './keepAwake.js';
import './viewport.js';
import { AuthProvider } from './auth.jsx';
import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/el-messiri/700.css';
import '@fontsource/amiri/700.css';
import './styles.css';

// iPhone Safari ignores the viewport zoom limit, so block its pinch gesture too
document.addEventListener('gesturestart', (e) => e.preventDefault());

// every time the site is opened or reloaded it starts at the intro page,
// except the journey address, which checks the sign-in itself
if (!['/', '/journey', '/journey/'].includes(window.location.pathname)) window.history.replaceState(null, '', '/');

// Draw the page only after its fonts arrive, so the text never changes shape in front of the visitor.
const fonts = ['400 1em Cairo', '600 1em Cairo', '700 1em Cairo', '700 1em "El Messiri"', '700 1em Amiri'];
// the sample makes the browser fetch both the Arabic and the Latin files
const loadFonts = () => Promise.all(fonts.map((font) => document.fonts.load(font, 'منصة Google 0123')));
// the styles that name the font files must be read first
const stylesReady = new Promise((done) => {
  if (document.readyState === 'complete') done();
  else window.addEventListener('load', done, { once: true });
});
// on a very slow connection show the page anyway
const tooLong = new Promise((done) => setTimeout(done, 3000));

function start() {
  createRoot(document.getElementById('root')).render(
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  );
}

Promise.race([stylesReady.then(loadFonts), tooLong]).catch(console.error).finally(start);
