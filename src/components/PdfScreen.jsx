import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { auth } from '../firebase.js';
import { useAuth } from '../auth.jsx';

pdfjs.GlobalWorkerOptions.workerSrc = worker;

// One page at a time, drawn as a picture with the student's number on it
export default function PdfScreen({ lessonId, pdf, onClose }) {
  const { profile, isAdmin } = useAuth();
  const canvas = useRef(null);
  const [file, setFile] = useState(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');

  useEffect(() => {
    let task;
    let closed = false;
    (async () => {
      const res = await fetch('/api/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` },
        body: JSON.stringify({ action: 'open', lessonId, pdfId: pdf.id }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message);
      task = pdfjs.getDocument({ data: await res.arrayBuffer() });
      const loaded = await task.promise;
      if (!closed) setFile(loaded);
    })().catch((e) => { console.error(e); if (!closed) setError(e.message || 'تعذّر فتح الملف.'); });
    return () => { closed = true; task?.destroy(); };
  }, [lessonId, pdf.id]);

  useEffect(() => {
    if (!file) return;
    let job;
    let closed = false;
    file.getPage(page).then((p) => {
      if (closed) return;
      const view = p.getViewport({ scale: 1400 / p.getViewport({ scale: 1 }).width });
      const el = canvas.current;
      el.width = view.width;
      el.height = view.height;
      const ctx = el.getContext('2d');
      job = p.render({ canvasContext: ctx, viewport: view });
      return job.promise.then(() => {
        const mark = isAdmin ? '' : profile?.phone;
        if (!mark) return;
        ctx.save();
        ctx.globalAlpha = 0.16;
        ctx.font = 'bold 60px sans-serif';
        ctx.translate(el.width / 2, el.height / 2);
        ctx.rotate(-Math.PI / 6);
        for (let y = -el.height; y < el.height; y += 280) {
          for (let x = -el.width; x < el.width; x += 560) ctx.fillText(mark, x, y);
        }
        ctx.restore();
      });
    }).catch((e) => { if (e.name !== 'RenderingCancelledException') console.error(e); });
    return () => { closed = true; job?.cancel(); };
  }, [file, page]);

  return createPortal(
    <div className="pdf-screen" role="region" aria-label={pdf.title} onContextMenu={(e) => e.preventDefault()}>
      <header>
        <button type="button" className="lesson-back" onClick={onClose}><span aria-hidden="true">→</span> رجوع</button>
        {file && (
          <div className="pdf-pager">
            <button type="button" className="login-btn is-quiet" disabled={page === 1} onClick={() => setPage(page - 1)}>السابقة</button>
            <bdi>{page} / {file.numPages}</bdi>
            <button type="button" className="login-btn is-quiet" disabled={page === file.numPages} onClick={() => setPage(page + 1)}>التالية</button>
          </div>
        )}
      </header>
      <div className="pdf-stage">
        {error ? <p role="alert">⚠️ {error}</p> : !file && <p role="status">جارٍ تحميل الملف…</p>}
        <canvas ref={canvas} hidden={!file} />
      </div>
    </div>,
    document.body,
  );
}
