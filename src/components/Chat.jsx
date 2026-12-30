import { useEffect, useRef, useState } from 'react';
import { auth } from '../firebase.js';
import { useAuth } from '../auth.jsx';
import Icon from './Icon.jsx';
import VideoScreen from './VideoScreen.jsx';
import { askServer } from '../bunstream.js';
import { clock, currentVideo, onVideoChange } from '../videoNow.js';
import { CHECK_MS, DAILY, LINGER_MS, MAX_IMAGE, MAX_TEXT, isBlocked, loadPicture, remember, sentToday, setBlocked, unreadCount } from '../chat.js';

const loadLive = () => import('../chat.live.js');
const TEACHER = 'الأستاذ محمد المُرسي';
const touch = () => window.matchMedia('(pointer: coarse)').matches;

const day = (at) => new Date(at).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
const time = (at) => new Date(at).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });

// A question about a video starts with "⏱ 3:25 — name [lessonId/videoId]". It is part of the
// text, so the database rules do not change. Older messages have no [..] part.
const QUESTION = /^⏱ (?:([\d:]+) — )?(.*?)(?: \[(\w+)\/(\w+)\])?\n/;

function Question({ text, me, onWatch }) {
  const [busy, setBusy] = useState(false);
  const found = text.match(QUESTION);
  if (!found) return <p dir="auto">{text}</p>;
  const [head, at, name, lessonId, videoId] = found;
  const rest = text.slice(head.length);
  const seconds = at ? at.split(':').reduce((sum, part) => sum * 60 + Number(part), 0) : 0;
  const label = at ? `${at} — ${name}` : name;
  // the student sees only the time: the video's name is already above the video
  if (me === 'student') return <p dir="auto">{at ? `⏱ ${at}\n` : ''}{rest}</p>;
  if (!lessonId) return <p dir="auto">{text}</p>;
  return (
    <>
      <button type="button" className="chat-time" disabled={busy} onClick={async () => { setBusy(true); await onWatch({ lessonId, videoId, name, seconds }); setBusy(false); }}>
        ▶ <bdi>{label}</bdi>
      </button>
      <p dir="auto">{rest}</p>
    </>
  );
}

function useVisible() {
  const [visible, setVisible] = useState(!document.hidden);
  useEffect(() => {
    const change = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', change);
    return () => document.removeEventListener('visibilitychange', change);
  }, []);
  return visible;
}

// true while wanted, and for a short while after, so quick closing and reopening costs no reads
function useLinger(wanted) {
  const [on, setOn] = useState(wanted);
  useEffect(() => {
    if (wanted) return setOn(true);
    const timer = setTimeout(() => setOn(false), LINGER_MS);
    return () => clearTimeout(timer);
  }, [wanted]);
  return on;
}

// Listens while `live`. data: undefined = loading.
function useLive(live, watch) {
  const [data, setData] = useState(undefined);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!live) return;
    let stop;
    let gone = false;
    const fail = (e) => { console.error(e); setFailed(true); };
    setFailed(false);
    loadLive().then((api) => { if (!gone) stop = watch(api, setData, fail); }).catch(fail);
    return () => { gone = true; stop?.(); };
  }, [live, tries]);
  return { data, failed, retry: () => setTries((n) => n + 1) };
}

// Whether this student is blocked: 1 read. undefined = not known yet.
function useBlocked(id) {
  const [state, setState] = useState({});
  const look = () => isBlocked(id).then((value) => setState({ id, value })).catch(console.error);
  useEffect(() => {
    if (id) look();
  }, [id]);
  return [state.id === id ? state.value : undefined, (value) => setState({ id, value }), look];
}

// Makes a phone photo small enough to save: at most 1000px, then lower quality until it fits.
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    for (let side = 1000; side >= 400; side -= 200) {
      const scale = Math.min(1, side / Math.max(img.width, img.height));
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', 0.7);
      if (data.length <= MAX_IMAGE) return data;
    }
    throw new Error('too large');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Picture({ uid, id, onOpen }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    loadPicture(uid, id).then((d) => current && setSrc(d)).catch(() => current && setFailed(true));
    return () => { current = false; };
  }, [uid, id]);
  if (!src) return <span className="chat-picture-wait">{failed ? 'تعذّر تحميل الصورة' : 'جارٍ تحميل الصورة…'}</span>;
  return (
    <button type="button" className="chat-picture" onClick={() => onOpen(src)} aria-label="تكبير الصورة">
      <img src={src} alt="صورة مرسلة" />
    </button>
  );
}

// Messages and the writing box, the same for both sides.
function Thread({ id, chat, me, extra, blocked, onFail, mark, onMark, onWatch }) {
  const draftKey = `chat-draft:${id}`;
  const [text, setText] = useState(() => { try { return sessionStorage.getItem(draftKey) || ''; } catch { return ''; } });
  const [error, setError] = useState('');
  const last = useRef(0);
  const [picture, setPicture] = useState('');
  const [zoomed, setZoomed] = useState('');
  const list = useRef(null);
  const messages = chat?.messages || [];
  const tail = messages[messages.length - 1];
  const left = me === 'student' ? Math.max(0, DAILY - sentToday(chat)) : Infinity;
  // the moment of the video the question is about; typed by hand if the player did not tell it
  const seconds = mark ? mark.seconds ?? (mark.min || mark.sec ? Number(mark.min || 0) * 60 + Number(mark.sec || 0) : null) : null;
  const head = mark ? `⏱ ${seconds === null ? '' : `${clock(seconds)} — `}${mark.title}${mark.source ? ` [${mark.source}]` : ''}\n` : '';
  const toBottom = () => { list.current.scrollTop = list.current.scrollHeight; };
  const seen = chat && !(me === 'student' ? chat.teacherUnread : chat.studentUnread);

  useEffect(() => {
    try { sessionStorage.setItem(draftKey, text); } catch { /* storage blocked */ }
  }, [text]);

  // newest message in view
  useEffect(() => {
    toBottom();
  }, [messages.length]);

  async function pick(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      setPicture(await shrink(file));
      setError('');
    } catch {
      setError('تعذّر فتح الصورة. اختر صورة JPG أو PNG.');
    }
  }

  async function submit(value = text) {
    const body = value.trim();
    const question = body || picture ? head + body : '';
    // the rules refuse a student's messages sent less than a second apart
    if ((!body && !picture) || chat === undefined || !left || Date.now() - last.current < 1500) return;
    const sending = picture;
    last.current = Date.now();
    setText('');
    setPicture('');
    setError('');
    onMark?.(null);
    try {
      const api = await loadLive();
      // not awaited before showing: the message appears at once, marked "sending"
      await api.send(id, messages, { from: me, text: question.slice(0, MAX_TEXT), at: Date.now() }, extra(api), sending);
    } catch (e) {
      console.error(e);
      setText((now) => now || body);
      setPicture((now) => now || sending);
      onMark?.(mark);
      setError('لم تُرسل الرسالة. تأكد من الإنترنت وحاول مرة أخرى.');
      onFail?.(); // the teacher may have blocked this student just now
    }
  }

  return (
    <>
      <ol className="chat-list" ref={list} aria-live="polite">
        {chat === undefined && <li className="chat-empty">جارٍ التحميل…</li>}
        {chat !== undefined && messages.length === 0 && !blocked && <li className="chat-empty">اكتب سؤالك، والمستر هيرد عليك هنا.</li>}
        {messages.map((m, i) => (
          <li key={`${m.at}-${m.from}`} className={`${m.from === me ? 'is-mine' : ''} ${m.from === 'teacher' ? 'from-teacher' : ''}`}>
            {(i === 0 || day(m.at) !== day(messages[i - 1].at)) && <span className="chat-day">{day(m.at)}</span>}
            <div className="chat-bubble">
              {m.from === 'teacher' && <b className="chat-teacher">★ {TEACHER}</b>}
              {m.img && <Picture uid={id} id={m.img} onOpen={setZoomed} />}
              {m.text && <Question text={m.text} me={me} onWatch={(video) => onWatch(video).catch((e) => setError(e.shown || 'تعذّر فتح الفيديو. حاول مرة أخرى.'))} />}
            </div>
            <small>{time(m.at)}</small>
          </li>
        ))}
        {tail?.from === me && (chat.pending
          ? <li className="chat-state">جارٍ الإرسال…</li>
          : seen && <li className="chat-state">{me === 'student' ? 'المستر شاف رسالتك' : 'الطالب شاف ردك'}</li>)}
      </ol>
      {error && !blocked && <p className="chat-error" role="alert">{error}</p>}
      {me === 'student' && !blocked && chat !== undefined && (
        <p className="chat-left">{left ? `باقي لك ${left.toLocaleString('ar-EG')} من ${DAILY.toLocaleString('ar-EG')} رسائل النهارده` : 'خلصت رسائل النهارده. تقدر تبعت تاني بكرة.'}</p>
      )}
      {picture && !blocked && (
        <div className="chat-preview">
          <img src={picture} alt="الصورة التي ستُرسل" />
          <button type="button" className="text-btn" onClick={() => setPicture('')}>إزالة الصورة</button>
        </div>
      )}
      {zoomed && (
        <button type="button" className="chat-zoom" onClick={() => setZoomed('')} aria-label="إغلاق الصورة">
          <img src={zoomed} alt="" />
        </button>
      )}
      {mark && !blocked && (
        <div className="chat-mark">
          {mark.seconds !== null ? <b>⏱ سؤالك عند الدقيقة {Math.floor(mark.seconds / 60)} والثانية {mark.seconds % 60}</b> : (
            <span>
              <b>⏱ اكتب وقت سؤالك:</b>
              <label>دقيقة <input type="number" inputMode="numeric" min="0" max="599" value={mark.min || ''} onChange={(e) => onMark({ ...mark, min: e.target.value.slice(0, 3) })} /></label>
              <label>ثانية <input type="number" inputMode="numeric" min="0" max="59" value={mark.sec || ''} onChange={(e) => onMark({ ...mark, sec: e.target.value && String(Math.min(59, e.target.value)) })} /></label>
            </span>
          )}
          <button type="button" className="text-btn" onClick={() => onMark(null)}>إزالة</button>
        </div>
      )}
      {blocked ? <p className="chat-blocked" role="status">المستر أوقف إرسال الرسائل من حسابك.</p> : <div className="chat-write">
        {me === 'student' && (
          <label className={left ? 'chat-attach' : 'chat-attach is-off'} aria-label="إرفاق صورة">
            📷
            <input type="file" accept="image/*" className="sr-only" onChange={pick} disabled={!left} />
          </label>
        )}
        <textarea
          rows="1"
          maxLength={MAX_TEXT - head.length - (mark?.seconds === null ? 12 : 0)}
          value={text}
          aria-label="رسالتك"
          placeholder="اكتب رسالتك"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // computers: Enter sends, Shift+Enter is a new line. Phones use the send button.
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || touch()) return;
            e.preventDefault();
            submit();
          }}
        />
        <button type="button" className="chat-send" onClick={() => submit()} disabled={(!text.trim() && !picture) || chat === undefined || !left} aria-label="إرسال">
          <Icon name="send" />
        </button>
      </div>}
    </>
  );
}

function Failed({ retry }) {
  return (
    <div className="chat-empty" role="alert">
      <p>تعذّر تحميل المحادثة. تأكد من الإنترنت.</p>
      <button type="button" className="text-btn" onClick={retry}>حاول مرة أخرى</button>
    </div>
  );
}

// The frame: a corner window on computers, the whole visible screen on phones.
// It is a <dialog> so viewport.js leaves its typing box alone, and pop-ups wait while it is open.
function Panel({ title, onClose, onBack, onDelete, onBlock, blocked, children }) {
  const box = useRef(null);

  // stay inside the part of the screen the phone keyboard leaves visible
  useEffect(() => {
    const view = window.visualViewport;
    box.current.focus({ preventScroll: true });
    if (!view) return;
    const fit = () => {
      if (window.matchMedia('(max-width: 600px), (max-height: 520px) and (pointer: coarse)').matches) window.scrollTo(0, 0);
      const messages = box.current.querySelector('.chat-list');
      if (messages && document.activeElement?.matches('textarea')) requestAnimationFrame(() => { messages.scrollTop = messages.scrollHeight; });
      box.current.style.setProperty('--chat-top', `${view.offsetTop}px`);
      box.current.style.setProperty('--chat-height', `${view.height}px`);
      box.current.classList.toggle('is-short', view.height < 520);
    };
    fit();
    view.addEventListener('resize', fit);
    view.addEventListener('scroll', fit);
    return () => {
      view.removeEventListener('resize', fit);
      view.removeEventListener('scroll', fit);
    };
  }, []);

  return (
    <dialog open ref={box} tabIndex={-1} className="chat-panel" aria-label={title} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <header>
        {onBack && <button type="button" className="icon-btn" onClick={onBack} aria-label="رجوع"><Icon name="back" /></button>}
        <h2 dir="auto">{title}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق"><Icon name="close" /></button>
      </header>
      {onDelete && (
        <div className="chat-tools">
          {onBlock && <button type="button" className={blocked ? 'is-blocking' : ''} onClick={onBlock}><Icon name="ban" />{blocked ? 'إلغاء الحظر' : 'حظر الطالب'}</button>}
          <button type="button" onClick={onDelete}><Icon name="trash" />حذف المحادثة</button>
        </div>
      )}
      {children}
    </dialog>
  );
}

function Launcher({ count, onClick }) {
  // phones, over a video: the button can be dragged out of the way. A still tap opens the chat.
  const drag = useRef(null);
  const moved = useRef(false);
  function grab(e) {
    moved.current = false;
    if (!document.querySelector('.video-screen') || !window.matchMedia('(max-width: 600px), (max-height: 520px) and (pointer: coarse)').matches) return;
    const at = e.currentTarget.getBoundingClientRect();
    drag.current = { x: e.clientX, y: e.clientY, left: at.left, top: at.top };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    if (!moved.current && Math.hypot(dx, dy) < 8) return; // a finger is never perfectly still
    moved.current = true;
    const inside = (value, size) => `${Math.min(size - 68, Math.max(8, value))}px`;
    // kept on <body>, so the button stays where it was put after the chat closes
    document.body.style.setProperty('--fab-x', inside(drag.current.left + dx, window.innerWidth));
    document.body.style.setProperty('--fab-y', inside(drag.current.top + dy, window.innerHeight));
    document.body.classList.add('fab-moved');
  }
  const drop = () => { drag.current = null; };

  return (
    <button type="button" className="chat-launch" onClick={(e) => { if (!moved.current || !e.detail) onClick(); }} onPointerDown={grab} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} aria-label={count ? `المحادثة، ${count} جديد` : 'المحادثة'}>
      <Icon name="chat" />
      {count > 0 && <span className="notif-badge">{count.toLocaleString('ar-EG')}</span>}
    </button>
  );
}

// The closed button's number: looked up on arrival, on returning to the site and every few minutes.
function useBadge(uid, isAdmin, live, visible) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (live || !visible) return; // a live chat already knows
    let current = true;
    const look = () => unreadCount(uid, isAdmin).then((n) => current && setCount(n)).catch(console.error);
    look();
    const timer = setInterval(look, CHECK_MS);
    return () => { current = false; clearInterval(timer); };
  }, [uid, isAdmin, live, visible]);
  return [count, setCount];
}

function StudentChat({ uid, profile }) {
  const [open, setOpen] = useState(false);
  const visible = useVisible();
  const live = useLinger(open && visible);
  const { data: chat, failed, retry } = useLive(live, (api, next, fail) => api.watchChat(uid, next, fail));
  const [count, setCount] = useBadge(uid, false, live, visible);
  const [blocked, , checkBlocked] = useBlocked(live ? uid : null);

  useEffect(() => {
    if (!live || chat === undefined) return;
    const unread = Boolean(chat?.studentUnread);
    const reading = open && visible;
    setCount(unread && !reading ? 1 : 0);
    remember(uid, unread && !reading ? 1 : 0);
    if (unread && reading) loadLive().then((api) => api.markRead(uid, 'studentUnread')).catch(console.error);
  }, [live, open, visible, chat]);

  const [mark, setMark] = useState(null); // { title, seconds } of the video being asked about
  // opening or leaving a video closes the chat
  useEffect(() => onVideoChange(() => {
    setOpen(false);
    setMark(null);
  }), []);

  // closing the chat plays the video again
  useEffect(() => {
    if (!open) currentVideo()?.resume();
  }, [open]);

  function show() {
    const video = currentVideo();
    if (video) {
      setMark({ title: video.title, source: video.source, seconds: null });
      // the player answers a moment later with the exact time
      video.pause((at) => setMark((now) => now && { ...now, seconds: at }));
    }
    setOpen(true);
  }

  if (!open) return <Launcher count={count} onClick={show} />;
  return (
    <Panel title={TEACHER} onClose={() => setOpen(false)}>
      {failed ? <Failed retry={retry} /> : <Thread id={uid} chat={chat} me="student" blocked={blocked} onFail={checkBlocked} extra={(api) => api.studentFields(profile, chat)} mark={mark} onMark={setMark} />}
    </Panel>
  );
}

function TeacherChat({ uid }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState(null); // the student whose conversation is open
  const visible = useVisible();
  const live = useLinger(open && visible);
  const { data: inbox, failed, retry } = useLive(live, (api, next, fail) => api.watchInbox(next, fail));
  const [count, setCount] = useBadge(uid, true, live, visible);
  const chat = inbox?.find((c) => c.id === picked);
  const [watching, setWatching] = useState(null); // the video opened from a student's question
  async function watch({ lessonId, videoId, name, seconds }) {
    const { url } = await askServer({ action: 'play', lessonId, videoId });
    // a new visit number on every press reloads the player, even for the video already open
    setWatching({ visit: Date.now(), source: `${lessonId}/${videoId}`, title: name, url: `${url}#t=${seconds}` });
  }
  // the action waiting for "yes" ('delete' or 'block'); asked inside the window, because some phones block the browser's pop-up box
  const [asked, setAsked] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [blocked, showBlocked] = useBlocked(open ? chat?.id : null);
  const ask = (action) => { setAsked(action); setError(false); };

  // every opening starts at the list of students
  const close = () => { setOpen(false); setPicked(null); ask(''); };
  const back = () => { setPicked(null); ask(''); };

  async function run(action) {
    setBusy(true);
    setError(false);
    try {
      await action();
    } catch (e) {
      console.error(e);
      setError(true);
    }
    setBusy(false);
  }
  const yes = () => run(async () => {
    if (asked === 'delete') {
      await (await loadLive()).removeChat(chat.id);
      back();
    } else {
      await setBlocked(chat.id, !blocked);
      showBlocked(!blocked);
      ask('');
    }
  });

  useEffect(() => {
    if (live) loadLive().then((api) => api.cleanOld()).catch(console.error);
  }, [live]);

  useEffect(() => {
    if (!live || !inbox) return;
    const waiting = inbox.filter((c) => c.teacherUnread).length;
    setCount(waiting);
    remember(uid, waiting);
  }, [live, inbox]);

  // opening a conversation counts as seeing it
  useEffect(() => {
    if (open && visible && chat?.teacherUnread) loadLive().then((api) => api.markRead(chat.id, 'teacherUnread')).catch(console.error);
  }, [open, visible, chat]);

  useEffect(() => onVideoChange(() => close()), []);
  useEffect(() => {
    if (!open) currentVideo()?.resume();
  }, [open]);

  const screen = watching && <VideoScreen key={watching.visit} {...watching} onClose={() => setWatching(null)} />;
  if (!open) return <>{screen}<Launcher count={count} onClick={() => { currentVideo()?.pause(); setOpen(true); }} /></>;
  return (
    <>{screen}
    <Panel title={chat ? chat.name : 'رسائل الطلاب'} onClose={close} onBack={chat && back} blocked={blocked}
      onDelete={chat && (() => ask('delete'))} onBlock={chat && blocked !== undefined ? () => ask('block') : undefined}>
      {chat && asked && (
        <div className="chat-confirm" role="alert">
          <b>{asked === 'delete' ? 'حذف المحادثة وصورها نهائيًا؟' : blocked ? 'إلغاء حظر الطالب؟' : 'حظر الطالب من إرسال الرسائل؟'}</b>
          {error && <span>لم يتم التنفيذ. تأكد من الإنترنت وحاول مرة أخرى.</span>}
          <button type="button" className="is-yes" onClick={yes} disabled={busy}>{busy ? 'جارٍ التنفيذ…' : 'نعم، متأكد'}</button>
          <button type="button" onClick={() => ask('')} disabled={busy}>رجوع</button>
        </div>
      )}
      {chat && blocked && <p className="chat-blocked">هذا الطالب محظور من إرسال الرسائل.</p>}
      {failed ? <Failed retry={retry} /> : chat ? (
        <Thread key={chat.id} id={chat.id} chat={chat} me="teacher" extra={(api) => api.teacherFields()} onWatch={watch} />
      ) : (
        <ul className="chat-inbox">
          {!inbox && <li className="chat-empty">جارٍ التحميل…</li>}
          {inbox?.length === 0 && <li className="chat-empty">لا توجد رسائل من الطلاب بعد.</li>}
          {inbox?.map((c) => (
            <li key={c.id}>
              <button type="button" className={c.teacherUnread ? 'is-new' : ''} onClick={() => setPicked(c.id)}>
                <b dir="auto">{c.name}</b>
                <small>{c.level}</small>
                <span dir="auto">{c.messages.at(-1)?.text.replace(/ \[\w+\/\w+\]/, '') || '📷 صورة'}</span>
                {c.teacherUnread && <em>جديد</em>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
    </>
  );
}

export default function Chat() {
  const { isAdmin, profile } = useAuth();
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  if (isAdmin) return <TeacherChat key={uid} uid={uid} />;
  return profile ? <StudentChat key={uid} uid={uid} profile={profile} /> : null;
}
