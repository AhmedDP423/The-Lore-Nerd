import React, { useState } from "react";
import { useGame } from "../../context/GameContext.jsx";
import { QUESTION_TYPES, QUESTION_TYPE_LABELS, QUESTION_DIFFICULTIES, QUESTION_DIFFICULTY_LABELS } from "../../data/constants.js";
import { createEmptyQuestion, createEmptyBonus } from "../../data/factories.js";
import { resolveImageSrc, deferDeleteImage } from "../../storage/imageCache.js";
import useImageSession from "./useImageSession.js";
import ImageUploadButton from "../ImageUploadButton.jsx";
import NumberStepper from "../NumberStepper.jsx";
import AppSegment from "../AppSegment.jsx";
import AppSwitch from "../AppSwitch.jsx";

const DEFAULT_HEADERS = {
  [QUESTION_TYPES.TEXT]: "أجب ما يلي:",
  [QUESTION_TYPES.MCQ]: "اختر الإجابة الصحيحة:",
  [QUESTION_TYPES.ORDERING]: "رتب ما يلي:",
};
const DEFAULT_HEADER_VALUES = Object.values(DEFAULT_HEADERS);

function ImageSlotEditor({ label, value, onUpload, onRemove }) {
  const handleUpload = async (ref) => {
    if (value) await deferDeleteImage(value);
    onUpload(ref);
  };
  const handleRemove = async () => {
    if (value) await deferDeleteImage(value);
    onRemove();
  };

  return (
    <div className="image-upload-slot">
      {value ? (
        <img className="preview" src={resolveImageSrc(value)} alt="" />
      ) : (
        <div className="preview empty">🖼</div>
      )}
      <div className="stack" style={{ gap: 6, flex: 1 }}>
        <span className="field-hint">{label}</span>
        <div className="row" style={{ gap: 8 }}>
          <ImageUploadButton
            label={value ? "تغيير" : "رفع"}
            className="btn btn-secondary btn-ghost"
            category="questions"
            existing={value}
            onUpload={handleUpload}
          />
          {value && (
            <button className="icon-btn delete" onClick={handleRemove} title="إزالة">
              ✕
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** صورة صغيرة اختيارية جنب كل اختيار MCQ أو عنصر ترتيب */
function MiniImagePicker({ value, onUpload, onRemove }) {
  const handleUpload = async (ref) => {
    if (value) await deferDeleteImage(value);
    onUpload(ref);
  };
  const handleRemove = async () => {
    if (value) await deferDeleteImage(value);
    onRemove();
  };

  return (
    <div className="row" style={{ gap: 4, flexShrink: 0 }}>
      {value ? (
        <>
          <img
            src={resolveImageSrc(value)}
            alt=""
            style={{ width: 34, height: 34, borderRadius: 6, objectFit: "cover" }}
          />
          <button className="icon-btn delete" onClick={handleRemove} title="إزالة الصورة">
            ✕
          </button>
        </>
      ) : (
        <ImageUploadButton
          aspect={1}
          label="📷"
          className="icon-btn edit"
          category="questions"
          onUpload={handleUpload}
        />
      )}
    </div>
  );
}

export default function AdminQuestionEditor({ region, questionId, go }) {
  const { actions } = useGame();
  const imgSession = useImageSession();
  const existing = questionId
    ? region.questionBank.find((q) => q.id === questionId)
    : null;

  const [draft, setDraft] = useState(() =>
    existing ? { ...existing } : createEmptyQuestion(QUESTION_TYPES.TEXT)
  );
  const [bonusEnabled, setBonusEnabled] = useState(Boolean(existing?.bonus));

  const update = (patch) => setDraft((d) => ({ ...d, ...patch }));

  const setType = (type) => {
    const shouldSwapHeader =
      !draft.header.trim() || DEFAULT_HEADER_VALUES.includes(draft.header);
    update({
      type,
      header: shouldSwapHeader ? DEFAULT_HEADERS[type] : draft.header,
    });
  };

  // ----- صور السؤال (نوع image) -----
  const updateImageAt = (idx, key, value) =>
    setDraft((d) => ({
      ...d,
      images: d.images.map((img, i) => (i === idx ? { ...img, [key]: value } : img)),
    }));
  const addImageSlot = () =>
    setDraft((d) => ({ ...d, images: [...(d.images || []), { before: null, after: null }] }));
  const removeImageSlot = (idx) => {
    const removed = draft.images[idx];
    if (removed?.before) deferDeleteImage(removed.before);
    if (removed?.after) deferDeleteImage(removed.after);
    setDraft((d) => ({ ...d, images: d.images.filter((_, i) => i !== idx) }));
  };

  // ----- صورة سؤال MCQ (قبل / بعد الصحيح / بعد الخطأ) -----
  const updateMcqImage = (patch) =>
    setDraft((d) => ({
      ...d,
      mcqImage: { before: null, afterCorrect: null, afterWrong: null, ...(d.mcqImage || {}), ...patch },
    }));

  const updateOrderingImage = (patch) =>
    setDraft((d) => ({
      ...d,
      orderingImage: { before: null, after: null, ...(d.orderingImage || {}), ...patch },
    }));

  // ----- اختيارات MCQ (نص + صورة اختيارية) -----
  const updateChoice = (idx, patch) =>
    setDraft((d) => ({
      ...d,
      choices: d.choices.map((c, i) => (i === idx ? { ...c, ...patch } : c)),
    }));
  const addChoice = () =>
    setDraft((d) => ({ ...d, choices: [...d.choices, { text: "", image: null }] }));
  const removeChoice = (idx) => {
    const removed = draft.choices[idx];
    if (removed?.image) deferDeleteImage(removed.image);
    setDraft((d) => ({ ...d, choices: d.choices.filter((_, i) => i !== idx) }));
  };

  // ----- عناصر الترتيب (نص + صورة اختيارية) -----
  const updateItem = (idx, patch) =>
    setDraft((d) => ({
      ...d,
      items: d.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    }));
  const addItem = () =>
    setDraft((d) => ({ ...d, items: [...d.items, { text: "", image: null }] }));
  const removeItem = (idx) => {
    const removed = draft.items[idx];
    if (removed?.image) deferDeleteImage(removed.image);
    setDraft((d) => ({ ...d, items: d.items.filter((_, i) => i !== idx) }));
  };

  // ----- بونص -----
  const toggleBonus = () => {
    if (bonusEnabled) {
      if (draft.bonus?.image) deferDeleteImage(draft.bonus.image);
      if (draft.bonus?.imageAfter) deferDeleteImage(draft.bonus.imageAfter);
      setBonusEnabled(false);
      update({ bonus: null });
    } else {
      setBonusEnabled(true);
      update({ bonus: createEmptyBonus() });
    }
  };
  const updateBonus = (patch) =>
    setDraft((d) => ({ ...d, bonus: { ...d.bonus, ...patch } }));

  const handleSave = () => {
    if (!draft.questionText.trim()) {
      alert("لازم تكتب نص السؤال قبل الحفظ.");
      return;
    }
    if (!draft.hint.trim()) {
      alert("لازم تكتب التلميحة قبل الحفظ (بقت حقل إجباري).");
      return;
    }
    if (draft.type === QUESTION_TYPES.TEXT && !draft.answerText.trim()) {
      alert("لازم تكتب الإجابة قبل الحفظ.");
      return;
    }
    if (draft.type === QUESTION_TYPES.MCQ && draft.choices.some((c) => !c.text.trim())) {
      alert("لازم تملأ كل الاختيارات الأربعة.");
      return;
    }
    if (
      draft.type === QUESTION_TYPES.ORDERING &&
      draft.items.filter((i) => i.text.trim()).length < 2
    ) {
      alert("لازم عنصرين على الأقل لترتيب الأحداث.");
      return;
    }

    imgSession.commit();
    if (existing) {
      actions.updateQuestion(region.id, draft.id, draft);
    } else {
      actions.addQuestion(region.id, draft);
    }
    go("questions", { regionId: region.id });
  };

  return (
    <div className="stack">
      <div className="admin-toolbar">
        <h3 className="title-md" style={{ fontSize: "1.1rem" }}>
          {existing ? "تعديل سؤال" : "سؤال جديد"} — {region.name}
        </h3>
      </div>

      {/* نوع السؤال */}
      <div className="field-group">
        <span className="field-label">نوع السؤال</span>
        <AppSegment
          ariaLabel="نوع السؤال"
          items={Object.values(QUESTION_TYPES).map((t) => ({ value: t, label: QUESTION_TYPE_LABELS[t] }))}
          value={draft.type}
          onChange={(t) => setType(t)}
        />
      </div>

      {/* درجة الصعوبة — تُستخدم لفلترة أسئلة الجلسة حسب إعداد الصعوبة */}
      <div className="field-group">
        <span className="field-label">درجة الصعوبة</span>
        <AppSegment
          ariaLabel="درجة الصعوبة"
          items={Object.values(QUESTION_DIFFICULTIES).map((d) => ({ value: d, label: QUESTION_DIFFICULTY_LABELS[d] }))}
          value={draft.difficulty || "medium"}
          onChange={(d) => update({ difficulty: d })}
        />
      </div>

      <div className="field-row" style={{ alignItems: "flex-end" }}>
        <div className="field-group">
          <span className="field-label">رأس السؤال</span>
          <input
            className="field-input"
            value={draft.header}
            onChange={(e) => update({ header: e.target.value })}
            placeholder="أجب ما يلي:"
          />
        </div>
        <div className="field-group" style={{ maxWidth: 160 }}>
          <span className="field-label">النقاط</span>
          <NumberStepper
            value={draft.points}
            onChange={(v) => update({ points: v })}
          />
        </div>
      </div>

      <div className="field-group">
        <span className="field-label required-field">نص السؤال</span>
        <textarea
          className="field-textarea"
          value={draft.questionText}
          onChange={(e) => update({ questionText: e.target.value })}
        />
      </div>

      {draft.type !== QUESTION_TYPES.MCQ && draft.type !== QUESTION_TYPES.ORDERING && (
        <div className="field-group">
          <span className="field-label required-field">الإجابة</span>
          <textarea
            className="field-textarea"
            value={draft.answerText}
            onChange={(e) => update({ answerText: e.target.value })}
          />
        </div>
      )}

      <div className="field-group">
        <span className="field-label">توضيح إضافي (اختياري)</span>
        <textarea
          className="field-textarea"
          style={{ minHeight: 50 }}
          value={draft.explanation}
          onChange={(e) => update({ explanation: e.target.value })}
        />
      </div>

      <div className="field-group">
        <span className="field-label required-field">تلميحة</span>
        <input
          className="field-input"
          value={draft.hint}
          onChange={(e) => update({ hint: e.target.value })}
        />
      </div>

      {/* ----- الصور والبونص (اختياري، متاحة الآن كحقول ضمن السؤال النصي) ----- */}
      {draft.type === QUESTION_TYPES.TEXT && (
        <div className="panel stack" style={{ padding: 16 }}>
          <span className="field-label">الصور (اختياري)</span>
          {draft.images.map((img, idx) => (
            <div key={idx} className="field-row" style={{ alignItems: "flex-start" }}>
              <ImageSlotEditor
                label="قبل الإجابة"
                value={img.before}
                onUpload={(url) => updateImageAt(idx, "before", url)}
                onRemove={() => updateImageAt(idx, "before", null)}
              />
              <ImageSlotEditor
                label="بعد الإجابة (اختياري)"
                value={img.after}
                onUpload={(url) => updateImageAt(idx, "after", url)}
                onRemove={() => updateImageAt(idx, "after", null)}
              />
              <button className="icon-btn delete" onClick={() => removeImageSlot(idx)}>
                ✕
              </button>
            </div>
          ))}
          <button className="btn btn-secondary btn-ghost" onClick={addImageSlot}>
            + إضافة صورة
          </button>

          <hr style={{ border: "none", borderTop: "1px solid var(--border-soft)", margin: "10px 0" }} />

          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="field-label">سؤال بونص (اختياري)</span>
            <AppSwitch
              checked={bonusEnabled}
              onChange={toggleBonus}
              ariaLabel="تفعيل البونص"
            />
          </div>
          {bonusEnabled && draft.bonus && (
            <div className="stack">
              <textarea
                className="field-textarea"
                placeholder="نص سؤال البونص"
                value={draft.bonus.questionText}
                onChange={(e) => updateBonus({ questionText: e.target.value })}
              />
              <textarea
                className="field-textarea"
                placeholder="إجابة البونص"
                value={draft.bonus.answerText}
                onChange={(e) => updateBonus({ answerText: e.target.value })}
              />
              <div className="field-row" style={{ alignItems: "flex-end" }}>
                <ImageSlotEditor
                  label="صورة البونص قبل الإجابة (اختياري)"
                  value={draft.bonus.image}
                  onUpload={(url) => updateBonus({ image: url })}
                  onRemove={() => updateBonus({ image: null })}
                />
                <ImageSlotEditor
                  label="صورة البونص بعد الإجابة (اختياري)"
                  value={draft.bonus.imageAfter}
                  onUpload={(url) => updateBonus({ imageAfter: url })}
                  onRemove={() => updateBonus({ imageAfter: null })}
                />
                <div className="field-group" style={{ maxWidth: 160 }}>
                  <span className="field-label">نقاط البونص</span>
                  <NumberStepper
                    value={draft.bonus.points}
                    onChange={(v) => updateBonus({ points: v })}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ----- صورة سؤال الاختيار من متعدد (اختياري) ----- */}
      {draft.type === QUESTION_TYPES.MCQ && (
        <div className="panel stack" style={{ padding: 16 }}>
          <span className="field-label">صورة السؤال (اختياري)</span>
          <span className="field-hint">
            كل الصور اختيارية: لو مفيش صورة «بعد الإجابة» بتفضل صورة «قبل الإجابة» ظاهرة.
          </span>
          <div className="field-row" style={{ alignItems: "flex-start" }}>
            <ImageSlotEditor
              label="قبل اختيار الإجابة"
              value={draft.mcqImage?.before}
              onUpload={(url) => updateMcqImage({ before: url })}
              onRemove={() => updateMcqImage({ before: null })}
            />
            <ImageSlotEditor
              label="بعد اختيار الإجابة الصحيحة"
              value={draft.mcqImage?.afterCorrect}
              onUpload={(url) => updateMcqImage({ afterCorrect: url })}
              onRemove={() => updateMcqImage({ afterCorrect: null })}
            />
            <ImageSlotEditor
              label="بعد اختيار أي إجابة خاطئة"
              value={draft.mcqImage?.afterWrong}
              onUpload={(url) => updateMcqImage({ afterWrong: url })}
              onRemove={() => updateMcqImage({ afterWrong: null })}
            />
          </div>
        </div>
      )}

      {/* ----- خاص بنوع MCQ ----- */}
      {draft.type === QUESTION_TYPES.MCQ && (
        <div className="panel stack" style={{ padding: 16 }}>
          <span className="field-label">الاختيارات (الأول دايمًا هو الصحيح)</span>
          <span className="field-hint">ممكن تضيف صورة اختيارية جنب أي اختيار، وتتحكم في عدد الاختيارات بحرية</span>
          {draft.choices.map((c, idx) => (
            <div key={idx} className="repeatable-row">
              <MiniImagePicker
                value={c.image}
                onUpload={(url) => updateChoice(idx, { image: url })}
                onRemove={() => updateChoice(idx, { image: null })}
              />
              <input
                className="field-input"
                value={c.text}
                placeholder={`اختيار ${idx + 1}`}
                onChange={(e) => updateChoice(idx, { text: e.target.value })}
              />
              {idx === 0 && <span className="correct-tag">✓ الصحيح</span>}
              {draft.choices.length > 2 && (
                <button className="icon-btn delete" onClick={() => removeChoice(idx)}>
                  ✕
                </button>
              )}
            </div>
          ))}
          <button className="btn btn-secondary btn-ghost" onClick={addChoice}>
            + إضافة اختيار
          </button>
        </div>
      )}

      {/* ----- صورة سؤال الترتيب (اختياري) ----- */}
      {draft.type === QUESTION_TYPES.ORDERING && (
        <div className="panel stack" style={{ padding: 16 }}>
          <span className="field-label">صورة السؤال (اختياري)</span>
          <span className="field-hint">
            لو مفيش صورة «بعد الإجابة» بتفضل صورة «قبل الإجابة» ظاهرة.
          </span>
          <div className="field-row" style={{ alignItems: "flex-start" }}>
            <ImageSlotEditor
              label="قبل الإجابة"
              value={draft.orderingImage?.before}
              onUpload={(url) => updateOrderingImage({ before: url })}
              onRemove={() => updateOrderingImage({ before: null })}
            />
            <ImageSlotEditor
              label="بعد الإجابة (بعد «انتهيت من الترتيب»)"
              value={draft.orderingImage?.after}
              onUpload={(url) => updateOrderingImage({ after: url })}
              onRemove={() => updateOrderingImage({ after: null })}
            />
          </div>
        </div>
      )}

      {/* ----- خاص بنوع الترتيب ----- */}
      {draft.type === QUESTION_TYPES.ORDERING && (
        <div className="panel stack" style={{ padding: 16 }}>
          <span className="field-label">العناصر بترتيبها الصحيح</span>
          <span className="field-hint">ممكن تضيف صورة اختيارية جنب أي عنصر</span>
          {draft.items.map((it, idx) => (
            <div key={idx} className="repeatable-row">
              <span className="ordering-index">{idx + 1}</span>
              <MiniImagePicker
                value={it.image}
                onUpload={(url) => updateItem(idx, { image: url })}
                onRemove={() => updateItem(idx, { image: null })}
              />
              <input
                className="field-input"
                value={it.text}
                placeholder={`العنصر ${idx + 1}`}
                onChange={(e) => updateItem(idx, { text: e.target.value })}
              />
              {draft.items.length > 2 && (
                <button className="icon-btn delete" onClick={() => removeItem(idx)}>
                  ✕
                </button>
              )}
            </div>
          ))}
          <button className="btn btn-secondary btn-ghost" onClick={addItem}>
            + إضافة عنصر
          </button>
        </div>
      )}

      <div className="row">
        <button className="btn btn-primary" onClick={handleSave}>
          حفظ
        </button>
        <button
          className="btn btn-secondary"
          onClick={() => go("questions", { regionId: region.id })}
        >
          إلغاء
        </button>
      </div>
    </div>
  );
}
