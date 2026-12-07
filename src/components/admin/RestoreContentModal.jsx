import React, { useState } from "react";
import Modal from "../Modal.jsx";
import { useGame } from "../../context/GameContext.jsx";

/** «استعادة عناصر اللعبة»: بترجّع عناصر اللعبة الأصلية (أسئلة، مساعدين، إعدادات) من ملفات المشروع. */
export default function RestoreContentModal({ onClose, onDone }) {
  const { actions } = useGame();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    setBusy(true);
    setError("");
    const result = await actions.restoreGameContent();
    setBusy(false);
    if (result.ok) onDone();
    else setError(result.error || "حصلت مشكلة وماقدرناش نستعيد العناصر.");
  };

  return (
    <Modal title="استعادة عناصر اللعبة" onClose={onClose} width={480}>
      <div className="stack" style={{ gap: 14 }}>
        <p className="subtitle" style={{ margin: 0 }}>
          هترجّع عناصر اللعبة الأصلية (الأسئلة والمساعدين وإعدادات المناطق) من ملفات اللعبة.
        </p>
        <ul className="admin-notice-list">
          <li>اللي أضفته بنفسك هيفضل زي ما هو.</li>
          <li>أي تعديل عملته على عناصر اللعبة الأصلية هيرجع لشكله الأصلي.</li>
          <li>خلفياتك وأيقونات اللاعبين مش هتتغيّر.</li>
        </ul>
        {error && <p className="admin-error">{error}</p>}
        <div className="row" style={{ justifyContent: "center" }}>
          <button className="btn btn-success" disabled={busy} onClick={run}>
            {busy ? "جارٍ الاستعادة..." : "استعادة"}
          </button>
          <button className="btn btn-secondary" disabled={busy} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </div>
    </Modal>
  );
}
