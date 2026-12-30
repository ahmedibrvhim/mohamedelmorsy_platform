import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { clock, currentVideo, setCurrentVideo } from '../videoNow.js';
import FullscreenButton from './FullscreenButton.jsx';

// The open video, filling the whole window. The chat button stays on top of it.
// source = "lessonId/videoId", so a question can point back to this video
export default function VideoScreen({ source, title, url, onClose }) {
  const frame = useRef(null);

  const [pausedAt, setPausedAt] = useState(null); // shown on the video while the chat holds it
  const [loaded, setLoaded] = useState(''); // the address the player has finished loading
  const hold = useRef(null); // what the open chat asked for, null when the chat is closed

  // BunStream's player control: each message is answered with "bunstream:status"
  const tell = (type) => {
    if (url) frame.current?.contentWindow?.postMessage({ type: `bunstream:${type}` }, new URL(url).origin);
  };

  useEffect(() => {
    if (!url) return;
    const origin = new URL(url).origin;
    const hear = (e) => {
      if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
      const data = e.data;
      const held = hold.current;
      if (!held || data?.type !== 'bunstream:status' || !Number.isFinite(data.time)) return;
      const first = held.wasPlaying === null;
      if (first) held.wasPlaying = !data.paused;
      if (data.paused) held.done = true;
      else if (!held.done) tell('pause');
      // while it plays again (the student pressed play), the question keeps its old time
      if (first || data.paused) held.onTime?.(Math.floor(data.time));
      setPausedAt(data.paused ? data.time : null);
    };
    window.addEventListener('message', hear);
    // asked again every second: the lesson may still be loading, or the student may press play
    const again = setInterval(() => hold.current && tell('get-status'), 1000);
    return () => {
      clearInterval(again);
      window.removeEventListener('message', hear);
    };
  }, [url]);

  // what the chat button can do with this video
  useEffect(() => {
    const before = currentVideo(); // the teacher may open a question's video over another one
    setCurrentVideo({
      title,
      source,
      // pauses in place; onTime gets the second the video stopped at
      pause: (onTime) => {
        hold.current = { onTime, wasPlaying: null, done: false };
        tell('get-status'); // first, to know whether it was playing
      },
      // plays again only if opening the chat is what stopped it
      resume: () => {
        if (hold.current?.wasPlaying) tell('play');
        hold.current = null;
        setPausedAt(null);
      },
    });
    return () => setCurrentVideo(before);
  }, [url, title]);

  return createPortal(
    <div className="video-screen" role="region" aria-label={title}>
      <header>
        <button type="button" className="lesson-back" onClick={onClose}><span aria-hidden="true">→</span> رجوع</button>
        <h1 dir="auto">{title}</h1>
        <FullscreenButton className="icon-btn" />
      </header>
      <div className="video-stage">
        {/* no "fullscreen" permission: the player's own full screen would hide the chat button.
            The sandbox allows no new windows and no leaving the site, so the player cannot open BunStream. */}
        {url && <iframe key={url} ref={frame} src={url} title={title} onLoad={() => setLoaded(url)} sandbox="allow-scripts allow-same-origin allow-presentation" referrerPolicy="origin" allow="autoplay; picture-in-picture; accelerometer; gyroscope" />}
        {(!url || loaded !== url) && (
          <div className="video-loading" role="status">
            <span className="video-spinner" aria-hidden="true" />
            <p>جارٍ تحميل الفيديو</p>
            <span className="video-dots" aria-hidden="true"><i /><i /><i /></span>
          </div>
        )}
        {pausedAt !== null && <p className="video-paused" role="status">⏸ الفيديو متوقف عند <bdi>{clock(pausedAt)}</bdi></p>}
      </div>
    </div>,
    document.body,
  );
}
