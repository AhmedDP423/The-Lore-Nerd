import React from "react";
import "./Loader.css";

// Loader — من Uiverse.io (krlozCJ/horrible-fish-14)، بلون cyan.
// 5 كرات بتدور حوالين بعض بتأخير بسيط بين كل واحدة.
const ORBS = [0, 1, 2, 3, 4];

export default function Loader({ className = "", style }) {
  return (
    <div
      className={`lol-loader ${className}`.trim()}
      style={style}
      role="status"
      aria-label="جارٍ التحميل"
    >
      {ORBS.map((i) => (
        <div key={i} className="lol-loader__orbe" style={{ "--index": i }} />
      ))}
    </div>
  );
}
