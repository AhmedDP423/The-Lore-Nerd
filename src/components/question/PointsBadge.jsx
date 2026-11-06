import React from "react";

export default function PointsBadge({ points, size = "normal", bet = false }) {
  const positive = points >= 0;
  return (
    <div
      className={`points-badge ${positive ? "positive" : "negative"}`}
      style={size === "large" ? { fontSize: "2.1rem", minWidth: 92, padding: "10px 18px" } : undefined}
    >
      {bet && (
        <span className="bet-mark" title="رهان مقبول: المكسب أو الخسارة الضعف">
          💰
        </span>
      )}
      <span className="label">النقاط</span>
      <span>
        {positive ? "+" : ""}
        {points}
      </span>
    </div>
  );
}
