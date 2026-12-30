import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { setCurrentVideo } from '../videoNow.js';
import FullscreenButton from './FullscreenButton.jsx';

// The open video, filling the whole window. The chat button stays on top of it.
export default function VideoScreen({ id, title, url, onClose }) {
  const frame = useRef(null);

  const [stopped, setStopped] = useState(false); // the player is taken off the screen
  const [start, setStart] = useState(0); // second to load the player at
  const seconds = useRef(null); // unknown until the player reports it
  const typed = useRef(0); // the second of the student's last note
  const removed = useRef(false);

  // "player.js" messages: pause the video and follow its time, if the player answers them
  const tell = (method, value) => {
    if (url) frame.current?.contentWindow?.postMessage(JSON.stringify({ context: 'player.js', version: '0.0.11', method, value, listener: 'lesson' }), new URL(url).origin);
  };

  useEffect(() => {
    seconds.current = null;
    const node = frame.current;
    if (!node) return;
    const origin = new URL(url).origin;
    const listen = () => tell('addEventListener', 'timeupdate');
    const hear = (e) => {
      if (e.origin !== origin || e.source !== node.contentWindow) return;
      let data = e.data;
      if (typeof data === 'string') {
        try { data = JSON.parse(data); } catch { return; }
      }
      if (data?.context !== 'player.js') return;
      if (data.event === 'ready') listen();
      if (data.event === 'timeupdate' && Number.isFinite(data.value?.seconds)) seconds.current = data.value.seconds;
    };
    window.addEventListener('message', hear);
    // the player inside may start later than its page: keep asking until it reports the time
    const loaded = () => { tell('addEventListener', 'ready'); listen(); };
    node.addEventListener('load', loaded);
    const again = setInterval(() => (seconds.current === null ? loaded() : clearInterval(again)), 1000);
    return () => {
      clearInterval(again);
      window.removeEventListener('message', hear);
      node.removeEventListener('load', loaded);
    };
  }, [url, stopped]);

  // what the chat button can do with this video
  useEffect(() => {
    setCurrentVideo({
      id,
      title,
      // a player that never answered cannot be paused, so it is removed: that always stops it
      pause: () => {
        if (seconds.current !== null) return tell('pause');
        removed.current = true;
        setStopped(true);
      },
      setStart: (at) => { typed.current = at; },
      // go to a saved note: a removed player reopens there when the chat closes
      seek: (at) => {
        typed.current = at;
        if (!removed.current) tell('setCurrentTime', at);
      },
      // brings a removed player back, at the typed time (BunStream reads "#t=")
      resume: () => {
        if (!removed.current) return; // only paused: it kept its place
        removed.current = false;
        setStart(typed.current);
        setStopped(false);
      },
    });
    return () => setCurrentVideo(null);
  }, [url, id, title]);

  return createPortal(
    <div className="video-screen" role="region" aria-label={title}>
      <header>
        <button type="button" className="lesson-back" onClick={onClose}><span aria-hidden="true">→</span> رجوع</button>
        <FullscreenButton className="icon-btn" />
      </header>
      {/* no "fullscreen" permission: the player's own full screen would hide the chat button */}
      {url && !stopped
        ? <iframe key={url} ref={frame} src={start > 0 ? `${url}#t=${start}` : url} title={title} referrerPolicy="origin" allow="autoplay; picture-in-picture; accelerometer; gyroscope" />
        : <p role="status">{stopped ? '⏸ الفيديو متوقف' : 'جارٍ تحميل الفيديو…'}</p>}
    </div>,
    document.body,
  );
}
