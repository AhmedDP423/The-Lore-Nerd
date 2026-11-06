import React, { useEffect, useState } from "react";
import { getThumbSrc, ensureThumb } from "../storage/imageCache.js";

/**
 * صورة مصغّرة خفيفة للوحة التحكم (بدل تحميل الصورة الأصلية الكبيرة في مربع صغير).
 * لحد ما النسخة المصغّرة تجهز بيتعرض مربع فاضي بنفس الـclassName.
 */
export default function ThumbImage({ src, size = 160, className = "", alt = "" }) {
  const [url, setUrl] = useState(() => getThumbSrc(src, size));

  useEffect(() => {
    let alive = true;
    const ready = getThumbSrc(src, size);
    setUrl(ready);
    if (!ready && src) {
      ensureThumb(src, size).then((u) => alive && setUrl(u));
    }
    return () => {
      alive = false;
    };
  }, [src, size]);

  if (!url) return <div className={className} />;
  return <img className={className} src={url} alt={alt} decoding="async" draggable={false} />;
}
