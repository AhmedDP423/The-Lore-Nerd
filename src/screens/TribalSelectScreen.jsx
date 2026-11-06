import React from "react";
import { useGame } from "../context/GameContext.jsx";
import { TRIBES } from "../data/tribes.js";
import { shuffle } from "../utils/shuffle.js";

/**
 * شاشة اختيار القبائل (وضع "نزاع القبائل" الحصري لمنطقة الفريليورد).
 * كل متسابق (بالترتيب) بيختار قبيلة ينضم ليها؛ بمجرد ما آخر واحد يختار،
 * بننتقل مباشرة لصفحة الأسئلة العادية بتاعت الفريليورد (بس بنظام مشاركة
 * نقاط القبائل شغّال في الخلفية).
 */
export default function TribalSelectScreen({ navigate, regionId }) {
  const { state, actions } = useGame();
  const { session } = state;

  if (!session?.activeTribalWarfare) {
    navigate("map");
    return null;
  }

  const assignments = session.activeTribalWarfare.assignments;
  const nextParticipant = session.participants.find((p) => !assignments[p.id]);

  const handlePick = (tribeId) => {
    if (!nextParticipant) return;
    actions.assignTribe(nextParticipant.id, tribeId);
    const remaining = session.participants.filter(
      (p) => p.id !== nextParticipant.id && !assignments[p.id]
    );
    if (remaining.length === 0) {
      navigate("region", { regionId });
    }
  };

  const handleRandomSplit = () => {
    const unassigned = session.participants.filter((p) => !assignments[p.id]);
    const shuffled = shuffle(unassigned);
    shuffled.forEach((p, i) => {
      actions.assignTribe(p.id, TRIBES[i % TRIBES.length].id);
    });
    navigate("region", { regionId });
  };

  return (
    <div className="app-screen start-screen-bg">
      <div className="panel stack center-col fade-in" style={{ width: "min(1000px, 95vw)" }}>
        <h1 className="title-lg">نزاع القبائل</h1>
        {nextParticipant ? (
          <p className="subtitle">
            دور <strong dir="auto" style={{ color: nextParticipant.color }}>{nextParticipant.name}</strong> — اختر
            القبيلة اللي هتنضم ليها:
          </p>
        ) : (
          <p className="subtitle">تم اختيار كل القبائل...</p>
        )}

        {nextParticipant && (
          <button className="btn btn-secondary btn-ghost" onClick={handleRandomSplit}>
            🎲 تقسيم عشوائي لكل المتسابقين
          </button>
        )}

        <div className="tribe-select-grid">
          {TRIBES.map((tribe) => {
            const members = session.participants.filter((p) => assignments[p.id] === tribe.id);
            return (
              <button
                key={tribe.id}
                className="tribe-select-card"
                disabled={!nextParticipant}
                onClick={() => handlePick(tribe.id)}
              >
                <img src={tribe.icon} alt="" className="tribe-select-icon" />
                <span className="tribe-select-name">{tribe.name}</span>
                <div className="tribe-select-members">
                  {members.map((m) => (
                    <span key={m.id} className="tribe-select-member" dir="auto" style={{ "--box-color": m.color }}>
                      {m.name}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
