import React, { useState, useSyncExternalStore } from "react";
import { CHANNELS, getAudioSettings, setChannel, subscribeAudio } from "../audio/audioSettings.js";

const LANGUAGES = [
  { id: "ar-eg", label: "العربية (مصر)", available: true },
  { id: "ar", label: "العربية (Arabic)", available: false },
  { id: "en-us", label: "English (US)", available: false },
];

/** ترس الإعدادات أعلى يمين الشاشة الرئيسية: اللغة والصوت. */
export default function SettingsMenu() {
  const [open, setOpen] = useState(false);
  const audio = useSyncExternalStore(subscribeAudio, getAudioSettings);

  return (
    <>
      <div className="lang-menu-root">
        <button className="lang-menu-btn" onClick={() => setOpen(true)} aria-label="الإعدادات" title="الإعدادات">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.56-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z" />
          </svg>
        </button>
      </div>

      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal-box settings-modal fade-in" dir="rtl" role="dialog" aria-label="الإعدادات" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="title-md">الإعدادات</h2>
              <button className="modal-close" onClick={() => setOpen(false)} aria-label="إغلاق">✕</button>
            </div>
            <div className="modal-body">
              <h3 className="settings-title">اللغة</h3>
              {LANGUAGES.map((l) => (
                <button key={l.id} className={`lang-option ${l.available ? "selected" : "locked"}`} disabled={!l.available}>
                  <span className="lang-option-label">{l.label}</span>
                  {l.available ? <span className="lang-check">✓</span> : <span className="lang-soon">🔒 قريباً</span>}
                </button>
              ))}

              <h3 className="settings-title">الصوت</h3>
              {CHANNELS.map(({ id, label }) => {
                const { volume, muted } = audio[id];
                return (
                  <div key={id} className={`sound-row ${muted || (id !== "master" && audio.master.muted) ? "is-muted" : ""}`}>
                    <span className="sound-label">{label}</span>
                    <button className="sound-mute" onClick={() => setChannel(id, { muted: !muted })} aria-label={`${muted ? "تشغيل" : "كتم"} ${label}`} aria-pressed={muted}>
                      {muted ? "🔇" : "🔊"}
                    </button>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={volume}
                      aria-label={label}
                      onChange={(e) => setChannel(id, { volume: Number(e.target.value), muted: false })}
                    />
                    <span className="sound-value">{volume}%</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
