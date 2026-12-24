import React from "react";
import { useGame } from "../../context/GameContext.jsx";
import { getRegionMarker, RUNETERRA_ID, ARAM_ID } from "../../data/regions.js";
import { resolveImageSrc, deleteStoredImage } from "../../storage/imageCache.js";
import { assetsOf } from "../../audio/tracks.js";
import RegionMusic from "./RegionMusic.jsx";
import ImageUploadButton from "../ImageUploadButton.jsx";

export default function AdminRegionMenu({ region, helpers, go }) {
  const { state, actions } = useGame();
  const background = assetsOf(state, region.id).background;
  const isAram = region.id === ARAM_ID;
  const isRuneterra = region.id === RUNETERRA_ID || isAram;
  const marker = isRuneterra ? region.defaultMarker : getRegionMarker(region.id);
  const helperCount = helpers.filter((h) => h.regionIds.includes(region.id)).length;

  return (
    <div className="stack">
      <div className="row" style={{ alignItems: "center", gap: 16 }}>
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: 12,
            overflow: "hidden",
            background: "rgba(255,255,255,0.06)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          {marker && (
            <img
              src={marker}
              alt=""
              style={{ width: "80%", height: "80%", objectFit: "contain" }}
            />
          )}
        </div>
        <h2 className="title-md" style={{ color: region.themeColor }}>
          {region.name}
        </h2>
      </div>

      {isAram && (
        <p className="field-hint">
          أرام وضع لعب خاص (أسئلة عشوائية من كل المناطق، مقسّمة سهل ← متوسط ← صعب، بدون مؤقت).
          الأيقونة ثابتة في النظام، وتقدر تعدّل عنوان ونص الإنترو من هنا.
        </p>
      )}

      {isRuneterra && !isAram && (
        <p className="field-hint">
          رونتيرا مش منطقة فعلية في الخريطة — أي شخصية مساعدة تربطها هنا
          هتظهر تلقائيًا في مساعدات كل مناطق اللعبة بدون استثناء.
        </p>
      )}

      {/* الهوية البصرية — الشعار ثابت في النظام، فقط الخلفية قابلة للرفع */}
      {(
        <div className="panel stack" style={{ padding: 18 }}>
          <span className="field-label">خلفية المنطقة الثيماتيكية</span>
          <span className="field-hint">
            (شعار المنطقة ثابت في النظام ولا يمكن تغييره، لضمان عدم انكساره أبدًا)
          </span>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <ImageUploadButton
              label={background ? "🖼 تغيير خلفية المنطقة" : "🖼 رفع خلفية المنطقة"}
              category="regions"
              existing={background}
              onUpload={async (ref) => {
                if (background) await deleteStoredImage(background);
                actions.setRegionAsset(region.id, "background", ref);
              }}
            />
          </div>
          {background && (
            <img
              src={resolveImageSrc(background)}
              alt=""
              style={{
                width: "100%",
                maxHeight: 140,
                objectFit: "cover",
                borderRadius: 10,
                border: "1px solid var(--border-soft)",
              }}
            />
          )}
        </div>
      )}

      <RegionMusic key={region.id} region={region} />

      {/* الجملة الترحيبية الافتراضية لشاشة الإنترو */}
      {!isRuneterra && (
        <div className="panel stack" style={{ padding: 18 }}>
          <span className="field-label">الجملة الترحيبية (تظهر في شاشة إنترو المنطقة)</span>
          <span className="field-hint">
            لو سبتها فاضية، هيظهر نص افتراضي عام. ممكن كمان تخصّص جملة مختلفة لكل Mode
            من صفحة الـModes الخاصة بالمنطقة.
          </span>
          <div className="field-group">
            <span className="field-label">عنوان الجملة</span>
            <input
              className="field-input"
              value={region.welcomeMessage?.title || ""}
              onChange={(e) =>
                actions.setRegionWelcomeMessage(region.id, {
                  ...region.welcomeMessage,
                  title: e.target.value,
                })
              }
              placeholder={`مرحبًا بكم في ${region.name}`}
            />
          </div>
          <div className="field-group">
            <span className="field-label">نص الجملة</span>
            <textarea
              className="field-textarea"
              value={region.welcomeMessage?.text || ""}
              onChange={(e) =>
                actions.setRegionWelcomeMessage(region.id, {
                  ...region.welcomeMessage,
                  text: e.target.value,
                })
              }
              placeholder="استعدوا للتحدي القادم..."
            />
          </div>
        </div>
      )}

      {/* عنوان ونص إنترو رونتيرا / أرام */}
      {isRuneterra && (
        <div className="panel stack" style={{ padding: 18 }}>
          <span className="field-label">عنوان ونص الإنترو</span>
          <span className="field-hint">لو سبتهم فاضيين هيظهر النص الافتراضي.</span>
          <div className="field-group">
            <span className="field-label">العنوان</span>
            <input
              className="field-input"
              value={state.introTexts?.[region.id]?.title || ""}
              onChange={(e) => actions.setIntroText(region.id, { title: e.target.value })}
              placeholder="النص الافتراضي"
            />
          </div>
          <div className="field-group">
            <span className="field-label">النص</span>
            <textarea
              className="field-textarea"
              value={state.introTexts?.[region.id]?.text || ""}
              onChange={(e) => actions.setIntroText(region.id, { text: e.target.value })}
              placeholder="النص الافتراضي"
            />
          </div>
        </div>
      )}

      {/* الخيارات */}
      <div className="stack">
        {!isRuneterra && (
          <>
            <button className="btn" style={{ justifyContent: "space-between" }} onClick={() => go("questions", { regionId: region.id })}>
              <span>📚 بنك الأسئلة</span>
              <span className="subtitle">{region.questionBank.length} سؤال</span>
            </button>
          </>
        )}
        {!isAram && (
        <button className="btn" style={{ justifyContent: "space-between" }} onClick={() => go("helpers", { regionId: region.id })}>
          <span>🧑‍🤝‍🧑 مكتبة المساعدين</span>
          <span className="subtitle">{helperCount} مساعد</span>
        </button>
        )}
        {!isRuneterra && (
          <button className="btn" style={{ justifyContent: "space-between" }} onClick={() => go("modes", { regionId: region.id })}>
            <span>⚙️ الـModes</span>
            <span className="subtitle">
              {region.modes.filter((m) => m.enabled && m.modeId !== "default").length} مفعّل يدويًا
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
