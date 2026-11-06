import React from "react";
import Modal from "./Modal.jsx";
import { useGame, selectPlayerIconImage } from "../context/GameContext.jsx";
import { resolveImageSrc } from "../storage/imageCache.js";

/**
 * نتيجة «أرام»: الجديرين (وصلوا للناحية التانية من الجسر، كلهم في المركز الأول)
 * وتحتهم مباشرة الغير جديرين (خسروا بإجابة غلط — اللي صمد أكتر يتحط أعلى).
 * التصميم أزرق فاتح بأزرار متناسقة مع اللون ده.
 */
export default function AramResultsModal({ onClose, onGoHome }) {
  const { state } = useGame();
  const session = state.session;
  if (!session) return null;

  const eliminated = session.aram?.eliminated || [];
  const byId = new Map(session.participants.map((p) => [p.id, p]));
  const worthy = session.participants.filter((p) => !eliminated.includes(p.id));
  // آخر واحد اتقصى = صمد أطول = ترتيبه أعلى بين الغير جديرين
  const unworthy = [...eliminated].reverse().map((id) => byId.get(id)).filter(Boolean);

  const card = (p, place) => (
    <div key={p.id} className="row aram-result-card" style={{ borderColor: p.color }}>
      <span className="result-player">
        <span className="result-rank aram-rank">{place}</span>
        <span className="result-icon" style={{ borderColor: p.color }}>
          {resolveImageSrc(selectPlayerIconImage(state, p)) && (
            <img src={resolveImageSrc(selectPlayerIconImage(state, p))} alt="" />
          )}
        </span>
        <span dir="auto" style={{ fontWeight: 900, color: p.color }}>{p.name}</span>
      </span>
    </div>
  );

  return (
    <Modal title="نتيجة أرام" onClose={onClose} width={480} centerTitle className="aram-theme">
      <div className="stack center-col" style={{ gap: 18 }}>
        <div className="stack" style={{ gap: 8, width: "100%" }}>
          <span className="field-label aram-section" style={{ textAlign: "center" }}>
            🛡 الجديرين
          </span>
          {worthy.length === 0 ? (
            <p className="subtitle aram-empty" style={{ textAlign: "center", margin: 0 }}>
              محدش قدر يعدّي الجسر.
            </p>
          ) : (
            <div className="row" style={{ justifyContent: "center", flexWrap: "wrap", gap: 10 }}>
              {worthy.map((p) => card(p, 1))}
            </div>
          )}
        </div>

        {unworthy.length > 0 && (
          <div className="stack" style={{ gap: 8, width: "100%" }}>
            <span className="field-label aram-section aram-section-out" style={{ textAlign: "center" }}>
              ❌ الغير جديرين
            </span>
            <div className="row" style={{ justifyContent: "center", flexWrap: "wrap", gap: 10 }}>
              {unworthy.map((p, i) => card(p, worthy.length + i + 1))}
            </div>
          </div>
        )}

        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn btn-primary aram-btn" onClick={onClose}>
            اكمل المباراة
          </button>
          {onGoHome && (
            <button className="btn btn-secondary aram-btn-2" onClick={onGoHome}>
              الرجوع للصفحة الرئيسية
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
