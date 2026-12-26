// A phone keyboard covers the page without resizing it. While typing, keep the site inside
// the part still visible and bring the field to the middle (the profile window does the same).
const view = window.visualViewport;

const isTyping = (el) =>
  Boolean(el?.matches?.('input:not([type=radio], [type=checkbox], [type=file]), textarea') && !el.closest('dialog'));

let fitted = false;

function fit(center) {
  const root = document.getElementById('root');
  const field = document.activeElement;
  const keyboard = isTyping(field) && document.documentElement.clientHeight - view.height > 120;

  if (!keyboard) {
    if (!fitted) return;
    fitted = false;
    Object.assign(root.style, { height: '', position: '', top: '' });
    window.scrollTo(0, 0);
    return;
  }

  fitted = true;
  Object.assign(root.style, { height: `${view.height}px`, position: 'relative', top: `${view.offsetTop}px` });
  if (center) {
    const f = field.getBoundingClientRect();
    const r = root.getBoundingClientRect();
    root.scrollTop += f.top + f.height / 2 - (r.top + r.height / 2);
  }
}

if (view) {
  view.addEventListener('resize', () => fit(true));
  view.addEventListener('scroll', () => fit(false));
  // moving between fields, or leaving the last one
  const later = () => setTimeout(() => fit(true), 100);
  document.addEventListener('focusin', later);
  document.addEventListener('focusout', later);
}
