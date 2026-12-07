import React, { useState } from "react";
import Modal from "../Modal.jsx";
import { useGame } from "../../context/GameContext.jsx";
import { exportToAppFiles, createDevWriter, createFolderWriter } from "../../storage/exportToFiles.js";
import { replaceCropRects, deleteStoredImage, prepareCrops } from "../../storage/imageCache.js";

/**
 * تصدير كل حاجة لملفات التطبيق: كل الصور (أسئلة، مساعدين، أيقونات اللاعبين، الخرائط...)
 * بتتكتب في public/user-images بأسماء مبنية على محتواها (يعني مفيش تكرار)، والبيانات في
 * public/content (ملفات مقسّمة)، وأي صور مش مستخدمة بتتمسح.
 */
export default function ExportToFilesModal({ onClose }) {
  const { state, actions } = useGame();
  const [stage, setStage] = useState("intro"); // intro | running | done | error
  const [progress, setProgress] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const run = async () => {
    setStage("running");
    setProgress("تجهيز…");
    try {
      // 1) سيرفر التطوير (start.bat) من غير نوافذ، وإلا 2) اختيار فولدر المشروع
      let writer = await createDevWriter();
      if (!writer) writer = await createFolderWriter();

      const out = await exportToAppFiles(state, writer, setProgress);

      if (writer.kind === "dev") {
        // التطبيق شغال من نفس الملفات، فنحوّل بياناتنا لمسارات الملفات الجديدة
        replaceCropRects(out.rectsOut);
        await prepareCrops(out.newState);
        actions.replaceAll(out.newState);
        for (const ref of out.movedIdbRefs) await deleteStoredImage(ref);
      }
      setResult({ ...out.report, mode: writer.kind });
      setStage("done");
    } catch (err) {
      if (err?.name === "AbortError") {
        setStage("intro");
        return;
      }
      setError(err?.message || String(err));
      setStage("error");
    }
  };

  return (
    <Modal title="تصدير إلى ملفات التطبيق" onClose={onClose} width={560}>
      {stage === "intro" && (
        <div className="stack" style={{ gap: 14 }}>
          <p className="subtitle">
            هيجمع كل الصور المحفوظة عندك (صور الأسئلة والمساعدين وأيقونات اللاعبين والخرائط…) سواء
            في المتصفح أو في الملفات، ويكتبها في <b>public/user-images</b>، ويكتب كل البيانات في{" "}
            <b>public/content</b> (ملفات مقسّمة: أسئلة كل منطقة، مساعدين، إعدادات، أيقونات...).
          </p>
          <ul className="field-hint" style={{ margin: 0, paddingInlineStart: 18 }}>
            <li>الصور المتطابقة بتتحفظ مرة واحدة بس (مفيش تكرار)، وإعادة التصدير آمنة.</li>
            <li>الصور اللي مفيش أي عنصر مستخدمها بتتمسح من الفولدر.</li>
            <li>لو شغّلت التطبيق من start.bat بيكتب لوحده، وإلا هيطلب منك تختار فولدر المشروع.</li>
          </ul>
          <div className="row" style={{ justifyContent: "center" }}>
            <button className="btn btn-primary" onClick={run}>ابدأ التصدير</button>
            <button className="btn btn-secondary" onClick={onClose}>إلغاء</button>
          </div>
        </div>
      )}

      {stage === "running" && <p className="subtitle" style={{ textAlign: "center" }}>{progress}</p>}

      {stage === "error" && (
        <div className="stack" style={{ gap: 12 }}>
          <p className="admin-error">{error}</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <button className="btn btn-secondary" onClick={() => setStage("intro")}>رجوع</button>
          </div>
        </div>
      )}

      {stage === "done" && result && (
        <div className="stack" style={{ gap: 12 }}>
          <span className="field-label">تم التصدير ✅</span>
          {[
            ["صور اتلاقت في البيانات", result.found],
            ["ملفات صور فريدة في الفولدر", result.files],
            ["صور متطابقة اتدمجت (من غير تكرار)", result.duplicatesMerged],
            ["صور قديمة (مقصوصة + أصل) اتحوّلت لأصل + بيانات قص", result.legacyConverted || 0],
            ["ملفات جديدة اتكتبت", result.written],
            ["ملفات غير مستخدمة اتمسحت", result.removedOrphans],
            ["حجم ملف البيانات (KB)", result.seedKB],
          ].map(([label, n]) => (
            <div key={label} className="row" style={{ justifyContent: "space-between" }}>
              <span className="subtitle">{label}</span>
              <strong className="transfer-count">{n}</strong>
            </div>
          ))}

          {result.missing.length > 0 ? (
            <div className="stack" style={{ gap: 6 }}>
              <span className="field-label" style={{ color: "var(--negative)" }}>
                صور ناقصة ({result.missing.length}) — مش موجودة في المتصفح ده ولا في الملفات، لازم تتعاد رفعها:
              </span>
              <ul className="field-hint" style={{ margin: 0, paddingInlineStart: 18, maxHeight: 160, overflowY: "auto" }}>
                {result.missing.slice(0, 40).map((m) => (
                  <li key={m.ref}>{m.where}</li>
                ))}
              </ul>
            </div>
          ) : (
            <span className="field-hint">كل الصور موجودة ومتحفوظة ✅</span>
          )}

          <span className="field-hint">
            {result.mode === "dev"
              ? "دلوقتي ارفع التغييرات على GitHub (git add . ثم commit ثم push)."
              : "الملفات اتكتبت في فولدر المشروع. ارفعها على GitHub (git add . ثم commit ثم push)."}
          </span>
          <div className="row" style={{ justifyContent: "center" }}>
            <button className="btn btn-primary" onClick={onClose}>تمام</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
