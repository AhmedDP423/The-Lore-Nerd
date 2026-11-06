import React from "react";
import { buildEffectItems, FxTooltip } from "../FxTooltip.jsx";

// الأيقونات اللي بتتشال بالضغط عليها (باقي الأيقونات للعرض فقط)
const CLEARABLE = {
  freeze: ["freeze", false],
  stun: ["stun", false],
  zonya: ["zonya", false],
  ghost: ["ghost", false],
  exhaust: ["exhaust", false],
  shield: ["shieldQuestionsLeft", 0],
};
const CLASS_OF = {
  freeze: "freeze",
  stun: "stun",
  sleep: "sleep",
  shield: "shield",
  charmChooser: "charm charm-owner",
  charmTarget: "charm charm-linked",
};

/** أيقونات التأثيرات فوق نص السؤال — نفس كارت التفاصيل بتاع لوحة النقاط على hover. */
export default function StatusEffectIcons({ effects, participants = [], onClear }) {
  if (!effects) return null;
  const items = buildEffectItems(effects, participants);
  if (items.length === 0) return null;

  return (
    <div className="status-icons">
      {items.map(({ key, meta, source, extra }) => {
        const clear = CLEARABLE[key];
        const Tag = clear ? "button" : "span";
        return (
          <span key={key} className="fx-hover" tabIndex={clear ? undefined : 0}>
            <Tag
              className={`status-icon ${CLASS_OF[key] || ""}`}
              onClick={clear ? () => onClear(clear[0], clear[1]) : undefined}
            >
              <span className="status-glyph">{meta.icon}</span>
              {key === "shield" ? ` ${effects.shieldQuestionsLeft}` : ""}
            </Tag>
            <FxTooltip meta={meta} source={source} extra={extra} below />
          </span>
        );
      })}
    </div>
  );
}
