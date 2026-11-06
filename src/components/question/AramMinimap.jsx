import React from "react";
import { BRIDGE, bridgePoint, aramPackPoints } from "../../utils/aramBridge.js";

const MAP_SRC = `/assets/aram/minimap.png`;
const X_SRC = `/assets/aram/x.png`;
const PACK_SRC = `/assets/aram/health-pack.png`;

const LANE_START = 58; // طول الخط الخارج من الشريط (بُعد X عن محور الجسر)
const LANE_STEP = 24; // زيادة الطول لكل تاني خسارة على نفس الجانب
const ICON = 36; // حجم علامة X والـhealth pack (على مقياس 512)

const clamp = (v) => Math.min(BRIDGE.size - ICON / 2 - 2, Math.max(ICON / 2 + 2, v));

/**
 * mini map جسر أرام: شريط تقدم أبيض بحدود سودا بيتقدم بعد كل سؤال،
 * وكل لاعب يخسر بيطلع له خط بلونه برة الجسر بعلامة X عند نقطة خسارته،
 * وعلامتين health pack (+) عند 30% و60% من الأسئلة.
 */
export default function AramMinimap({ total, answered, losses, participants, showPacks = true }) {
  const fraction = total > 0 ? Math.min(1, answered / total) : 0;
  const packs = showPacks ? aramPackPoints(total) : [];
  const start = bridgePoint(0);
  const end = bridgePoint(1);
  const byId = new Map(participants.map((p) => [p.id, p]));

  return (
    <div className="aram-minimap" aria-hidden="true">
      <img className="aram-minimap-img" src={MAP_SRC} alt="" decoding="async" />
      <svg viewBox={`0 0 ${BRIDGE.size} ${BRIDGE.size}`} className="aram-minimap-svg">
        {/* الخاسرين: خط قصير بلون اللاعب بيخرج من الشريط بعلامة X في طرفه (على الجانبين بالتبادل) */}
        {losses.map((loss, k) => {
          const p = byId.get(loss.id);
          if (!p) return null;
          const side = k % 2 === 0 ? -1 : 1;
          // كل تاني خسارة على نفس الجانب بتطلع أطول شوية عشان علامات X متتداخلش
          const offset = side * (LANE_START + (Math.floor(k / 2) % 2) * LANE_STEP);
          const frac = Math.min(1, loss.at / total);
          const a = bridgePoint(frac, 0);
          const b = bridgePoint(frac, offset);
          return (
            <g key={loss.id}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#000" strokeWidth="11" strokeLinecap="round" />
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={p.color} strokeWidth="6" strokeLinecap="round" />
              <image
                href={X_SRC}
                x={clamp(b.x) - ICON / 2}
                y={clamp(b.y) - ICON / 2}
                width={ICON}
                height={ICON}
              />
            </g>
          );
        })}

        {/* شريط التقدم: حد أسود تحت + أبيض فوق، وبيتقدم بحركة ناعمة */}
        <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} pathLength="1" className="aram-bar aram-bar-outline"
          style={{ strokeDashoffset: 1 - fraction, opacity: fraction > 0 ? 1 : 0 }} />
        <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} pathLength="1" className="aram-bar aram-bar-fill"
          style={{ strokeDashoffset: 1 - fraction, opacity: fraction > 0 ? 1 : 0 }} />

        {/* الـhealth packs */}
        {packs.map((q) => {
          const pt = bridgePoint(q / total);
          return (
            <image key={q} href={PACK_SRC} x={pt.x - ICON / 2} y={pt.y - ICON / 2} width={ICON} height={ICON}
              style={{ opacity: answered >= q ? 0.45 : 1 }} />
          );
        })}
      </svg>
    </div>
  );
}
