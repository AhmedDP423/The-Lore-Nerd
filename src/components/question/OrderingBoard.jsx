import React, { useEffect, useState } from "react";
import { resolveImageSrc } from "../../storage/imageCache.js";

// الموبايل (لمس): السحب والإفلات بالإصبع مش مضمون في المتصفحات، فبنوفّر أزرار ▲ ▼ لتحريك العنصر
function useCoarsePointer() {
  const query = "(pointer: coarse)";
  const [coarse, setCoarse] = useState(() => typeof window !== "undefined" && Boolean(window.matchMedia?.(query).matches));
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const on = () => setCoarse(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return coarse;
}

export default function OrderingBoard({ items, correctItems, onReorder, checkedPositions }) {
  const [draggingIndex, setDraggingIndex] = useState(null);
  const [overIndex, setOverIndex] = useState(null);
  const coarse = useCoarsePointer();

  const moveItem = (from, to) => {
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onReorder(next);
  };

  const handleDrop = (targetIdx) => {
    if (draggingIndex === null || draggingIndex === targetIdx) {
      setDraggingIndex(null);
      setOverIndex(null);
      return;
    }
    const next = [...items];
    const [moved] = next.splice(draggingIndex, 1);
    next.splice(targetIdx, 0, moved);
    onReorder(next);
    setDraggingIndex(null);
    setOverIndex(null);
  };

  return (
    <div className="ordering-board fade-in">
      {items.map((item, idx) => {
        const isChecked = Boolean(checkedPositions);
        const isCorrect = isChecked && checkedPositions[idx];
        const state = isChecked ? (isCorrect ? "correct" : "incorrect") : "";
        return (
          <div key={item.text + idx} className="ordering-item-wrap">
            <div
              className={`ordering-item ${state} ${
                draggingIndex === idx ? "dragging" : ""
              } ${overIndex === idx ? "drag-over" : ""}`}
              draggable={!coarse}
              onDragStart={() => setDraggingIndex(idx)}
              onDragOver={(e) => {
                e.preventDefault();
                setOverIndex(idx);
              }}
              onDragLeave={() => setOverIndex((cur) => (cur === idx ? null : cur))}
              onDrop={() => handleDrop(idx)}
              onDragEnd={() => {
                setDraggingIndex(null);
                setOverIndex(null);
              }}
            >
              <span className="ordering-index">{idx + 1}</span>
              {item.image && <img className="ordering-image" src={resolveImageSrc(item.image, { pendingAsNull: true })} alt="" decoding="async" />}
              <span className="ordering-text">{item.text}</span>
              {coarse ? (
                <span className="ordering-move">
                  <button type="button" aria-label="تحريك لأعلى" disabled={idx === 0} onClick={() => moveItem(idx, idx - 1)}>
                    ▲
                  </button>
                  <button type="button" aria-label="تحريك لأسفل" disabled={idx === items.length - 1} onClick={() => moveItem(idx, idx + 1)}>
                    ▼
                  </button>
                </span>
              ) : (
                <span className="ordering-handle">⠿</span>
              )}
            </div>
            {isChecked && !isCorrect && correctItems?.[idx] && (
              <div className="ordering-correct-hint fade-in">
                الصحيح هنا: {correctItems[idx].text}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
