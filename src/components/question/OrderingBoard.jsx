import React, { useState } from "react";
import { resolveImageSrc } from "../../storage/imageCache.js";

export default function OrderingBoard({ items, correctItems, onReorder, checkedPositions }) {
  const [draggingIndex, setDraggingIndex] = useState(null);
  const [overIndex, setOverIndex] = useState(null);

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
              draggable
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
              <span className="ordering-handle">⠿</span>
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
