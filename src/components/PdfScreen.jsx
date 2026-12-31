import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { auth } from '../firebase.js';
import { useAuth } from '../auth.jsx';
import FullscreenButton from './FullscreenButton.jsx';

pdfjs.GlobalWorkerOptions.workerSrc = worker;

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const STEP = 0.25;
const MAX_PIXELS = 8e6; // phones run out of memory with bigger canvases

// One page, drawn only while it is near the screen. The student's number is part of the picture.
function Page({ file, n, width, ratio, mark, stage }) {
  const box = useRef(null);
  const canvas = useRef(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root: stage.current, rootMargin: '100% 0px' });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [stage]);

  useEffect(() => {
    const el = canvas.current;
    if (!near) { el.width = el.height = 0; return; } // free the memory of far pages
    if (!width) return;
    let job;
    let closed = false;
    const timer = setTimeout(async () => {
      try {
        const page = await file.getPage(n);
        if (closed) return;
        const base = page.getViewport({ scale: 1 });
        const sharp = (width * Math.min(window.devicePixelRatio || 1, 2.5)) / base.width;
        const scale = Math.min(sharp, Math.sqrt(MAX_PIXELS / (base.width * base.height)));
        const view = page.getViewport({ scale });
        // drawn off screen first, so a page is never visible without the number
        const draft = document.createElement('canvas');
        draft.width = view.width;
        draft.height = view.height;
        const ctx = draft.getContext('2d');
        job = page.render({ canvasContext: ctx, viewport: view });
        await job.promise;
        if (closed) return;
        if (mark) {
          const w = draft.width;
          const h = draft.height;
          ctx.globalAlpha = 0.16;
          ctx.fillStyle = '#000';
          ctx.font = `bold ${w * 0.043}px sans-serif`;
          ctx.translate(w / 2, h / 2);
          ctx.rotate(-Math.PI / 6);
          for (let y = -h; y < h; y += w * 0.2) {
            for (let x = -w - h; x < w + h; x += w * 0.4) ctx.fillText(mark, x, y);
          }
        }
        el.width = draft.width;
        el.height = draft.height;
        el.getContext('2d').drawImage(draft, 0, 0);
        draft.width = draft.height = 0;
      } catch (e) {
        if (e.name !== 'RenderingCancelledException') console.error(e);
      }
    }, 120); // waits for quick taps on + and − to finish
    return () => { closed = true; clearTimeout(timer); job?.cancel(); };
  }, [file, n, width, mark, near]);

  return (
    <div ref={box} className="pdf-page" data-page={n} style={{ width, aspectRatio: ratio }}>
      <canvas ref={canvas} />
    </div>
  );
}

export default function PdfScreen({ lessonId, pdf, onClose }) {
  const { profile, isAdmin } = useAuth();
  const screen = useRef(null);
  const stage = useRef(null);
  const spot = useRef(null); // middle of the view, kept while zooming
  const [file, setFile] = useState(null);
  const [ratios, setRatios] = useState([]);
  const [loaded, setLoaded] = useState({ got: 0, total: 0 });
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [all, setAll] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [room, setRoom] = useState(0);
  const [typed, setTyped] = useState('');
  const [pinched, setPinched] = useState(false);
  const count = file?.numPages || 0;
  const width = Math.round(Math.min(room, 900) * zoom);
  const mark = isAdmin ? '' : profile?.phone || '';

  useEffect(() => {
    const stop = new AbortController();
    let task;
    (async () => {
      const res = await fetch('/api/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` },
        body: JSON.stringify({ action: 'open', lessonId, pdfId: pdf.id }),
        signal: stop.signal,
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message);
      const total = Number(res.headers.get('Content-Length')) || 0;
      const reader = res.body.getReader();
      const parts = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        got += value.length;
        setLoaded({ got, total });
      }
      task = pdfjs.getDocument({ data: await new Blob(parts).arrayBuffer() });
      const doc = await task.promise;
      const shapes = await Promise.all(Array.from({ length: doc.numPages }, async (_, i) => {
        const view = (await doc.getPage(i + 1)).getViewport({ scale: 1 });
        return view.width / view.height;
      }));
      if (stop.signal.aborted) return;
      setRatios(shapes);
      setFile(doc);
    })().catch((e) => { if (!stop.signal.aborted) { console.error(e); setError(e.message || 'تعذّر فتح الملف.'); } });
    return () => { stop.abort(); task?.destroy(); };
  }, [lessonId, pdf.id]);

  useLayoutEffect(() => {
    const watch = new ResizeObserver(([e]) => setRoom(Math.floor(e.contentRect.width)));
    watch.observe(stage.current);
    return () => watch.disconnect();
  }, []);

  // No saving, copying, printing or pinching while the file is open
  useEffect(() => {
    const root = document.documentElement;
    const el = screen.current;
    let timer;
    const block = (e) => e.preventDefault();
    const pinch = (e) => {
      if (e.touches && e.touches.length < 2) return;
      e.preventDefault();
      setPinched(true);
      clearTimeout(timer);
      timer = setTimeout(() => setPinched(false), 3000);
    };
    const keys = (e) => {
      // e.code too: with an Arabic keyboard e.key is an Arabic letter
      if ((e.ctrlKey || e.metaKey) && ['KeyP', 'KeyS', 'KeyC', 'KeyA'].includes(e.code) && e.target.tagName !== 'INPUT') e.preventDefault();
    };
    const blocked = ['contextmenu', 'selectstart', 'dragstart', 'copy', 'cut'];
    blocked.forEach((type) => document.addEventListener(type, block));
    document.addEventListener('keydown', keys);
    el.addEventListener('touchstart', pinch, { passive: false });
    el.addEventListener('touchmove', pinch, { passive: false });
    el.addEventListener('gesturestart', pinch); // iPhone
    root.classList.add('is-reading');
    return () => {
      blocked.forEach((type) => document.removeEventListener(type, block));
      document.removeEventListener('keydown', keys);
      root.classList.remove('is-reading');
      clearTimeout(timer);
    };
  }, []);

  const goTo = (n) => {
    const next = Math.min(Math.max(n, 1), count);
    setPage(next);
    const box = stage.current;
    if (!all) { box.scrollTop = 0; return; }
    const target = box.querySelector(`[data-page="${next}"]`);
    box.scrollTop += target.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
  };

  useEffect(() => {
    if (!file) return;
    const arrows = (e) => {
      if (e.target.tagName === 'INPUT') return;
      // right to left: the left arrow goes forward
      if (e.key === 'ArrowLeft' && zoom === 1) goTo(page + 1);
      if (e.key === 'ArrowRight' && zoom === 1) goTo(page - 1);
    };
    document.addEventListener('keydown', arrows);
    return () => document.removeEventListener('keydown', arrows);
  });

  // switching to all pages opens at the page being read
  useLayoutEffect(() => { if (file) goTo(page); }, [all]);

  const zoomBy = (d) => {
    const box = stage.current;
    spot.current = {
      x: (box.scrollLeft + box.clientWidth / 2) / box.scrollWidth,
      y: (box.scrollTop + box.clientHeight / 2) / box.scrollHeight,
    };
    setZoom((z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z + d)));
  };
  useLayoutEffect(() => {
    const box = stage.current;
    if (!spot.current) return;
    box.scrollLeft = spot.current.x * box.scrollWidth - box.clientWidth / 2;
    box.scrollTop = spot.current.y * box.scrollHeight - box.clientHeight / 2;
    spot.current = null;
  }, [zoom]);

  // in "all pages", the counter follows the scroll
  const follow = () => {
    if (!all) return;
    const box = stage.current;
    const line = box.getBoundingClientRect().top + box.clientHeight * 0.35;
    let current = 1;
    for (const el of box.querySelectorAll('.pdf-page')) {
      if (el.getBoundingClientRect().top > line) break;
      current = Number(el.dataset.page);
    }
    if (box.scrollTop + box.clientHeight >= box.scrollHeight - 4) current = count;
    setPage(current);
  };

  const jump = (e) => {
    e.preventDefault();
    // accepts ١٢٣ as well as 123
    const n = Number(typed.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
    if (Number.isInteger(n) && n > 0) goTo(n);
    setTyped('');
    e.target.querySelector('input').blur();
  };

  const percent = loaded.total ? Math.min(100, Math.round((loaded.got / loaded.total) * 100)) : null;

  return createPortal(
    <div ref={screen} className="pdf-screen" role="region" aria-label={pdf.title}>
      <header>
        <button type="button" className="lesson-back" onClick={onClose}><span aria-hidden="true">→</span> رجوع</button>
        <h2 dir="auto">{pdf.title}</h2>
        <FullscreenButton className="icon-btn" />
      </header>

      {file && (
        <div className="pdf-tools">
          <div className="pdf-group" role="group" aria-label="التكبير">
            <button type="button" onClick={() => zoomBy(-STEP)} disabled={zoom === MIN_ZOOM} aria-label="تصغير">−</button>
            <bdi aria-live="polite">{Math.round(zoom * 100)}%</bdi>
            <button type="button" onClick={() => zoomBy(STEP)} disabled={zoom === MAX_ZOOM} aria-label="تكبير">+</button>
          </div>
          <div className="pdf-group" role="group" aria-label="طريقة العرض">
            <button type="button" aria-pressed={!all} onClick={() => setAll(false)}>صفحة واحدة</button>
            <button type="button" aria-pressed={all} onClick={() => setAll(true)}>كل الصفحات</button>
          </div>
          <form className="pdf-group" onSubmit={jump}>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} inputMode="numeric" enterKeyHint="go" placeholder="صفحة" aria-label="رقم الصفحة" />
            <button type="submit">اذهب</button>
          </form>
        </div>
      )}

      <div ref={stage} className="pdf-stage" onScroll={follow}>
        {error ? <p className="pdf-wait" role="alert">⚠️ {error}</p> : !file && (
          <div className="pdf-wait" role="status">
            <p>جارٍ تحميل الملف… {percent !== null ? <bdi>{percent}%</bdi> : loaded.got > 0 && <bdi>{(loaded.got / 1048576).toFixed(1)} MB</bdi>}</p>
            <progress max="100" value={percent ?? undefined} />
          </div>
        )}
        {file && (all
          ? ratios.map((ratio, i) => <Page key={i} file={file} n={i + 1} width={width} ratio={ratio} mark={mark} stage={stage} />)
          : <Page key={page} file={file} n={page} width={width} ratio={ratios[page - 1]} mark={mark} stage={stage} />)}
      </div>

      {file && (
        <nav className="pdf-pager" aria-label="التنقل بين الصفحات">
          {!all && <button type="button" onClick={() => goTo(page - 1)} disabled={page === 1} aria-label="الصفحة السابقة">→</button>}
          <span>صفحة <bdi>{page}</bdi> من <bdi>{count}</bdi></span>
          {!all && <button type="button" onClick={() => goTo(page + 1)} disabled={page === count} aria-label="الصفحة التالية">←</button>}
        </nav>
      )}

      {pinched && <p className="pdf-pinch" role="alert">التكبير بالأصابع غير مفعّل. استخدم زرَّي <b>+</b> و<b>−</b>.</p>}
    </div>,
    document.body,
  );
}
