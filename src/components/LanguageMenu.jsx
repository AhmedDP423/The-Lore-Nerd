import React, { useEffect, useRef, useState } from "react";

const LANGUAGES = [
  { id: "ar-eg", label: "عربي مصري (Arabic (Egypt))", available: true },
  { id: "ar", label: "العربية (Arabic)", available: false },
  { id: "en-us", label: "English (US)", available: false },
];

/** أيقونة اللغة أعلى يمين الشاشة الرئيسية + قائمة منسدلة باللغات. */
export default function LanguageMenu() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const [selected] = useState("ar-eg");

  useEffect(() => {
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  return (
    <div className="lang-menu-root" ref={rootRef}>
      <button
        className="lang-menu-btn"
        onClick={() => setOpen((o) => !o)}
        aria-label="اللغة"
        title="اللغة"
      >
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9.5" />
          <path d="M2.5 12h19" />
          <path d="M12 2.5c2.6 2.7 4 6 4 9.5s-1.4 6.8-4 9.5c-2.6-2.7-4-6-4-9.5s1.4-6.8 4-9.5z" />
        </svg>
      </button>
      {open && (
        <div className="lang-menu-dropdown fade-in" dir="rtl">
          {LANGUAGES.map((l) => (
            <button
              key={l.id}
              className={`lang-option ${l.available ? "" : "locked"} ${selected === l.id ? "selected" : ""}`}
              disabled={!l.available}
              onClick={() => setOpen(false)}
            >
              <span className="lang-option-label">{l.label}</span>
              {l.available ? (
                selected === l.id && <span className="lang-check">✓</span>
              ) : (
                <span className="lang-soon">🔒 قريباً</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
