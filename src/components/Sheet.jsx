import { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';

// A window over the page, so adding, editing and deleting never move what is under it.
export default function Sheet({ title, onClose, locked, children }) {
  const box = useRef(null);
  useEffect(() => {
    if (!box.current.open) box.current.showModal();
  }, []);
  // while saving (locked) it cannot be closed
  return (
    <dialog ref={box} className="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); if (!locked) onClose(); }}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="sheet-close" onClick={onClose} disabled={locked} aria-label="إغلاق"><Icon name="close" /></button>
      </header>
      {children}
    </dialog>
  );
}
