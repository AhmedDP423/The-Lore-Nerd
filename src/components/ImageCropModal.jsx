import React, { useEffect, useRef, useState } from "react";

const VIEW_MAX_W = 520;

/**
 * نافذة تحديد الجزء الظاهر من الصورة: الإطار بنفس شكل (نسبة) النافذة اللي الصورة
 * هتظهر فيها. اسحب الصورة لتحريكها، واستخدم المنزلق (أو عجلة الماوس) للتكبير.
 * الصورة الأصلية بتفضل محفوظة دايمًا، فتقدر تعدّل القص في أي وقت.
 *  - src: الصورة الأصلية (dataUrl أو blob URL)
 *  - initialRect: آخر قص متحفوظ { sx, sy, sw, sh } (اختياري)
 *  - onConfirm({ cropped, rect, original }): original = المصدر الحالي (لو اتبدّل بصورة تانية)
 *  - onCancel(): إلغاء
 */
export default function ImageCropModal({ src, aspect = 1, initialRect = null, onConfirm, onCancel }) {
  const imgRef = useRef(null);
  const dragRef = useRef(null);
  const fileRef = useRef(null);
  const [curSrc, setCurSrc] = useState(src);
  const [replaced, setReplaced] = useState(false);
  const [nat, setNat] = useState(null); // { w, h }
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  const viewW = Math.min(VIEW_MAX_W, Math.round(window.innerWidth * 0.8));
  const viewH = Math.round(viewW / aspect);
  const base = nat ? Math.max(viewW / nat.w, viewH / nat.h) : 1; // "cover"
  const scale = base * zoom;

  const clampPos = (p, sc, n = nat) => {
    if (!n) return p;
    return {
      x: Math.min(0, Math.max(viewW - n.w * sc, p.x)),
      y: Math.min(0, Math.max(viewH - n.h * sc, p.y)),
    };
  };

  const onLoad = (e) => {
    const n = { w: e.target.naturalWidth, h: e.target.naturalHeight };
    setNat(n);
    const b = Math.max(viewW / n.w, viewH / n.h);
    if (!replaced && initialRect && initialRect.nw > 0) {
      // نرجّع نفس القص اللي اتحدد قبل كده (الإحداثيات نسبية لحجم الصورة، فمتتأثرش
      // لو الأصل اتصغّر وقت التخزين)
      const sc = viewW / (initialRect.nw * n.w);
      const z = Math.min(5, Math.max(1, sc / b));
      const s2 = b * z;
      setZoom(z);
      setPos(clampPos({ x: -initialRect.nx * n.w * s2, y: -initialRect.ny * n.h * s2 }, s2, n));
    } else {
      setZoom(1);
      setPos({ x: (viewW - n.w * b) / 2, y: (viewH - n.h * b) / 2 });
    }
  };

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onCancel?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const changeZoom = (next, cx = viewW / 2, cy = viewH / 2) => {
    if (!nat) return;
    const z = Math.min(5, Math.max(1, next));
    const newScale = base * z;
    const ix = (cx - pos.x) / scale;
    const iy = (cy - pos.y) / scale;
    setZoom(z);
    setPos(clampPos({ x: cx - ix * newScale, y: cy - iy * newScale }, newScale));
  };

  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, pos };
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    setPos(clampPos({ x: d.pos.x + e.clientX - d.x, y: d.pos.y + e.clientY - d.y }, scale));
  };
  const onPointerUp = () => {
    dragRef.current = null;
  };
  const onWheel = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    changeZoom(zoom * (e.deltaY < 0 ? 1.1 : 0.9), e.clientX - r.left, e.clientY - r.top);
  };

  // «تبديل الصورة»: اختيار ملف تاني يحل محل الصورة الحالية جوه نفس النافذة
  const onPickFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setReplaced(true);
      setNat(null);
      setCurSrc(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const confirm = () => {
    if (!nat || !imgRef.current) return;
    const sw = viewW / scale;
    const sh = viewH / scale;
    const sx = -pos.x / scale;
    const sy = -pos.y / scale;
    const outW = Math.max(1, Math.min(1600, Math.round(sw)));
    const outH = Math.max(1, Math.round(outW / aspect));
    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    canvas.getContext("2d").drawImage(imgRef.current, sx, sy, sw, sh, 0, 0, outW, outH);
    onConfirm({
      cropped: canvas.toDataURL("image/webp", 0.92),
      rect: { nx: sx / nat.w, ny: sy / nat.h, nw: sw / nat.w, nh: sh / nat.h },
      original: curSrc,
    });
  };

  return (
    <div className="modal-backdrop fade-in" style={{ zIndex: 1200 }}>
      <div className="modal-box scale-pop crop-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="title-md" style={{ fontSize: "1.2rem" }}>تحديد الجزء الظاهر من الصورة</h3>
          <button className="modal-close" onClick={onCancel} aria-label="إغلاق">✕</button>
        </div>
        <div className="modal-body stack" style={{ gap: 12, alignItems: "center" }}>
          <span className="field-hint">
            الإطار ده بنفس شكل ومقاس النافذة اللي الصورة هتظهر فيها. اسحب الصورة لتحديد الجزء
            المطلوب (الصورة الأصلية بتفضل محفوظة وتقدر تعدّل تاني في أي وقت).
          </span>
          <div
            className="crop-viewport"
            style={{ width: viewW, height: viewH }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onWheel={onWheel}
          >
            <img
              ref={imgRef}
              src={curSrc}
              alt=""
              draggable={false}
              onLoad={onLoad}
              style={{
                width: nat ? nat.w * scale : "auto",
                height: nat ? nat.h * scale : "auto",
                transform: `translate(${pos.x}px, ${pos.y}px)`,
              }}
            />
          </div>
          <div className="row" style={{ width: viewW, gap: 10 }}>
            <span className="field-hint">تكبير</span>
            <input
              type="range"
              min="1"
              max="5"
              step="0.01"
              value={zoom}
              onChange={(e) => changeZoom(parseFloat(e.target.value))}
              style={{ flex: 1 }}
            />
          </div>
          <div className="row" style={{ justifyContent: "center", flexWrap: "wrap" }}>
            <button className="btn btn-primary" onClick={confirm} disabled={!nat}>تأكيد</button>
            <button className="btn btn-secondary" onClick={() => fileRef.current?.click()}>تبديل الصورة</button>
            <button className="btn btn-secondary" onClick={onCancel}>إلغاء</button>
          </div>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={onPickFile} />
        </div>
      </div>
    </div>
  );
}
