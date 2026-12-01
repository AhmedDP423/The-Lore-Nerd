import React, { useState } from "react";
import { useGame } from "../../context/GameContext.jsx";
import { buildSeedBackup } from "../../storage/seed.js";
import { saveJsonFile } from "../../utils/fileSave.js";

/**
 * بيصدّر كل بيانات لوحة التحكم (أسئلة، مساعدين، Modes، إعدادات المناطق وصورها،
 * أيقونات اللاعبين) في ملف واحد اسمه seed-data.json. حط الملف ده في فولدر public
 * في المشروع وارفعه على GitHub، وهيتحمّل تلقائيًا عند أي حد يفتح التطبيق.
 */
export default function SeedExportButton() {
  const { state } = useGame();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const run = async () => {
    setBusy(true);
    setMsg("");
    try {
      const backup = await buildSeedBackup(state);
      const result = await saveJsonFile("seed-data.json", JSON.stringify(backup));
      if (result !== "cancelled") setMsg("تم. حط الملف في فولدر public بالمشروع.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        className="btn btn-secondary btn-ghost"
        disabled={busy}
        onClick={run}
        title="تصدير كل البيانات كملف بداية يتحمّل مع التطبيق"
      >
        📦 ملف البداية
      </button>
      {msg && <span className="field-hint">{msg}</span>}
    </>
  );
}
