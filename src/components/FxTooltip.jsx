import React from "react";
import { STATUS_EFFECTS_META } from "../data/constants.js";

/**
 * قايمة التأثيرات الفعّالة على لاعب (مع مين تسبب فيها) — مشتركة بين أيقونات
 * لوحة النقاط وأيقونات التأثيرات اللي فوق نص السؤال.
 */
export function buildEffectItems(fx, participants) {
  const find = (id) => participants.find((p) => p.id === id);
  const items = [];
  const push = (key, meta, sourceId, extra) =>
    items.push({ key, meta, source: find(sourceId), extra });

  if (fx.freeze) push("freeze", STATUS_EFFECTS_META.freeze, fx.sources?.freeze);
  if (fx.stun) push("stun", STATUS_EFFECTS_META.stun, fx.sources?.stun);
  if (fx.sleep) push("sleep", STATUS_EFFECTS_META.sleep, fx.sources?.sleep);
  if (fx.zonya) push("zonya", STATUS_EFFECTS_META.zonya, fx.sources?.zonya);
  if (fx.ghost) push("ghost", STATUS_EFFECTS_META.ghost, fx.sources?.ghost);
  if (fx.exhaust) push("exhaust", STATUS_EFFECTS_META.exhaust, fx.sources?.exhaust);
  if (fx.shieldQuestionsLeft > 0)
    push("shield", STATUS_EFFECTS_META.shield, fx.sources?.shieldQuestionsLeft, `متبقي ${fx.shieldQuestionsLeft} سؤال`);
  if (fx.charmChooser)
    push("charmChooser", STATUS_EFFECTS_META.charmChooser, null, fx.charmOtherName ? `المربوطين: ${fx.charmOtherName}` : null);
  if (fx.charmTarget) push("charmTarget", STATUS_EFFECTS_META.charmTarget, fx.charmChooserId, fx.charmOtherName ? `تم ربطه باللاعب ${fx.charmOtherName}` : null);
  return items;
}

/** كارت تفاصيل التأثير (بيظهر على hover). below = يظهر تحت الأيقونة بدل فوقها. */
export function FxTooltip({ meta, source, extra, below = false }) {
  return (
    <span className={`fx-tooltip ${below ? "below" : ""}`} role="tooltip">
      <span className="fx-tooltip-head">
        <span className="fx-tooltip-icon">{meta.icon}</span>
        <span className="fx-tooltip-title">{meta.label}</span>
        {extra && <span className="fx-tooltip-extra">{extra}</span>}
      </span>
      <span className="fx-tooltip-desc">{meta.tooltip}</span>
      {source && (
        <span className="fx-tooltip-source">
          بواسطة: <b style={{ color: source.color }}>{source.name}</b>
        </span>
      )}
    </span>
  );
}
