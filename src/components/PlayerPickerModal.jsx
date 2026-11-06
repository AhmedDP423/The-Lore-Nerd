import React from "react";
import Modal from "./Modal.jsx";

export default function PlayerPickerModal({
  participants,
  excludeIds = [],
  onPick,
  onClose,
  pickedCount = 0,
  totalCount = 1,
}) {
  const list = participants.filter((p) => !excludeIds.includes(p.id));
  const title =
    totalCount > 1
      ? `اختر المتسابق المستهدف (${pickedCount + 1} من ${totalCount})`
      : "اختر المتسابق المستهدف";

  return (
    <Modal title={title} onClose={onClose} width={380}>
      <div className="stack" style={{ gap: 8 }}>
        {list.length === 0 && (
          <p className="subtitle">لا يوجد متسابقين آخرين لاستهدافهم.</p>
        )}
        {list.map((p) => (
          <button
            key={p.id}
            className="btn"
            style={{ borderColor: p.color, justifyContent: "flex-start", gap: 10 }}
            onClick={() => onPick(p.id)}
          >
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                background: p.color,
                display: "inline-block",
              }}
            />
            <span dir="auto">{p.name}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
