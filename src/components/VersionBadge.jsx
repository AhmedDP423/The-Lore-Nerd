import React, { useEffect, useRef, useState } from "react";
import { APP_VERSION, APP_VERSION_DATE, PATCH_NOTES } from "../data/changelog.js";

const SECTIONS = [
  { key: "newFeatures", title: "الإضافات الجديدة", tone: "green" },
  { key: "improvements", title: "التحسينات", tone: "blue" },
  { key: "fixes", title: "اصلاح الاخطاء", tone: "red" },
];

export default function VersionBadge() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  return (
    <>
      <div className="version-badge-root" ref={rootRef}>
      <button className="version-badge-btn" onClick={() => setOpen((o) => !o)}>
        v{APP_VERSION}
      </button>
      {open && (
        <div className="version-changelog-popup fade-in">
          <div className="version-changelog-scroll">
            <div className="version-changelog-entry">
              {/* أعلى النافذة: رقم الإصدار على اليمين، وتاريخ آخر تحديث على اليسار */}
              <div className="version-changelog-head">
                <div className="version-changelog-version">v{PATCH_NOTES.version}</div>
                <div className="version-changelog-date">{APP_VERSION_DATE}</div>
              </div>
              {SECTIONS.map(
                (sec) =>
                  PATCH_NOTES[sec.key]?.length > 0 && (
                    <div key={sec.key} className="patch-section">
                      <div className={`patch-section-title tone-${sec.tone}`}>{sec.title}</div>
                      <ul>
                        {PATCH_NOTES[sec.key].map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )
              )}
            </div>
          </div>
        </div>
      )}
      </div>
    </>
  );
}
