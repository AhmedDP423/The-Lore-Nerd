import React, { useEffect } from "react";

export default function Modal({ title, onClose, children, width = 480, centerTitle = false, className = "" }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop fade-in" onClick={onClose}>
      <div
        className={`modal-box scale-pop ${className}`}
        style={{ maxWidth: width }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="modal-header"
          style={centerTitle ? { justifyContent: "center", position: "relative" } : undefined}
        >
          <h3 className="title-md" style={{ fontSize: "1.2rem", textAlign: centerTitle ? "center" : undefined }}>
            {title}
          </h3>
          <button
            className="modal-close"
            style={centerTitle ? { position: "absolute", insetInlineEnd: 22 } : undefined}
            onClick={onClose}
            aria-label="إغلاق"
          >
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
