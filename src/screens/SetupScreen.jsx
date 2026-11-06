import React, { useState } from "react";
import { useGame } from "../context/GameContext.jsx";
import {
  MIN_PARTICIPANTS,
  MAX_PARTICIPANTS,
  TEAM_COLOR_PALETTE,
  SESSION_DIFFICULTY_OPTIONS,
  ASSIST_POLICY_OPTIONS,
  MIN_QUESTIONS_PER_REGION,
  MAX_QUESTIONS_PER_REGION,
  QUESTIONS_RESERVE,
  normalizeSessionSettings,
  effectiveSettings,
  isAuto,
  TIMER_MIN_SECONDS,
  TIMER_MAX_SECONDS,
  TIMER_POLICY_OPTIONS,
} from "../data/constants.js";
import NumberStepper from "../components/NumberStepper.jsx";
import { RULES, RULES_NOTE } from "../data/rules.js";
import { ARAM_ID, RUNETERRA_ID } from "../data/regions.js";
import { filterBankByDifficulty, regionHasDifficulty } from "../utils/modeEngine.js";
import { resolveImageSrc } from "../storage/imageCache.js";
import HyperGrid from "../components/HyperGrid.jsx";
import AppSegment from "../components/AppSegment.jsx";
import AppSelect from "../components/AppSelect.jsx";
import AppSwitch from "../components/AppSwitch.jsx";
import QuantityStepper from "../components/QuantityStepper.jsx";

function defaultName(index) {
  return `اللاعب ${index}`;
}

function pickDefaultIconId(icons, usedIconIds) {
  const free = icons.find((i) => !usedIconIds.includes(i.id));
  return (free || icons[0])?.id || null;
}

function makeParticipant(index, usedColors, icons, usedIconIds) {
  const color =
    TEAM_COLOR_PALETTE.find((c) => !usedColors.includes(c)) ||
    TEAM_COLOR_PALETTE[index % TEAM_COLOR_PALETTE.length];
  return {
    name: defaultName(index),
    color,
    iconId: pickDefaultIconId(icons, usedIconIds),
    touched: false,
  };
}

/**
 * شاشة إعداد الجلسة. بتشتغل بوضعين:
 *  - عادي: بيبدأ جلسة جديدة (actions.startSession).
 *  - تعديل (params.edit): بتتفتح بإعدادات/أسماء اللاعبين الحاليين، والحفظ بيحدّث
 *    الجلسة الشغّالة من غير ما يصفّر النقاط أو التقدم (actions.updateSessionSetup).
 */
export default function SetupScreen({ navigate, params = {} }) {
  const { state, actions } = useGame();
  const isEdit = Boolean(params.edit && state.session);
  const returnTo = params.returnTo;
  const icons = state.playerIcons || [];
  const iconGroups = state.playerIconGroups || [];
  // أقسام اختيار الأيقونة: المجموعات (بترتيبها) ثم «بدون مجموعة»، وأي قسم فاضي بيتخفي.
  const pickerSections = [
    ...iconGroups.map((g) => ({ id: g.id, name: g.name, icons: icons.filter((i) => i.groupId === g.id) })),
    { id: "__none", name: iconGroups.length ? "بدون مجموعة" : "الأيقونات", icons: icons.filter((i) => !i.groupId) },
  ].filter((sec) => sec.icons.length > 0);

  const [participants, setParticipants] = useState(() => {
    if (isEdit) {
      return state.session.participants.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        iconId: p.iconId || null,
        score: p.score,
        touched: true,
      }));
    }
    const first = makeParticipant(1, [], icons, []);
    const second = makeParticipant(2, [first.color], icons, [first.iconId]);
    return [first, second];
  });
  // تعديل من إنترو منطقة عادية: الإعدادات بتتطبّق على المنطقة دي بس
  const regionEditId =
    isEdit &&
    returnTo?.screen === "regionIntro" &&
    returnTo.regionId &&
    state.regionsData[returnTo.regionId]
      ? returnTo.regionId
      : null;
  const regionEditDef = regionEditId ? state.regionsData[regionEditId] : null;
  const [settings, setSettings] = useState(() =>
    isEdit
      ? effectiveSettings(state.session, regionEditId)
      : normalizeSessionSettings(null)
  );
  // الصندوقان الجانبيان مستقلان ويقدروا يفتحوا مع بعض: الأيقونات في النصف
  // العلوي، والقواعد في النصف السفلي.
  const [iconsIdx, setIconsIdx] = useState(null); // رقم اللاعب اللي بيختار أيقونته
  const [rulesOpen, setRulesOpen] = useState(false);
  const [pickerCollapsed, setPickerCollapsed] = useState({}); // مجموعات الأيقونات المقفولة في الاختيار

  // الحد الأقصى لعدد الأسئلة = (أقل عدد أسئلة بين المناطق اللي فيها أسئلة فعلاً) − 3
  // (مثال: أقل منطقة فيها 10 أسئلة → الحد الأقصى 7). لو اتحددت درجة صعوبة،
  // بيتحسب من الأسئلة اللي بالدرجة دي بس.
  const sizedRegions = regionEditDef ? [regionEditDef] : Object.values(state.regionsData);
  const bankSizes = sizedRegions
    .map((r) => filterBankByDifficulty(r.questionBank, settings.difficulty).length)
    .filter((n) => n > 0);
  // مناطق مفيهاش أي سؤال بالدرجة المختارة (هتظهر فيها كل الأسئلة بدل ما تفضل فاضية)
  const regionsMissingDifficulty = isAuto(settings.difficulty)
    ? []
    : sizedRegions.filter(
        (r) => r.questionBank.length > 0 && !regionHasDifficulty(r.questionBank, settings.difficulty)
      );
  const maxQuestions = Math.max(
    1,
    Math.min(
      MAX_QUESTIONS_PER_REGION,
      bankSizes.length ? Math.min(...bankSizes) - QUESTIONS_RESERVE : MAX_QUESTIONS_PER_REGION
    )
  );
  const minQuestions = Math.min(MIN_QUESTIONS_PER_REGION, maxQuestions);
  const questionsValue = Math.min(Math.max(settings.questionsPerRegion, minQuestions), maxQuestions);

  // نافذة «أرام»: بس إعدادات المود (اللاعبين، عدد الأسئلة، حالة المساعدات).
  // ونافذة «رونتيرا» وأرام: عدد الأسئلة بتاعهم منفصل وحده الأقصى = مجموع أسئلة كل المناطق.
  const isAramEdit = isEdit && returnTo?.regionId === ARAM_ID;
  const isMixedEdit = isAramEdit || (isEdit && returnTo?.regionId === RUNETERRA_ID);
  const mixedBanks = Object.values(state.regionsData).map((r) =>
    isAramEdit ? r.questionBank : filterBankByDifficulty(r.questionBank, settings.difficulty)
  );
  const maxMixed = Math.max(1, mixedBanks.reduce((sum, b) => sum + b.length, 0));
  const minMixed = Math.min(MIN_QUESTIONS_PER_REGION, maxMixed);
  const mixedValue = Math.min(
    Math.max(settings.mixedQuestions ?? settings.questionsPerRegion, minMixed),
    maxMixed
  );
  const shownMax = isMixedEdit ? maxMixed : maxQuestions;
  const shownMin = isMixedEdit ? minMixed : minQuestions;
  const shownValue = isMixedEdit ? mixedValue : questionsValue;
  const setShownValue = (v) =>
    updateSetting(isMixedEdit ? { mixedQuestions: v } : { questionsPerRegion: v });

  const updateSetting = (patch) => setSettings((prev) => ({ ...prev, ...patch }));

  const addParticipant = () => {
    if (participants.length >= MAX_PARTICIPANTS) return;
    setParticipants((prev) => [
      ...prev,
      makeParticipant(
        prev.length + 1,
        prev.map((p) => p.color),
        icons,
        prev.map((p) => p.iconId)
      ),
    ]);
  };

  const removeParticipant = (idx) => {
    if (participants.length <= MIN_PARTICIPANTS) return;
    const target = participants[idx];
    if (isEdit && target.id && target.score) {
      if (!confirm(`حذف "${target.name}" هيمسح نقاطه (${target.score}). متأكد؟`)) return;
    }
    setIconsIdx(null);
    setParticipants((prev) => prev.filter((_, i) => i !== idx));
  };

  const removeLast = () => {
    if (participants.length > MIN_PARTICIPANTS) removeParticipant(participants.length - 1);
  };

  const updateName = (idx, value) => {
    setParticipants((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, name: value, touched: true } : p))
    );
  };

  const pickColor = (idx, color) => {
    setParticipants((prev) => prev.map((p, i) => (i === idx ? { ...p, color } : p)));
  };

  const pickIcon = (idx, iconId) => {
    setParticipants((prev) => prev.map((p, i) => (i === idx ? { ...p, iconId } : p)));
    setIconsIdx(null);
  };

  const usedColorsExcept = (idx) =>
    participants.filter((_, i) => i !== idx).map((p) => p.color);

  const toggleIconPanel = (idx) => setIconsIdx((cur) => (cur === idx ? null : idx));
  const toggleRules = () => setRulesOpen((o) => !o);

  const handleStart = () => {
    const cleaned = participants.map((p, i) => ({
      id: p.id,
      name: p.name.trim() || defaultName(i + 1),
      color: p.color,
      iconId: p.iconId,
    }));
    const finalSettings = {
      ...settings,
      questionsPerRegion: questionsValue,
      ...(isMixedEdit ? { mixedQuestions: mixedValue } : {}),
    };

    if (isEdit && regionEditId) {
      // نخزّن بس الفروقات عن إعدادات الجلسة، وتتطبّق على المنطقة دي وحدها
      const base = normalizeSessionSettings(state.session.settings);
      const patch = {};
      for (const k of Object.keys(finalSettings)) {
        if (JSON.stringify(finalSettings[k]) !== JSON.stringify(base[k])) patch[k] = finalSettings[k];
      }
      actions.updateSessionSetup(cleaned, null, regionEditId, { regionId: regionEditId, patch });
      navigate(returnTo.screen, { regionId: regionEditId });
      return;
    }
    if (isEdit) {
      actions.updateSessionSetup(cleaned, finalSettings, returnTo?.regionId || null);
      navigate(returnTo?.screen || "map", returnTo?.regionId ? { regionId: returnTo.regionId } : {});
      return;
    }
    actions.startSession(cleaned, finalSettings);
    navigate("map");
  };

  const handleBack = () => {
    if (isEdit) {
      navigate(returnTo?.screen || "map", returnTo?.regionId ? { regionId: returnTo.regionId } : {});
    } else {
      navigate("start");
    }
  };

  return (
    <div className="app-screen start-hg-page">
      <HyperGrid />
      <div
        className="panel fade-in setup-panel"
        style={{ width: "min(640px, 94vw)", maxHeight: "88vh" }}
      >
        <div className="stack setup-panel-scroll">
        <h2 className="title-md" style={{ textAlign: "center" }}>
          {isAramEdit ? "إعداد أرام" : regionEditDef ? `إعداد ${regionEditDef.name}` : "إعداد الجلسة"}
        </h2>

        {/* عدد المشاركين */}
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="subtitle">عدد الفرق/المتسابقين</span>
          <QuantityStepper
            value={participants.length}
            min={MIN_PARTICIPANTS}
            max={MAX_PARTICIPANTS}
            onDecrement={removeLast}
            onIncrement={addParticipant}
          />
        </div>

        {/* قائمة المشاركين */}
        <div className="stack" style={{ gap: 10 }}>
          {participants.map((p, idx) => {
            const taken = usedColorsExcept(idx);
            const iconSrc = resolveImageSrc(icons.find((i) => i.id === p.iconId)?.image);
            const iconOpen = iconsIdx === idx;
            return (
              <div key={p.id || idx} className="participant-row">
                <button
                  type="button"
                  className={`player-icon-btn ${iconOpen ? "open" : ""}`}
                  style={{ "--icon-color": p.color }}
                  onClick={() => toggleIconPanel(idx)}
                  title="اختيار أيقونة اللاعب"
                  aria-label="اختيار أيقونة اللاعب"
                >
                  {iconSrc ? <img src={iconSrc} alt="" /> : <span>＋</span>}
                </button>
                <input
                  type="text"
                  dir="auto"
                  value={p.name}
                  maxLength={24}
                  onChange={(e) => updateName(idx, e.target.value)}
                  placeholder={defaultName(idx + 1)}
                />
                <div className="color-swatches">
                  {TEAM_COLOR_PALETTE.map((c) => (
                    <button
                      key={c}
                      className={`color-dot ${p.color === c ? "picked" : ""}`}
                      style={{ background: c }}
                      disabled={taken.includes(c) && p.color !== c}
                      onClick={() => pickColor(idx, c)}
                      aria-label={`اختر اللون ${c}`}
                    />
                  ))}
                </div>
                {participants.length > MIN_PARTICIPANTS && (
                  <button
                    className="remove-participant"
                    onClick={() => removeParticipant(idx)}
                    aria-label="حذف"
                  >
                    ✕
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* درجة صعوبة الأسئلة */}
        {!isAramEdit && (
        <div className="field-group">
          <span className="field-label">درجة صعوبة الأسئلة</span>
          <AppSegment
            ariaLabel="درجة صعوبة الأسئلة"
            items={SESSION_DIFFICULTY_OPTIONS.map((opt) => ({ value: opt.id, label: opt.name }))}
            value={settings.difficulty}
            onChange={(id) => updateSetting({ difficulty: id })}
          />
          {isAuto(settings.difficulty) ? (
            <span className="field-hint">
              تلقائي: الأسئلة بتيجي عشوائيًا بمختلف الصعوبات مع بعض.
            </span>
          ) : (
            <span className="field-hint">
              هتظهر في الجولة أسئلة الصعوبة دي بس.
              {regionsMissingDifficulty.length > 0 &&
                ` (المناطق دي مفيهاش أسئلة بالدرجة دي فهتظهر فيها كل أسئلتها: ${regionsMissingDifficulty
                  .map((r) => r.name)
                  .join("، ")})`}
            </span>
          )}
        </div>

        )}

        {/* تطبيق نظام توزيع نقاط الأسئلة */}
        {!isAramEdit && (
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="stack" style={{ gap: 2 }}>
            <span className="subtitle">تطبيق نظام توزيع نقاط الأسئلة</span>
            <span className="field-hint">
              {settings.pointsDistribution
                ? "مفعل: كل اللاعبين بياخدو أسئلة بنفس النقاط"
                : "مقفول: الاسئلة بترتيب نقاط عشوائي بين اللاعبين"}
            </span>
          </div>
          <AppSwitch
            checked={settings.pointsDistribution}
            onChange={() => updateSetting({ pointsDistribution: !settings.pointsDistribution })}
            ariaLabel="تفعيل / إيقاف"
          />
        </div>

        )}

        {/* عدد أسئلة المناطق */}
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="subtitle">
            {isMixedEdit ? "عدد الأسئلة" : regionEditDef ? "عدد أسئلة المنطقة" : "عدد أسئلة كل منطقة"} (الحد أقصى: {shownMax})
          </span>
          <QuantityStepper value={shownValue} min={shownMin} max={shownMax} onChange={setShownValue} />
        </div>

        {/* أرام: تفعيل / إخفاء الـhealth packs (القلوب) */}
        {isAramEdit && (
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div className="stack" style={{ gap: 2 }}>
              <span className="subtitle">الـHealth Packs (القلوب)</span>
              <span className="field-hint">
                {settings.aramHealthPacks !== false
                  ? "مفعّلة: عند 30% و60% من الأسئلة كل لاعب صامد بياخد قلب."
                  : "مخفية: مفيش قلوب، والإجابة الغلط بتطلع اللاعب فورًا."}
              </span>
            </div>
            <AppSwitch
              checked={settings.aramHealthPacks !== false}
              onChange={() => updateSetting({ aramHealthPacks: settings.aramHealthPacks === false })}
              ariaLabel="تفعيل / إيقاف"
            />
          </div>
        )}

        {/* حالة المساعدات */}
        <div className="field-group">
          <span className="field-label">{regionEditDef ? "حالة المساعدات في المنطقة" : "حالة المساعدات في كل المناطق"}</span>
          <AppSelect
            ariaLabel="حالة المساعدات في كل المناطق"
            options={ASSIST_POLICY_OPTIONS.map((opt) => ({ value: opt.id, label: opt.name }))}
            value={settings.assistPolicy}
            onChange={(v) => updateSetting({ assistPolicy: v })}
          />
          {isAuto(settings.assistPolicy) && (
            <span className="field-hint">تلقائي: بتعتمد على تصميم كل منطقة في الأدمن</span>
          )}
        </div>

        {/* اخفاء مؤقت الأسئلة (مش بيظهر في نافذة أرام لأنها من غير مؤقت) */}
        {!isAramEdit && (
        <div className="field-group">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div className="stack" style={{ gap: 2 }}>
              <span className="field-label">اخفاء مؤقت الاسئلة</span>
              <span className="field-hint">
                {settings.hideTimer
                  ? "مفعّل: مفيش مؤقت هيظهر مع الأسئلة."
                  : "مقفول: عدّاد تنازلي بيظهر مع كل سؤال."}
              </span>
            </div>
            <AppSwitch
              checked={settings.hideTimer}
              onChange={() => updateSetting({ hideTimer: !settings.hideTimer })}
              ariaLabel="تفعيل / إيقاف"
            />
          </div>
          {!settings.hideTimer && (
            <>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="subtitle">مدة المؤقت (بالثواني)</span>
                <NumberStepper
                  value={settings.timerSeconds}
                  min={TIMER_MIN_SECONDS}
                  max={TIMER_MAX_SECONDS}
                  step={5}
                  onChange={(v) => updateSetting({ timerSeconds: v })}
                />
              </div>
              <span className="field-label">حالة المؤقت في كل المناطق</span>
              <AppSelect
                ariaLabel="حالة المؤقت في كل المناطق"
                options={TIMER_POLICY_OPTIONS.map((opt) => ({ value: opt.id, label: opt.name }))}
                value={settings.timerPolicy}
                onChange={(v) => updateSetting({ timerPolicy: v })}
              />
              {isAuto(settings.timerPolicy) && (
                <span className="field-hint">
                  تلقائي: مود المؤقت في كل منطقة يقدر يوقف المؤقت أو يحدد وقت خاص بيها من إعداداتها في الأدمن.
                </span>
              )}
            </>
          )}
        </div>

        )}

        <div className="row" style={{ justifyContent: "center", marginTop: 8 }}>
          {!isAramEdit && <button className="btn btn-secondary" onClick={toggleRules}>
            القواعد
          </button>}
          <button className="btn btn-primary" onClick={handleStart}>
            {isEdit ? "حفظ التعديلات ✓" : "ابدأ المسابقة →"}
          </button>
          <button className="btn btn-secondary" onClick={handleBack}>
            رجوع
          </button>
        </div>
        </div>
      </div>

      {/* ===== الصناديق الجانبية (خارج صندوق الإعداد، على اليمين) ===== */}
      {rulesOpen && (
        <div className="setup-side-box side-bottom fade-in">
          <div className="setup-side-header">
            <h3>قواعد و قوانين المسابقة</h3>
            <button className="modal-close" onClick={() => setRulesOpen(false)} aria-label="إغلاق">
              ✕
            </button>
          </div>
          <div className="setup-side-body">
            <ol className="rules-list">
              {RULES.map((rule, i) => (
                <li key={i}>{rule}</li>
              ))}
            </ol>
            <p className="rules-note">{RULES_NOTE}</p>
          </div>
        </div>
      )}

      {iconsIdx !== null && participants[iconsIdx] && (
        <div className="setup-side-box side-top fade-in">
          <div className="setup-side-header">
            <h3>اختر أيقونة {participants[iconsIdx].name || "اللاعب"}</h3>
            <button className="modal-close" onClick={() => setIconsIdx(null)} aria-label="إغلاق">
              ✕
            </button>
          </div>
          <div className="setup-side-body">
          {icons.length === 0 ? (
            <p className="field-hint">
              مفيش أيقونات متاحة — أضف أيقونات من «إضافة / تعديل أسئلة ← تعديل ايقونات اللاعبين».
            </p>
          ) : (
            <div className="stack" style={{ gap: 10 }}>
              {pickerSections.map((sec) => {
                const open = !pickerCollapsed[sec.id];
                return (
                  <div key={sec.id} className="icon-picker-group">
                    <button
                      className="icon-picker-group-head"
                      onClick={() => setPickerCollapsed((c) => ({ ...c, [sec.id]: open }))}
                    >
                      <span className={`chev ${open ? "" : "closed"}`}>▾</span>
                      <span>{sec.name}</span>
                      <span className="icon-group-count">{sec.icons.length}</span>
                    </button>
                    {open && (
                      <div className="icon-picker-grid">
                        {sec.icons.map((ic) => {
                          const src = resolveImageSrc(ic.image);
                          if (!src) return null;
                          return (
                            <button
                              key={ic.id}
                              className={`icon-picker-item ${
                                participants[iconsIdx].iconId === ic.id ? "picked" : ""
                              }`}
                              title={ic.name || ""}
                              onClick={() => pickIcon(iconsIdx, ic.id)}
                            >
                              <img src={src} alt="" />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </div>
      )}
    </div>
  );
}
