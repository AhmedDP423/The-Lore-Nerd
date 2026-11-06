import React from "react";
import { ASSIST_TYPES, ASSIST_LABELS } from "../../data/constants.js";

const ICONS = {
  [ASSIST_TYPES.HINT]: "💡",
  [ASSIST_TYPES.HELPER]: "🧑‍🤝‍🧑",
  [ASSIST_TYPES.SWAP]: "🔄",
};

export default function AssistBar({ flags, onUse, forceDisabled }) {
  return (
    <div className={`assist-bar fade-in ${forceDisabled ? "stunned" : ""}`}>
      {Object.values(ASSIST_TYPES).map((type) => (
        <button
          key={type}
          className="assist-btn"
          disabled={forceDisabled || flags[type]}
          onClick={() => onUse(type)}
          title={forceDisabled ? "مصعوق — مفيش مساعدات الدور ده" : ASSIST_LABELS[type]}
        >
          <span className="assist-icon">{ICONS[type]}</span>
          <span>{ASSIST_LABELS[type]}</span>
        </button>
      ))}
    </div>
  );
}
