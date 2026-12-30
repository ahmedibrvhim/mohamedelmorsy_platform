import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { setCurrentVideo } from '../videoNow.js';
import FullscreenButton from './FullscreenButton.jsx';

// The open video, filling the whole window. The chat button stays on top of it.
export default function VideoScreen({ title, url, onClose }) {
  const frame = useRef(null);

  // talks to the player with "player.js" messages: pause it, and follow its time
  useEffect(() => {
    let seconds = null; // unknown until the player reports it
    const origin = url ? new URL(url).origin : null;
    const tell = (method, value) => {
      if (origin) frame.current?.contentWindow?.postMessage(JSON.stringify({ context: 'player.js', version: '0.0.11', method, value }), origin);
    };
    const listen = () => tell('addEventListener', 'timeupdate');
    const hear = (e) => {
      if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
      let data = e.data;
      if (typeof data === 'string') {
        try { data = JSON.parse(data); } catch { return; }
      }
      if (data?.context !== 'player.js') return;
      if (data.event === 'ready') listen();
      if (data.event === 'timeupdate' && Number.isFinite(data.value?.seconds)) seconds = data.value.seconds;
    };
    window.addEventListener('message', hear);
    const node = frame.current;
    // in case the player was ready before we started listening
    const loaded = () => { tell('addEventListener', 'ready'); listen(); };
    node?.addEventListener('load', loaded);
    setCurrentVideo({ title, pause: () => tell('pause'), time: () => seconds });
    return () => {
      window.removeEventListener('message', hear);
      node?.removeEventListener('load', loaded);
      setCurrentVideo(null);
    };
  }, [url, title]);

  return createPortal(
    <div className="video-screen" role="region" aria-label={title}>
      <header>
        <button type="button" className="lesson-back" onClick={onClose}><span aria-hidden="true">→</span> رجوع</button>
        <strong dir="auto">{title}</strong>
        <FullscreenButton className="icon-btn" />
      </header>
      {/* no "fullscreen" permission: the player's own full screen would hide the chat button */}
      {url
        ? <iframe key={url} ref={frame} src={url} title={title} referrerPolicy="origin" allow="autoplay; picture-in-picture; accelerometer; gyroscope" />
        : <p role="status">جارٍ تحميل الفيديو…</p>}
    </div>,
    document.body,
  );
}
