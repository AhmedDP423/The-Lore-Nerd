import React, { useState } from "react";
import { useGame } from "../../context/GameContext.jsx";
import {
  createEmptyHelper,
  createEmptyHelperChoice,
  createEmptyHelperEffect,
} from "../../data/factories.js";
import { getHelperScopeOptions, RUNETERRA_ID } from "../../data/regions.js";
import { STATUS_EFFECTS_META } from "../../data/constants.js";
import { resolveImageSrc, deleteStoredImage, deferDeleteImage, duplicateStoredImage } from "../../storage/imageCache.js";
import useImageSession from "./useImageSession.js";
import ImageUploadButton from "../ImageUploadButton.jsx";
import NumberStepper from "../NumberStepper.jsx";
import AppSegment from "../AppSegment.jsx";
import AppSelect from "../AppSelect.jsx";
import AppSwitch from "../AppSwitch.jsx";
import ThumbImage from "../ThumbImage.jsx";

/**
 * قائمة منسدلة لاختيار المناطق اللي تظهر فيها الشخصية — تعدد اختيار حقيقي
 * بنفس تصميم GlideSelect (القائمة بتفضل مفتوحة لحد ما تضغط برّاها).
 */
function RegionMultiSelectDropdown({ options, selected, onToggle }) {
  let label = "اختر المناطق...";
  if (selected.includes(RUNETERRA_ID)) {
    label = "🌍 كل المناطق (رونتيرا)";
  } else if (selected.length === 1) {
    label = options.find((o) => o.id === selected[0])?.name || label;
  } else if (selected.length > 1) {
    label = `${selected.length} مناطق مُختارة`;
  }

  return (
    <AppSelect
      multiple
      ariaLabel="المناطق اللي تظهر فيها الشخصية"
      options={options.map((o) => ({ value: o.id, label: o.name }))}
      selectedValues={selected}
      onToggle={(id) => onToggle(id)}
      triggerLabel={label}
    />
  );
}

const KIND_LABELS = {
  none: "بدون تأثير برمجي (نص فقط)",
  points: "تعديل نقاط اللاعب",
  snowball: "تعديل نقاط السؤال",
  freeze: "تجميد ❄ (مش هيقدر يجاوب)",
  stun: "صاعقة ⚡ (ايقاف المساعدات)",
  sleep: "نوم 💤 (تخطي الدور)",
  shield: "حماية 🛡 (منع خصم النقاط)",
  charm: "رابط 🔗 (ربط لاعبين ببعض)",
  revealHint: "كشف تلميحة مجانية",
  revealAnswer: "كشف الإجابة الصحيحة",
  swapQuestion: "استبدال السؤال فورًا",
  zonya: "زونيا ⏳ (إيقاف المؤقت)",
  ghost: "جوست 🏃 (المؤقت أسرع)",
  exhaust: "إرهاق 🥱 (المؤقت أبطأ)",
  timeAdjust: "تلاعب بالوقت ⏱ (زيادة/نقص ثواني)",
};

/** نص مختصر يوضح وضع كل تأثير — نفس النص اللي بيظهر كـtooltip فعليًا وقت
 * اللعب، عشان الأدمن يعرف بالظبط هيعمل إيه من غير ما يجرّبه الأول. */
const KIND_DESCRIPTIONS = {
  none: "",
  points: "يضيف أو يخصم نقاط فورًا من المستهدف.",
  freeze: STATUS_EFFECTS_META.freeze.tooltip,
  stun: STATUS_EFFECTS_META.stun.tooltip,
  sleep: STATUS_EFFECTS_META.sleep.tooltip,
  shield: STATUS_EFFECTS_META.shield.tooltip,
  snowball: "بيغيّر نقاط السؤال لقيمة تحددها (الحالي أو القادم حسب المستهدف).",
  charm: "بيعمل رابط 🔗 بين اللاعب الحالي (صاحب الرابط) واللاعبين المختارين — علامة بصرية بس. الرابط على كل لاعب مربوط بينتهي لما دوره هو يخلص.",
  revealHint: "يظهر التلميحة مجانًا بدون استهلاك مساعدة.",
  revealAnswer: "يكشف إجابة السؤال الحالي فورًا.",
  swapQuestion: "يستبدل السؤال الحالي بسؤال عشوائي آخر من نفس المنطقة.",
  zonya: STATUS_EFFECTS_META.zonya.tooltip,
  ghost: STATUS_EFFECTS_META.ghost.tooltip,
  exhaust: STATUS_EFFECTS_META.exhaust.tooltip,
  timeAdjust: "يزوّد أو ينقّص ثواني من الوقت الحالي في المؤقت (سواء بدأ العد أو لسه). لو المستهدف مش صاحب الدور، التعديل بيتطبّق على مؤقت سؤاله القادم.",
};

const SCOPE_LABELS = {
  self: "المتسابق الحالي (نفسه)",
  all: "كل المتسابقين بالتساوي",
  target: "متسابق يتم اختياره وقت اللعب",
};

function scopeOptionsFor(kind) {
  if (kind === "points") return ["self", "all", "target"];
  if (kind === "freeze") return ["self", "target"];
  if (kind === "stun") return ["self", "all", "target"];
  if (kind === "sleep") return ["self", "target"];
  if (kind === "shield") return ["self", "target", "all"];
  if (kind === "snowball") return ["self", "target", "all"];
  if (kind === "charm") return ["target"];
  if (["zonya", "ghost", "exhaust", "timeAdjust"].includes(kind)) return ["self", "target", "all"];
  return [];
}

function EffectEditor({ effect, onChange }) {
  const scopeOptions = scopeOptionsFor(effect.kind);

  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="field-group">
        <span className="field-label">نوع التأثير الفوري</span>
        <AppSelect
          ariaLabel="نوع التأثير الفوري"
          options={Object.entries(KIND_LABELS).map(([k, label]) => ({ value: k, label }))}
          value={effect.kind}
          onChange={(kind) => {
            const newScopes = scopeOptionsFor(kind);
            onChange({
              kind,
              scope: newScopes.includes(effect.scope) ? effect.scope : newScopes[0] || "self",
            });
          }}
        />
        {KIND_DESCRIPTIONS[effect.kind] && (
          <span className="field-hint">{KIND_DESCRIPTIONS[effect.kind]}</span>
        )}
      </div>

      {scopeOptions.length > 0 && (
        <div className="field-group">
          <span className="field-label">على مين يتطبّق؟</span>
          <AppSelect
            ariaLabel="على مين يتطبّق؟"
            options={scopeOptions.map((sc) => ({ value: sc, label: SCOPE_LABELS[sc] }))}
            value={effect.scope}
            onChange={(sc) => onChange({ scope: sc })}
          />
        </div>
      )}

      {effect.scope === "all" && (
        <label className="effect-checkbox">
          <input
            type="checkbox"
            checked={effect.includeSelfInAll ?? true}
            onChange={(e) => onChange({ includeSelfInAll: e.target.checked })}
          />
          يشمل اللاعب الحالي أيضاً
        </label>
      )}

      {effect.kind === "points" && (
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="field-label">قيمة النقاط (+/-)</span>
          <NumberStepper
            value={effect.pointsDelta}
            onChange={(v) => onChange({ pointsDelta: v })}
          />
        </div>
      )}

      {effect.kind === "timeAdjust" && (
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="field-label">الزيادة/النقصان بالثواني (+/-)</span>
          <NumberStepper
            value={effect.timeDelta || 0}
            min={-300}
            max={300}
            step={5}
            onChange={(v) => onChange({ timeDelta: v })}
          />
        </div>
      )}

      {(effect.kind === "freeze" ||
        effect.kind === "stun" ||
        effect.kind === "sleep" ||
        effect.kind === "zonya" ||
        effect.kind === "ghost" ||
        effect.kind === "exhaust" ||
        effect.kind === "charm") && (
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="field-label">
            {effect.kind === "sleep"
              ? "عدد الأدوار اللي يفضل فيها اللاعب نايم (يتخطاها تلقائيًا)"
              : effect.kind === "charm"
              ? "عدد أدوار كل لاعب مربوط يفضل فيها الرابط فعّال (بينتهي لما دوره يخلص)"
              : ["zonya", "ghost", "exhaust"].includes(effect.kind)
              ? "عدد الأسئلة اللي يفضل فيها التأثير على مؤقت اللاعب (1 = سؤال واحد بس)"
              : "عدد أدوار المتسابق اللي يفضل فيها التأثير فعّال"}
          </span>
          <NumberStepper
            value={effect.turnsDuration || 1}
            min={1}
            onChange={(v) => onChange({ turnsDuration: Math.max(1, v) })}
          />
        </div>
      )}

      {effect.scope === "target" &&
        ["points", "freeze", "stun", "sleep", "shield", "snowball", "charm", "zonya", "ghost", "exhaust", "timeAdjust"].includes(
          effect.kind
        ) && (
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="field-label">عدد اللاعبين اللي هيتم اختيارهم كهدف</span>
            <NumberStepper
              value={effect.targetCount || 1}
              min={1}
              onChange={(v) => onChange({ targetCount: Math.max(1, v) })}
            />
          </div>
        )}

      {effect.kind === "shield" && (
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="field-label">عدد الأسئلة اللي تفضل فيها الحماية فعّالة</span>
          <NumberStepper
            value={effect.shieldQuestions || 1}
            min={1}
            onChange={(v) => onChange({ shieldQuestions: Math.max(1, v) })}
          />
        </div>
      )}

      {["freeze", "stun", "sleep", "zonya", "ghost", "exhaust", "shield"].includes(effect.kind) &&
        (effect.scope === "self" || effect.scope === "all") && (
          <div className="stack" style={{ gap: 2 }}>
            <label className="effect-checkbox">
              <input
                type="checkbox"
                checked={effect.countCurrent !== false}
                onChange={(e) => onChange({ countCurrent: e.target.checked })}
              />
              الدور (السؤال) الحالي يحتسب ضمن مدة التأثير
            </label>
            <span className="field-hint">
              {effect.countCurrent !== false
                ? "مفعل: المدة بتبدأ تتحسب من السؤال الحالي."
                : "مقفول: المدة بتبدأ من السؤال التالي، والحالي مش بيتحسب."}
            </span>
          </div>
        )}

      {effect.kind === "snowball" && (
        <div className="stack" style={{ gap: 4 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="field-label">النقاط الجديدة للسؤال</span>
            <NumberStepper
              value={effect.snowballValue ?? 0}
              onChange={(v) => onChange({ snowballValue: v })}
            />
          </div>
          <span className="field-hint">
            {effect.scope === "self" &&
              "هتتعدّل نقاط السؤال المعروض دلوقتي فورًا للمتسابق الحالي."}
            {effect.scope === "target" &&
              "هتتعدّل نقاط السؤال القادم للمتسابق (اللاعبين) المُختارين."}
            {effect.scope === "all" &&
              "هتتطبّق فورًا على المتسابق الحالي، وعلى الأسئلة القادمة لباقي اللاعبين."}
          </span>
        </div>
      )}
    </div>
  );
}

function ChoiceCard({ choice, index, onUpdate, onRemove, canRemove }) {
  const handleImageUpload = async (ref) => {
    if (choice.image) deferDeleteImage(choice.image);
    onUpdate({ image: ref });
  };

  return (
    <div className="panel stack" style={{ padding: 14, gap: 10 }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="field-label">خيار {index + 1}</span>
        {canRemove && (
          <button className="icon-btn delete" onClick={onRemove}>
            🗑
          </button>
        )}
      </div>
      <div className="row" style={{ alignItems: "flex-start", gap: 10 }}>
        <div className="image-upload-slot" style={{ flex: "0 0 auto" }}>
          {choice.image ? (
            <ThumbImage className="preview" src={choice.image} />
          ) : (
            <div className="preview empty">🖼</div>
          )}
          <ImageUploadButton
            label={choice.image ? "تغيير" : "صورة"}
            className="btn btn-secondary btn-ghost"
            category="helpers"
            existing={choice.image}
            onUpload={handleImageUpload}
          />
          {choice.image && (
            <button
              className="icon-btn delete"
              title="حذف الصورة"
              onClick={async () => {
                deferDeleteImage(choice.image);
                onUpdate({ image: null });
              }}
            >
              ✕
            </button>
          )}
        </div>
        <input
          className="field-input"
          style={{ flex: 1 }}
          placeholder="نص زرار الخيار (افتراضي: حسناً)"
          value={choice.text}
          onChange={(e) => onUpdate({ text: e.target.value })}
        />
      </div>
      <textarea
        className="field-textarea"
        style={{ minHeight: 50 }}
        placeholder="الرد التالي اللي تتحول له الفقاعة فور الضغط على الزرار ده"
        value={choice.replyText}
        onChange={(e) => onUpdate({ replyText: e.target.value })}
      />
      <EffectEditor
        effect={choice.effect}
        onChange={(patch) => onUpdate({ effect: { ...choice.effect, ...patch } })}
      />

      <div className="stack" style={{ gap: 10 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="stack" style={{ gap: 2 }}>
            <span className="field-label">📌 شخصية ثابتة</span>
            <span className="field-hint">
              {choice.pinned
                ? "مفعل: فقاعة الشخصية هتفضل ظاهرة في أدوار نفس اللاعب لعدد معين من الادوار"
                : "مقفول: فقاعة الشخصية بتختفي بعد الاختيار"}
            </span>
          </div>
          <AppSwitch
            checked={Boolean(choice.pinned)}
            onChange={() => onUpdate({ pinned: !choice.pinned })}
            ariaLabel="تفعيل / إيقاف"
          />
        </div>

        {choice.pinned && (
          <div className="stack" style={{ gap: 10 }}>
            <AppSegment
              ariaLabel="مدة بقاء الفقاعة"
              size="md"
              items={[
                { value: "turns", label: "لعدد أدوار محدد" },
                { value: "untilLeaveRegion", label: "لحد ما نخرج من المنطقة" },
              ]}
              value={choice.pinnedDurationType || "turns"}
              onChange={(v) => onUpdate({ pinnedDurationType: v })}
            />
            {(choice.pinnedDurationType || "turns") === "turns" && (
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="field-label">عدد الادوار اللي تفضل فيها الفقاعة ظاهرة (السؤال الحالي محسوب)</span>
                <NumberStepper
                  value={choice.pinnedTurns || 1}
                  min={1}
                  onChange={(v) => onUpdate({ pinnedTurns: Math.max(1, v) })}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {(choice.extraEffects || []).map((fx, i) => (
        <div key={i} className="panel stack extra-effect-box" style={{ padding: 12, gap: 8 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="field-label">تأثير إضافي {i + 1}</span>
            <button
              className="icon-btn delete"
              title="حذف التأثير الإضافي"
              onClick={() => onUpdate({ extraEffects: choice.extraEffects.filter((_, j) => j !== i) })}
            >
              🗑
            </button>
          </div>
          <EffectEditor
            effect={fx}
            onChange={(patch) =>
              onUpdate({
                extraEffects: choice.extraEffects.map((e, j) => (j === i ? { ...e, ...patch } : e)),
              })
            }
          />
        </div>
      ))}

      <button
        className="btn btn-secondary btn-ghost add-effect-btn"
        title="إضافة تأثير آخر لنفس الاختيار"
        aria-label="إضافة تأثير إضافي"
        onClick={() =>
          onUpdate({ extraEffects: [...(choice.extraEffects || []), createEmptyHelperEffect()] })
        }
      >
        +
      </button>
    </div>
  );
}

function HelperForm({ initial, onCancel, onSave }) {
  const imgSession = useImageSession();
  const [draft, setDraft] = useState(initial);
  const update = (patch) => setDraft((d) => ({ ...d, ...patch }));

  const toggleRegion = (id) => {
    setDraft((d) => {
      const has = d.regionIds.includes(id);
      return {
        ...d,
        regionIds: has
          ? d.regionIds.filter((r) => r !== id)
          : [...d.regionIds, id],
      };
    });
  };

  const addChoice = () => update({ choices: [...draft.choices, createEmptyHelperChoice("")] });
  const updateChoice = (idx, patch) =>
    setDraft((d) => ({
      ...d,
      choices: d.choices.map((c, i) => (i === idx ? { ...c, ...patch } : c)),
    }));
  const removeChoice = (idx) => {
    const removed = draft.choices[idx];
    if (removed?.image) deferDeleteImage(removed.image);
    setDraft((d) => ({ ...d, choices: d.choices.filter((_, i) => i !== idx) }));
  };

  const handleSave = () => {
    if (!draft.name.trim()) {
      alert("لازم تكتب اسم للشخصية.");
      return;
    }
    if (draft.regionIds.length === 0) {
      alert("لازم تحدد منطقة واحدة على الأقل تظهر فيها الشخصية دي.");
      return;
    }
    if (draft.choices.length === 0) {
      alert("لازم يكون فيه خيار واحد على الأقل (حتى لو 'حسناً' بس).");
      return;
    }
    imgSession.commit();
    onSave(draft);
  };

  return (
    <div className="panel stack" style={{ padding: 16 }}>
      <div className="field-group">
        <span className="field-label required-field">اسم الشخصية</span>
        <input
          className="field-input"
          value={draft.name}
          onChange={(e) => update({ name: e.target.value })}
          placeholder="اسم الشخصية"
        />
      </div>

      <div className="helper-meta-grid">
        <div className="field-group helper-meta-image">
          <span className="field-label">صورة الشخصية</span>
          <div className="helper-image-box">
            {draft.image ? (
              <ThumbImage className="preview" src={draft.image} size={240} />
            ) : (
              <div className="preview empty">🖼</div>
            )}
            <div className="row" style={{ gap: 6, justifyContent: "center" }}>
              <ImageUploadButton
                label={draft.image ? "تغيير" : "رفع صورة"}
                category="helpers"
                existing={draft.image}
                onUpload={async (ref) => {
                  if (draft.image) deferDeleteImage(draft.image);
                  update({ image: ref });
                }}
              />
              {draft.image && (
                <button
                  className="icon-btn delete"
                  title="حذف الصورة"
                  onClick={async () => {
                    deferDeleteImage(draft.image);
                    update({ image: null });
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="field-group helper-meta-regions">
          <span className="field-label required-field">تظهر في المناطق التالية</span>
          <RegionMultiSelectDropdown
            options={getHelperScopeOptions()}
            selected={draft.regionIds}
            onToggle={toggleRegion}
          />
        </div>

        <div className="field-group helper-meta-checks">
          <span className="field-label">مناسب لمود</span>
          <label className="effect-checkbox">
            <input
              type="checkbox"
              checked={draft.aramOk !== false}
              onChange={(e) => update({ aramOk: e.target.checked })}
            />
            مناسب لمود ارام
          </label>
          <label className="effect-checkbox">
            <input
              type="checkbox"
              checked={draft.runeterraOk !== false}
              onChange={(e) => update({ runeterraOk: e.target.checked })}
            />
            مناسب لرونتيرا
          </label>
        </div>
      </div>

      <div className="field-group">
        <span className="field-label">
          النص الحواري الأساسي (يظهر بعد ما اللاعب يوافق على المساعدة)
        </span>
        <textarea
          className="field-textarea"
          value={draft.dialogue}
          onChange={(e) => update({ dialogue: e.target.value })}
          placeholder="مثال: هأساعدك بس تحمل المسؤولية لو غلط..."
        />
      </div>

      <hr style={{ border: "none", borderTop: "1px solid var(--border-soft)" }} />

      <span className="field-label">
        خيارات الرد (زرار واحد على الأقل، افتراضي "حسناً")
      </span>
      <div className="stack" style={{ gap: 10 }}>
        {draft.choices.map((choice, idx) => (
          <ChoiceCard
            key={choice.id}
            choice={choice}
            index={idx}
            canRemove={draft.choices.length > 1}
            onUpdate={(patch) => updateChoice(idx, patch)}
            onRemove={() => removeChoice(idx)}
          />
        ))}
        <button className="btn btn-secondary btn-ghost" onClick={addChoice}>
          + إضافة خيار
        </button>
      </div>

      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn btn-primary" onClick={handleSave}>
          حفظ
        </button>
        <button className="btn btn-secondary" onClick={onCancel}>
          إلغاء
        </button>
      </div>
    </div>
  );
}

export default function AdminHelperList({ region, allHelpers }) {
  const { actions } = useGame();
  const [editingId, setEditingId] = useState(null);

  // مرتّبة بالاسم (النسخ المتعددة من نفس الشخصية بتبقى جنب بعض)
  const helpers = allHelpers
    .filter((h) => h.regionIds.includes(region.id))
    .sort((a, b) => (a.name || "").localeCompare(b.name || "", "ar", { numeric: true, sensitivity: "base" }));

  // نسخة مستقلة تمامًا: نفس الاسم والبيانات والتأثيرات، بكود جديد وصور منسوخة منفصلة
  const handleDuplicate = async (helper) => {
    const base = createEmptyHelper();
    const copy = JSON.parse(JSON.stringify(helper));
    copy.id = base.id;
    copy.image = await duplicateStoredImage(helper.image);
    copy.choices = await Promise.all(
      (helper.choices || []).map(async (c) => ({
        ...JSON.parse(JSON.stringify(c)),
        id: createEmptyHelperChoice().id,
        image: await duplicateStoredImage(c.image),
      }))
    );
    actions.addHelper(copy);
  };

  const handleDelete = async (helper) => {
    if (!confirm("هل تريد حذف هذا المساعد نهائيًا من كل المناطق المربوط بيها؟")) return;
    const images = [helper.image, ...(helper.choices || []).map((c) => c.image)].filter(Boolean);
    await Promise.all(images.map(deleteStoredImage));
    actions.deleteHelper(helper.id);
  };

  return (
    <div className="stack">
      <div className="admin-toolbar">
        <h3 className="title-md" style={{ fontSize: "1.1rem" }}>
          مكتبة مساعدي {region.name}
        </h3>
        {editingId === null && (
          <button className="btn btn-primary" onClick={() => setEditingId("new")}>
            + مساعد جديد
          </button>
        )}
      </div>

      {editingId === "new" && (
        <HelperForm
          initial={{ ...createEmptyHelper(), regionIds: [region.id] }}
          onCancel={() => setEditingId(null)}
          onSave={(draft) => {
            actions.addHelper(draft);
            setEditingId(null);
          }}
        />
      )}

      {helpers.length === 0 && editingId === null && (
        <p className="empty-state">لا يوجد مساعدون بعد. ابدأ بإضافة أول شخصية.</p>
      )}

      {helpers.map((h) =>
        editingId === h.id ? (
          <HelperForm
            key={h.id}
            initial={h}
            onCancel={() => setEditingId(null)}
            onSave={(draft) => {
              actions.updateHelper(h.id, draft);
              setEditingId(null);
            }}
          />
        ) : (
          <div key={h.id} className="list-item">
            {h.image ? (
              <ThumbImage className="thumb" src={h.image} />
            ) : (
              <div className="thumb" />
            )}
            <div className="info">
              <div className="title">
                {h.name || "(بدون اسم)"}
                {h.regionIds.includes(RUNETERRA_ID) && (
                  <span className="type-tag">🌍 مشتركة</span>
                )}
                <span className="type-tag">{h.choices.length} خيار</span>
              </div>
              <div className="sub">{h.dialogue || "لا يوجد نص حواري"}</div>
            </div>
            <div className="actions">
              <button className="icon-btn edit" onClick={() => setEditingId(h.id)}>
                ✎
              </button>
              <button className="icon-btn copy" title="نسخ الشخصية" onClick={() => handleDuplicate(h)}>
                ⧉
              </button>
              <button className="icon-btn delete" onClick={() => handleDelete(h)}>
                🗑
              </button>
            </div>
          </div>
        )
      )}
    </div>
  );
}
