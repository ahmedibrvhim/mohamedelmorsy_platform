import { useRef, useState } from 'react';

const REMOVE_PX = 70; // drag sideways this far to remove

// A box that can be swiped away with a finger (or dragged with the mouse).
export default function Swipe({ as: Tag = 'div', onRemove, onHold, children, ...props }) {
  const start = useRef(null);
  const [dx, setDx] = useState(0);

  const end = (remove) => {
    if (!start.current) return;
    start.current = null;
    onHold?.(false);
    setDx(0);
    if (remove) onRemove();
  };

  return (
    <Tag
      {...props}
      data-swipe=""
      // "translate", because the pop-up's entrance animation already uses "transform"
      style={dx ? { translate: `${dx}px`, opacity: Math.max(0.2, 1 - Math.abs(dx) / 250) } : undefined}
      onPointerDown={(e) => {
        start.current = e.clientX;
        onHold?.(true);
      }}
      onPointerMove={(e) => {
        if (start.current === null) return;
        const moved = e.clientX - start.current;
        // a small wobble is still a press, so links inside keep working
        if (Math.abs(moved) < 8 && !dx) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDx(moved);
      }}
      onPointerUp={(e) => end(Math.abs(e.clientX - start.current) >= REMOVE_PX)}
      onPointerCancel={() => end(false)}
      onPointerLeave={() => !dx && end(false)}
    >
      {children}
    </Tag>
  );
}
