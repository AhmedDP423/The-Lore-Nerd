import React from "react";
import Modal from "./Modal.jsx";
import { useGame, selectRankings, selectPlayerIconImage } from "../context/GameContext.jsx";
import { resolveImageSrc } from "../storage/imageCache.js";

const PLACE_MEDALS = { 1: "🥇", 2: "🥈", 3: "🥉" };

/**
 * بيجمّع المراكز في صفوف: المركز الأول لوحده دايمًا في الصف العلوي، وبعده كل
 * مركزين ورا بعض عليهم لاعب واحد بس بيتحطوا جنب بعض (بحد أقصى اتنين في الصف).
 * أي مركز فيه تعادل (أكتر من لاعب) بياخد صف لوحده.
 */
function buildRows(rankings) {
  const rows = [];
  for (let i = 0; i < rankings.length; ) {
    const cur = rankings[i];
    const next = rankings[i + 1];
    const pairable =
      cur.place !== 1 && cur.participants.length === 1 && next && next.participants.length === 1;
    rows.push(pairable ? [cur, next] : [cur]);
    i += pairable ? 2 : 1;
  }
  return rows;
}

export default function ResultsModal({ onClose, onGoHome, onContinue, onStartTiebreak }) {
  const { state } = useGame();
  const rankings = selectRankings(state);

  return (
    <Modal title="نتيجة المسابقة" onClose={onClose} width={780} centerTitle className="results-modal">
      <div className="stack center-col" style={{ gap: 18 }}>
        {rankings.length === 0 ? (
          <p className="subtitle">لا توجد بيانات نقاط بعد.</p>
        ) : (
          <div className="stack" style={{ gap: 14, width: "100%" }}>
            {buildRows(rankings).map((row) => (
              <div key={row[0].place + "-" + row.length} className="result-row">
                {row.map((rank, cellIdx) => {
                  // زر «كسر التعادل» بيظهر بس لو في أكتر من لاعب على المركز الأول
                  const showTiebreak =
                    rank.place === 1 && rank.participants.length > 1 && onStartTiebreak;
                  return (
                    <div
                      key={rank.place}
                      // المركز الأدنى في الصف بينزل درجة عن اللي جنبه
                      className={`result-cell ${cellIdx > 0 ? "result-cell--lower" : ""}`}
                    >
                      <span className="field-label" style={{ textAlign: "center" }}>
                        {PLACE_MEDALS[rank.place] || "🎖"} المركز {rank.place}
                      </span>
                      {showTiebreak && (
                        <div className="row" style={{ justifyContent: "center" }}>
                          <button className="btn btn-primary tiebreak-btn" onClick={onStartTiebreak}>
                            كسر التعادل
                          </button>
                        </div>
                      )}
                      <div className="result-cards">
                        {rank.participants.map((p) => {
                          const iconSrc = resolveImageSrc(selectPlayerIconImage(state, p));
                          return (
                            <div
                              key={p.id}
                              className="row result-card"
                              style={{ borderColor: p.color }}
                            >
                              <span className="result-player">
                                <span className="result-rank">{rank.place}</span>
                                <span className="result-icon" style={{ borderColor: p.color }}>
                                  {iconSrc && <img src={iconSrc} alt="" />}
                                </span>
                                <span dir="auto" className="result-name" style={{ color: p.color }}>
                                  {p.name}
                                </span>
                              </span>
                              <span className="result-score">{p.score} نقطة</span>
                              {/* الكأس على الطرف اليمين للاعب (أو اللاعبين) في المركز الأول */}
                              {rank.place === 1 && (
                                <span className="result-trophy" aria-hidden="true">🏆</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      {rank.place === 1 &&
                        rank.participants.length === 1 &&
                        rank.participants[0].id === state.session?.tiebreak?.winnerId && (
                          <span className="field-hint" style={{ textAlign: "center" }}>
                            اتحسم التعادل في جولة كسر التعادل
                          </span>
                        )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn btn-primary" onClick={onContinue}>
            اكمل المباراة
          </button>
          <button className="btn btn-secondary" onClick={onGoHome}>
            الرجوع للصفحة الرئيسية
          </button>
        </div>
      </div>
    </Modal>
  );
}
