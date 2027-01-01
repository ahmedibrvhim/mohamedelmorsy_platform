// Links the video on the screen with the chat button floating over it.
let video = null; // { title, source, pause(onTime, onPlay), resume() } while a video is open
const listeners = new Set();

export const currentVideo = () => video;
export function setCurrentVideo(next) {
  video = next;
  listeners.forEach((tell) => tell(next));
}
export function onVideoChange(tell) {
  listeners.add(tell);
  return () => listeners.delete(tell);
}

// 205 -> "3:25", 3725 -> "1:02:05"
export function clock(seconds) {
  const s = Math.floor(seconds);
  const two = (n) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}
