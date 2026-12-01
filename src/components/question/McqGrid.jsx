import React from "react";
import { resolveImageSrc } from "../../storage/imageCache.js";

/**
 * visible=false: الأزرار بتفضل في التخطيط (بتحجز مكانها) لكن مخفية — عشان لما
 * السؤال يتوسّط الشاشة رأسيًا مايتحركش لما الاختيارات تظهر.
 */
export default function McqGrid({ choices, selectedIndex, onSelect, visible = true }) {
  const resolved = selectedIndex !== null;

  return (
    <div className={`mcq-grid ${visible ? "fade-in" : "pending"}`} aria-hidden={!visible}>
      {choices.map((choice, idx) => {
        let stateClass = "";
        if (resolved) {
          if (choice.isCorrect) stateClass = "correct";
          else if (idx === selectedIndex) stateClass = "incorrect";
        }
        return (
          <button
            key={idx}
            className={`mcq-option ${stateClass}`}
            disabled={resolved || !visible}
            onClick={() => onSelect(idx)}
          >
            {choice.image && (
              <img className="mcq-option-image" src={resolveImageSrc(choice.image, { pendingAsNull: true })} alt="" decoding="async" />
            )}
            <span>{choice.text}</span>
          </button>
        );
      })}
    </div>
  );
}
