import React from "react";

/** نافذة استكمال المباراة اللي اتقفلت فجأة (بتظهر مرة واحدة عند فتح البرنامج). */
export default function ResumeSessionModal({ onResume, onIgnore }) {
  return (
    <div className="modal-backdrop fade-in">
      <div className="modal-box scale-pop" style={{ maxWidth: 460 }}>
        <div className="modal-header">
          <h3 className="title-md" style={{ fontSize: "1.2rem" }}>
            مباراة غير مكتملة
          </h3>
        </div>
        <div className="modal-body stack" style={{ gap: 16 }}>
          <p className="subtitle" style={{ margin: 0, lineHeight: 1.8 }}>
            المباراة السابقة اتقفلت فجأة في نص اللعب. تحب تكمّل من حيث توقفنا
            (بنفس النقاط والأسماء والتأثيرات والمناطق والأسئلة اللي جاوبناها)، ولا تتجاهلها؟
          </p>
          <div className="row" style={{ justifyContent: "center" }}>
            <button className="btn btn-primary" onClick={onResume}>
              استكمال المباراة
            </button>
            <button className="btn btn-secondary" onClick={onIgnore}>
              تجاهل المباراة
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
