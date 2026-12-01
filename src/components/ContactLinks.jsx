import React from "react";
import { CONTACTS } from "../data/contacts.js";

/** روابط التواصل — بتظهر فقط في الشاشة الرئيسية (جزء من StartScreen). */
export default function ContactLinks() {
  return (
    <div className="contact-links">
      <span className="contact-links-title">تابعوني على</span>
      <div className="contact-links-row">
        {CONTACTS.map((c) => (
          <a
            key={c.id}
            className="contact-link"
            href={c.url}
            target="_blank"
            rel="noopener noreferrer"
            title={c.label}
            aria-label={c.label}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
              <path d={c.path} />
            </svg>
          </a>
        ))}
      </div>
    </div>
  );
}
