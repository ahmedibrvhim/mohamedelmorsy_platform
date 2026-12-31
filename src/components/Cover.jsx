// shrinks the picture so it fits inside the Firestore document
export async function toCover(file) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 640 / img.width);
  const canvas = Object.assign(document.createElement('canvas'), { width: img.width * scale, height: img.height * scale });
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  for (const q of [0.8, 0.6, 0.4, 0.25]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length < 200000) return url;
  }
  throw Object.assign(new Error('big'), { shown: 'الصورة كبيرة جدًا، اختر صورة أخرى.' });
}

// the whole picture, whatever its shape; a blurred copy of it fills the rest of the frame
export function Cover({ src }) {
  if (!src) return null;
  return (
    <>
      <img className="cover-back" src={src} alt="" loading="lazy" draggable="false" />
      <img className="cover-front" src={src} alt="" loading="lazy" draggable="false" />
    </>
  );
}
