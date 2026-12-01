import React, { useEffect, useRef, useState } from "react";
import { resolveImageSrc } from "../../storage/imageCache.js";

/**
 * صورة بتتبدّل بـCross-fade ناعم: الصورة القديمة بتفضل ظاهرة تحت لحد ما
 * الجديدة تظهر فوقها تدريجيًا (opacity بس، من غير حركة)، وبعدها القديمة تتشال.
 */
function FadeImage({ src }) {
  const [layers, setLayers] = useState(() => [{ src, id: 0 }]);
  const counter = useRef(0);

  useEffect(() => {
    setLayers((prev) => {
      if (prev[prev.length - 1]?.src === src) return prev;
      counter.current += 1;
      return [...prev, { src, id: counter.current }];
    });
  }, [src]);

  useEffect(() => {
    if (layers.length <= 1) return undefined;
    const t = setTimeout(() => setLayers((prev) => prev.slice(-1)), 750);
    return () => clearTimeout(t);
  }, [layers]);

  return (
    <>
      {layers.map((l) => (l.src ? <img key={l.id} className="fade-layer" src={l.src} alt="" decoding="async" /> : null))}
    </>
  );
}

/**
 * كل صور السؤال بتتعرض جوه "إطار" واحد ثابت (CSS: .question-images)،
 * والصور بتتقسم عليه تلقائيًا حسب العدد وبتتظبط بـobject-fit: cover.
 */
export default function ImageBlock({ images, revealed }) {
  // الصورة المقصوصة اللي لسه ما جهزتش بتحجز مكانها (src = null) وتظهر بنعومة أول ما تجهز،
  // بدل ما تظهر غير مقصوصة وبعدين تتبدّل.
  const visible = (images || [])
    .map((img) => {
      const value = revealed && img?.after ? img.after : img?.before;
      return value ? resolveImageSrc(value, { pendingAsNull: true }) ?? "" : null;
    })
    .filter((src) => src !== null);
  if (visible.length === 0) return null;

  return (
    <div className="question-images frame-fade" data-count={visible.length}>
      {visible.map((src, idx) => (
        <div key={idx} className="question-image-slot">
          <FadeImage src={src || null} />
        </div>
      ))}
    </div>
  );
}
