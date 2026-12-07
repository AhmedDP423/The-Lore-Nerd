import React, { useRef, useState } from "react";
import Modal from "../Modal.jsx";
import { useGame } from "../../context/GameContext.jsx";
import { getAllImagesForExport, getCropRectsFor } from "../../storage/imageCache.js";
import { collectImageRefs } from "../../storage/merge.js";
import { saveJsonFile } from "../../utils/fileSave.js";

const KINDS = {
  questions: {
    title: "استيراد/تصدير أسئلة",
    noun: "الأسئلة",
    file: "the-lore-nerd-questions",
  },
  helpers: {
    title: "استيراد/تصدير مساعدين",
    noun: "المساعدين",
    file: "the-lore-nerd-helpers",
  },
};

/**
 * نافذة موحّدة للاستيراد والتصدير (kind: "questions" | "helpers").
 * التصدير: بيسأل تحفظ الملف فين. الاستيراد: بعد اختيار الملف بيعرض عدد الجديد
 * والمكرر (اللي متضافش) واللي اتعدّل.
 */
export default function DataTransferModal({ kind, onClose }) {
  const { state, actions } = useGame();
  const cfg = KINDS[kind];
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [summary, setSummary] = useState(null);

  const handleExport = async () => {
    setBusy(true);
    setMessage("");
    try {
      const allImages = await getAllImagesForExport();
      // ملف المساعدين: مساعدين بس (من غير مناطق ولا أي بيانات تانية)
      const exported = kind === "questions" ? { ...state, helpers: [] } : { helpers: state.helpers };
      // نصدّر الصور المرتبطة بالمحتوى ده بس
      const refs = collectImageRefs(
        kind === "questions"
          ? Object.values(state.regionsData).map((r) => r.questionBank)
          : state.helpers
      );
      const images = {};
      for (const ref of refs) {
        const id = ref.replace("idb://", "");
        if (allImages[id]) images[id] = allImages[id];
        if (allImages[`${id}~orig`]) images[`${id}~orig`] = allImages[`${id}~orig`]; // الأصل قبل القص
      }
      // مكان وتكبير القص لكل صورة (عشان «تعديل» يفتح بنفس القص بعد الاستيراد)
      const cropRects = getCropRectsFor(Object.keys(images));
      const backup = { __kind: "lol-quiz-backup", __scope: kind, version: 1, state: exported, images, cropRects };
      const stamp = new Date().toISOString().slice(0, 10);
      const result = await saveJsonFile(`${cfg.file}-${stamp}.json`, JSON.stringify(backup, null, 2));
      if (result === "saved") setMessage("تم حفظ الملف ✅");
      else if (result === "downloaded") setMessage("تم تنزيل الملف في فولدر التنزيلات ✅");
    } finally {
      setBusy(false);
    }
  };

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setMessage("");
    const reader = new FileReader();
    reader.onload = async () => {
      const res = await actions.mergeImport(reader.result, kind);
      setBusy(false);
      if (res && res.fileScope && res.fileScope !== kind) {
        setMessage(
          kind === "questions"
            ? "الملف ده ملف مساعدين، استخدم «استيراد/تصدير مساعدين»."
            : "الملف ده ملف أسئلة، استخدم «استيراد/تصدير أسئلة»."
        );
      } else if (res) setSummary(res);
      else setMessage("الملف ده مش ملف صالح لمسابقة دحيح اللور.");
    };
    reader.onerror = () => {
      setBusy(false);
      setMessage("تعذّرت قراءة الملف.");
    };
    reader.readAsText(file);
  };

  const rows =
    summary &&
    (kind === "questions"
      ? [
          ["أسئلة جديدة اتضافت", summary.addedQuestions],
          ["أسئلة مكررة متضافتش", summary.duplicateQuestions],
          ["أسئلة اتعدّلت", summary.updatedQuestions],
        ]
      : [
          ["مساعدين جدد اتضافوا", summary.addedHelpers],
          ["مساعدين مكررين متضافوش", summary.duplicateHelpers],
          ["مساعدين اتعدّلوا", summary.updatedHelpers],
        ]);

  return (
    <Modal title={cfg.title} onClose={onClose} width={440}>
      {summary ? (
        <div className="stack" style={{ gap: 14 }}>
          <span className="field-label">تم الاستيراد</span>
          <div className="stack" style={{ gap: 8 }}>
            {rows.map(([label, n]) => (
              <div key={label} className="row" style={{ justifyContent: "space-between" }}>
                <span className="subtitle">{label}</span>
                <strong className="transfer-count">{n}</strong>
              </div>
            ))}
          </div>
          <span className="field-hint">اللي عندك وملوش وجود في الملف فضل زي ما هو.</span>
          <div className="row" style={{ justifyContent: "center" }}>
            <button className="btn btn-primary" onClick={onClose}>
              تمام
            </button>
          </div>
        </div>
      ) : (
        <div className="stack" style={{ gap: 14 }}>
          <span className="field-hint">اختار تصدّر {cfg.noun} في ملف، أو تستورد {cfg.noun} من ملف.</span>
          <div className="transfer-choices">
            <button className="btn btn-secondary" disabled={busy} onClick={handleExport}>
              ⬇ تصدير
            </button>
            <button className="btn btn-secondary" disabled={busy} onClick={() => inputRef.current?.click()}>
              ⬆ استيراد
            </button>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: "none" }}
            onChange={handleFile}
          />
          {message && <p className="field-hint" style={{ textAlign: "center" }}>{message}</p>}
        </div>
      )}
    </Modal>
  );
}
