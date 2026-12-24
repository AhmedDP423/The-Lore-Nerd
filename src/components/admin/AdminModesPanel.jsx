import React from "react";
import { useGame } from "../../context/GameContext.jsx";
import { SYSTEM_MODES, DEFAULT_MODE_ID } from "../../data/modes.js";
import NumberStepper from "../NumberStepper.jsx";
import { TIMER_DEFAULT_SECONDS, TIMER_MIN_SECONDS, TIMER_MAX_SECONDS } from "../../data/constants.js";
import AppSwitch from "../AppSwitch.jsx";
import AppSegment from "../AppSegment.jsx";

export default function AdminModesPanel({ region }) {
  const { state, actions } = useGame();
  const timerOn = region.timer?.enabled === true;

  return (
    <div className="stack">
      <h3 className="title-md" style={{ fontSize: "1.1rem" }}>
        Modes منطقة {region.name}
      </h3>
      <p className="field-hint">
        الـMode الافتراضي شغّال دايمًا في كل منطقة (ومخفي من القايمة). عند دخول المتسابقين
        للمنطقة، يتم اختيار Mode عشوائي واحد من بين الافتراضي والـModes اللي فعّلتها هنا،
        أما تعديل المؤقت والرهان فبيتطبقوا فوقه لو مفعّلين.
      </p>

      {region.id === "freljord" && (
        <div className="mode-row-wrap">
          <div className="mode-row">
            <div className="info">
              <div className="title">نزاع القبائل ⚔️ (حصري لهذه المنطقة)</div>
              <div className="desc">
                لو مفعّل، بيظهر خيار "بدأ نزاع القبائل" في شاشة إنترو الفريليورد —
                المتسابقين بينقسموا لـ3 قبائل، وكل قبيلة بتشارك نقاطها مع بعض.
                فيه خيار "تخطي" دايمًا للعب بالشكل العادي.
              </div>
            </div>
            <AppSwitch
              checked={region.tribalWarfareEnabled}
              onChange={() => actions.setTribalWarfareEnabled(region.id, !region.tribalWarfareEnabled)}
              ariaLabel="تفعيل / إيقاف"
            />
          </div>
        </div>
      )}

      {SYSTEM_MODES.filter((mode) => mode.id !== DEFAULT_MODE_ID).map((mode) => {
        const regionMode = region.modes.find((m) => m.modeId === mode.id);
        return (
          <div key={mode.id} className="mode-row-wrap">
            <div className="mode-row">
              <div className="info">
                <div className="title">{mode.name}</div>
                <div className="desc">{mode.description}</div>
              </div>
              <AppSwitch
                checked={regionMode?.enabled}
                onChange={() => actions.toggleMode(region.id, mode.id)}
                ariaLabel="تفعيل / إيقاف"
              />
            </div>

            {mode.id === "harmony" && regionMode?.enabled && (
              <div className="field-group" style={{ marginTop: 10 }}>
                <span className="field-label">عدد النقاط الثابت لكل أسئلة الانسجام</span>
                <input
                  type="number"
                  className="field-input"
                  style={{ maxWidth: 120 }}
                  value={regionMode?.config?.harmonyPoints ?? 5}
                  onChange={(e) =>
                    actions.setModeConfig(region.id, mode.id, {
                      harmonyPoints: Math.max(1, parseInt(e.target.value, 10) || 1),
                    })
                  }
                />
              </div>
            )}

            {mode.id === "open_assists" && regionMode?.enabled && (
              <div className="field-group" style={{ marginTop: 10 }}>
                <span className="field-label">إيه المساعدة المفتوحة دايمًا في المنطقة دي؟</span>
                <AppSegment
                  ariaLabel="المساعدة المفتوحة"
                  size="md"
                  items={[
                    { value: "all", label: "الكل" },
                    { value: "hint", label: "تلميحة" },
                    { value: "helper", label: "طلب مساعد" },
                    { value: "swap", label: "استبدال السؤال" },
                  ]}
                  value={regionMode?.config?.openAssist || "all"}
                  onChange={(v) => actions.setModeConfig(region.id, mode.id, { openAssist: v })}
                />
                <span className="field-hint">
                  المساعدات التانية بتفضل بحد استخدام واحد لكل لاعب في المنطقة.
                </span>
              </div>
            )}

            {mode.id === "no_assists" && regionMode?.enabled && (
              <div className="field-group" style={{ marginTop: 10 }}>
                <span className="field-label">إيه المساعدة المقفولة في المنطقة دي؟</span>
                <AppSegment
                  ariaLabel="المساعدة المقفولة"
                  size="md"
                  items={[
                    { value: "all", label: "الكل" },
                    { value: "hint", label: "تلميحة" },
                    { value: "helper", label: "طلب مساعد" },
                    { value: "swap", label: "استبدال السؤال" },
                  ]}
                  value={regionMode?.config?.lockedAssist || "all"}
                  onChange={(v) => actions.setModeConfig(region.id, mode.id, { lockedAssist: v })}
                />
                <span className="field-hint">
                  المساعدات التانية بتفضل بحد استخدام واحد لكل لاعب في المنطقة.
                </span>
              </div>
            )}

            {/* خانات العنوان والنص بتظهر بس لما الـMode يتفعّل */}
            {regionMode?.enabled && (
            <div className="field-group" style={{ marginTop: 10 }}>
              <span className="field-label">
                جملة ترحيبية خاصة بهذا الـMode (اختياري — لو فاضية هتظهر جملة المنطقة الافتراضية)
              </span>
              <input
                className="field-input"
                value={regionMode?.config?.welcomeTitle || ""}
                placeholder="عنوان الجملة"
                onChange={(e) =>
                  actions.setModeConfig(region.id, mode.id, { welcomeTitle: e.target.value })
                }
              />
              <textarea
                className="field-textarea"
                style={{ marginTop: 6 }}
                value={regionMode?.config?.welcomeText || ""}
                placeholder="نص الجملة"
                onChange={(e) =>
                  actions.setModeConfig(region.id, mode.id, { welcomeText: e.target.value })
                }
              />
            </div>
            )}
          </div>
        );
      })}

      {/* ===== تعديل المؤقت (بيعدّل مدة المؤقت العادي أو بيوقفه في المنطقة) ===== */}
      <div className="mode-row-wrap">
        <div className="mode-row">
          <div className="info">
            <div className="title">تعديل المؤقت ⏱</div>
            <div className="desc">
              المؤقت العادي شغّال دايمًا في كل المناطق بمدة الجلسة. لو فعّلت ده تقدر
              تغيّر مدة العدّاد في هذه المنطقة أو توقفه تمامًا. بيأثر بس لو «حالة المؤقت
              في كل المناطق» في إعداد الجلسة = تلقائي.
            </div>
          </div>
          <AppSwitch
            checked={timerOn}
            onChange={() => actions.setRegionTimer(region.id, { enabled: !timerOn })}
            ariaLabel="تفعيل / إيقاف"
          />
        </div>

        {timerOn && (
          <>
            <div className="row" style={{ justifyContent: "space-between", marginTop: 10 }}>
              <label className="effect-checkbox">
                <input
                  type="checkbox"
                  checked={Boolean(region.timer?.stopped)}
                  onChange={(e) => actions.setRegionTimer(region.id, { stopped: e.target.checked })}
                />
                إيقاف المؤقت في هذه المنطقة (مش هيظهر العدّاد خالص)
              </label>
            </div>

            {!region.timer?.stopped && (
              <div className="row" style={{ justifyContent: "space-between", marginTop: 10 }}>
                <label className="effect-checkbox">
                  <input
                    type="checkbox"
                    checked={Boolean(region.timer?.seconds)}
                    onChange={(e) =>
                      actions.setRegionTimer(region.id, {
                        seconds: e.target.checked ? TIMER_DEFAULT_SECONDS : null,
                      })
                    }
                  />
                  تحديد مدة خاصة بالمنطقة (وإلا هتاخد مدة الجلسة)
                </label>
                {region.timer?.seconds ? (
                  <NumberStepper
                    value={region.timer.seconds}
                    min={TIMER_MIN_SECONDS}
                    max={TIMER_MAX_SECONDS}
                    step={5}
                    onChange={(v) => actions.setRegionTimer(region.id, { seconds: v })}
                  />
                ) : null}
              </div>
            )}

            <div className="field-group" style={{ marginTop: 10 }}>
              <span className="field-label">
                عنوان ونص المود في إنترو المنطقة (اختياري — لو فاضيين مش هيظهر أي كارت في الإنترو)
              </span>
              <input
                className="field-input"
                value={region.timer?.title || ""}
                placeholder="عنوان المؤقت"
                onChange={(e) => actions.setRegionTimer(region.id, { title: e.target.value })}
              />
              <textarea
                className="field-textarea"
                style={{ marginTop: 6 }}
                value={region.timer?.text || ""}
                placeholder="نص المؤقت"
                onChange={(e) => actions.setRegionTimer(region.id, { text: e.target.value })}
              />
            </div>
          </>
        )}
      </div>

      {region.id === "bilgewater" && (
        <>
      {/* ===== وضع الرهان (حصري لبيلجواتر) ===== */}
      <div className="mode-row-wrap">
        <div className="mode-row">
          <div className="info">
            <div className="title">وضع الرهان 💰 (حصري لبيلجواتر)</div>
            <div className="desc">
              قبل كل سؤال في المنطقة (من أول سؤال) بيظهر «هتراهن؟» — لو اتقبل بتظهر علامة 💰 على
              نقاط السؤال، والمكسب أو الخسارة بيتضاعفوا يدويًا.
            </div>
          </div>
          <AppSwitch
            checked={region.betting}
            onChange={() => actions.setRegionBetting(region.id, !region.betting)}
            ariaLabel="تفعيل / إيقاف"
          />
        </div>

        {region.betting && (
          <div className="field-group" style={{ marginTop: 10 }}>
            <span className="field-label">
              عنوان ونص الرهان في إنترو المنطقة (اختياري — لو فاضيين مش هيظهر أي كارت في الإنترو)
            </span>
            <input
              className="field-input"
              value={region.bettingMessage?.title || ""}
              placeholder="عنوان الرهان"
              onChange={(e) =>
                actions.setRegionBettingMessage(region.id, {
                  ...region.bettingMessage,
                  title: e.target.value,
                })
              }
            />
            <textarea
              className="field-textarea"
              style={{ marginTop: 6 }}
              value={region.bettingMessage?.text || ""}
              placeholder="نص الرهان"
              onChange={(e) =>
                actions.setRegionBettingMessage(region.id, {
                  ...region.bettingMessage,
                  text: e.target.value,
                })
              }
            />
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
