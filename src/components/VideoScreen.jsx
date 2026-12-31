import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { clock, currentVideo, setCurrentVideo } from '../videoNow.js';
import FullscreenButton from './FullscreenButton.jsx';

const PLAY_TRIES = 6; // how many times a video that opened paused is told to play
const SHOW_AFTER = 8000; // the loading screen never covers the player longer than this
const STUCK_AFTER = 12000; // no word from the player by now: offer to load it again
const HINT_AFTER = 4000; // not playing by now: show "tap to play" (at once where a tap is always needed)

// iPhone and iPad (in every browser) start a video with sound only from a tap on it,
// so a play command from the site is not sent there
const needsTap = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// The open video, filling the whole window. The chat button stays on top of it.
// source = "lessonId/videoId", so a question can point back to this video
export default function VideoScreen({ source, title, url, onClose }) {
  const frame = useRef(null);

  const [pausedAt, setPausedAt] = useState(null); // shown on the video while the chat holds it
  const [loaded, setLoaded] = useState(''); // the address whose player is ready to be seen
  const [stuck, setStuck] = useState(false); // the player never answered
  const [waiting, setWaiting] = useState(false); // the video will not start without a tap
  const [attempt, setAttempt] = useState(0); // goes up to load the player again
  const [refused, setRefused] = useState(''); // why the player will not play this video
  const asked = useRef(0); // number of the last message sent to the player
  const hold = useRef(null); // what the open chat asked for, null when the chat is closed

  // BunStream's player control, the same messages its helper script (BunStream.player) uses
  const post = (message) => {
    if (url) frame.current?.contentWindow?.postMessage(message, new URL(url).origin);
  };
  // each command is answered with "bunstream:status"
  const tell = (type) => post({ type: `bunstream:${type}`, request: `mm${++asked.current}` });

  useEffect(() => {
    setLoaded('');
    setStuck(false);
    setWaiting(needsTap);
    setRefused('');
    if (!url) return;
    const origin = new URL(url).origin;
    let answered = false;
    let started = false; // once it has played, a pause is the viewer's own
    let tries = 0;
    let playing = 0; // answers in a row that said it is playing
    const hear = (e) => {
      if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
      const data = e.data;
      if (!['bunstream:hello', 'bunstream:state', 'bunstream:fullscreen', 'bunstream:status'].includes(data?.type)) return;
      // the player is alive, even if its page has not finished loading
      answered = true;
      setStuck(false);
      setLoaded(url);
      // the player greets the page and waits to be told it was heard
      if (data.type === 'bunstream:hello') return post({ type: 'bunstream:ready' });
      // its full screen button: the video already fills the window, with the chat button on it
      if (data.type === 'bunstream:fullscreen') return post({ type: 'bunstream:fullscreen-ok', on: !!data.on });
      if (data.type === 'bunstream:state') {
        if (data.state === 'refused') setRefused(String(data.code || 'refused'));
        if (data.state === 'ready') {
          setRefused(''); // after maintenance the player tries again by itself
          tell('get-status');
        }
        return;
      }
      // one "playing" answer can be a start the phone then refuses, so two are needed
      playing = data.paused ? 0 : playing + 1;
      if (playing >= 2) started = true;
      const held = hold.current;
      // the browser wants a tap on the video first: no more play commands, show the hint
      if (data.error === 'needs_tap') tries = PLAY_TRIES;
      if (!held) {
        if (data.paused && !needsTap && !started && tries < PLAY_TRIES) {
          tries += 1;
          tell('play');
        }
        if (!data.paused || started) setWaiting(false);
        else if (needsTap || tries >= PLAY_TRIES) setWaiting(true);
        return;
      }
      if (!Number.isFinite(data.time)) return;
      const first = held.wasPlaying === null;
      if (first) held.wasPlaying = !data.paused;
      if (data.paused) held.done = true;
      else if (!held.done) tell('pause');
      // while it plays again (the student pressed play), the question keeps its old time
      if (first || data.paused) held.onTime?.(Math.floor(data.time));
      setPausedAt(data.paused ? data.time : null);
    };
    window.addEventListener('message', hear);
    // while the video is starting
    const start = setInterval(() => !hold.current && !started && tell('get-status'), 700);
    // asked again every second: the lesson may still be loading, or the student may press play
    const again = setInterval(() => hold.current && tell('get-status'), 1000);
    const show = setTimeout(() => setLoaded(url), SHOW_AFTER);
    const giveUp = setTimeout(() => !answered && setStuck(true), STUCK_AFTER);
    const hint = setTimeout(() => !playing && !started && setWaiting(true), HINT_AFTER);
    return () => {
      clearTimeout(hint);
      clearInterval(start);
      clearInterval(again);
      clearTimeout(show);
      clearTimeout(giveUp);
      window.removeEventListener('message', hear);
    };
  }, [url, attempt]);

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
    <div className="video-screen" role="region" aria-label="الفيديو">
      <header>
        <button type="button" className="lesson-back" onClick={onClose}><span aria-hidden="true">→</span> رجوع</button>
        <FullscreenButton className="icon-btn" />
      </header>
      <div className="video-stage">
        {/* no "fullscreen" permission: the player's own full screen would hide the chat button.
            The sandbox allows no new windows and no leaving the site, so the player cannot open BunStream. */}
        {url && <iframe key={`${url} ${attempt}`} ref={frame} src={url} title="الفيديو" onLoad={() => setLoaded(url)} sandbox="allow-scripts allow-same-origin allow-presentation" referrerPolicy="origin" allow="autoplay; picture-in-picture; accelerometer; gyroscope" />}
        {(!url || loaded !== url) && (
          <div className="video-loading" role="status">
            <span className="video-spinner" aria-hidden="true" />
            <p>جارٍ تحميل الفيديو</p>
            <span className="video-dots" aria-hidden="true"><i /><i /><i /></span>
          </div>
        )}
        {refused && <p className="video-paused" role="alert">⚠️ تعذّر تشغيل الفيديو: <bdi>{refused}</bdi></p>}
        {stuck && <button type="button" className="video-retry" onClick={() => setAttempt((n) => n + 1)}>↻ إعادة تحميل الفيديو</button>}
        {waiting && loaded === url && !stuck && !refused && pausedAt === null && (
          <p className="video-tap" role="status"><span aria-hidden="true" />اضغط للتشغيل</p>
        )}
        {pausedAt !== null && <p className="video-paused" role="status">⏸ الفيديو متوقف عند <bdi>{clock(pausedAt)}</bdi></p>}
      </div>
    </div>,
    document.body,
  );
}
