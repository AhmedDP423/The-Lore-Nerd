import React, { useEffect } from "react";
import { preloadImages, questionImageRefs, helperImageRefs, regionBackgroundRef } from "../utils/preload.js";
import { resolveTimerConfig, effectiveSettings } from "../data/constants.js";
import { useGame } from "../context/GameContext.jsx";
import {
  getRegionMarker,
  getDefaultRegionBackground,
  RUNETERRA_ID,
  RUNETERRA_DEF,
  ARAM_ID,
  ARAM_DEF,
} from "../data/regions.js";
import { assetsOf } from "../audio/tracks.js";
import { resolveImageSrc } from "../storage/imageCache.js";
import { getModeById } from "../data/modes.js";

const RUNETERRA_WELCOME = {
  title: "أسئلة من كل أنحاء رونتيرا",
  text: "كل دور هييجي سؤال من منطقة مختلفة عشوائيًا — استعدوا للتنقل بين كل أنحاء العالم!",
};

const ARAM_WELCOME = {
  title: "جسر الجدارة",
  text: "أسئلة من كل أنحاء رونتيرا بتتدرج من السهل للصعب، وبدون مؤقت. اللي يجاوب غلط في دوره بيخسر ويطلع من اللعبة، واللي يوصل للناحية التانية من الجسر يبقى من «الجديرين»!",
};

const GENERIC_WELCOME = {
  title: "استعدوا للتحدي القادم",
  text: "أجيبوا بأسرع ما يمكن واجمعوا أكبر عدد من النقاط!",
};

/**
 * شاشة تمهيدية تظهر مرة واحدة عند أول دخول لمنطقة (قبل عرض أي سؤال)، بتوضح
 * شعار المنطقة واسمها وجملة ترحيبية (تختلف حسب المنطقة والـMode). لو المنطقة
 * كانت بالفعل بدأ فيها اللعب قبل كده، MapScreen بيتخطى الشاشة دي تمامًا.
 */
export default function RegionIntroScreen({ navigate, regionId }) {
  const { state, actions } = useGame();
  const { session, regionsData } = state;
  const isAram = regionId === ARAM_ID;
  // رونتيرا وأرام: أسئلة مختلطة من كل المناطق (مفيش بنك خاص ولا Modes)
  const isRuneterra = regionId === RUNETERRA_ID || isAram;
  const region = regionId === RUNETERRA_ID ? RUNETERRA_DEF : isAram ? ARAM_DEF : regionsData[regionId];

  useEffect(() => {
    // آمن يتنادى حتى لو الـMode كان متحدد فعلاً لهذه المنطقة (no-op وقتها)
    if (regionId === ARAM_ID || regionId === RUNETERRA_ID) actions.enterIsolated(regionId);
    actions.enterRegion(regionId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regionId]);

  // تحميل مسبق لخلفية المنطقة وصور أول أسئلتها وإحنا في الإنترو
  const introProgress = session?.regionProgress?.[regionId];
  useEffect(() => {
    if (!introProgress) return;
    // خلفية المنطقة اللي داخلينها الأول (الأولوية قبل أي حاجة مستنية في الطابور)
    preloadImages([regionBackgroundRef(region)], { priority: true });
    const refs = [];
    for (const entry of introProgress.order.slice(0, 4)) {
      const bank = regionsData[entry.sourceRegionId || regionId]?.questionBank || [];
      refs.push(...questionImageRefs(bank.find((q) => q.id === entry.questionId)));
    }
    // شخصيات المساعدة المتاحة للمنطقة (بتظهر وقت «طلب مساعد»)
    for (const h of state.helpers || []) {
      const ids = h.regionIds || [];
      if (ids.includes(regionId) || ids.includes(RUNETERRA_ID)) refs.push(...helperImageRefs(h));
    }
    preloadImages(refs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(introProgress), regionId]);

  if (!region || !session) return null;

  // دخول بالغلط: نلغي دخول المنطقة (أسئلتها ترجع «لم تظهر») ونرجع للخريطة
  const handleBackToMap = () => {
    actions.cancelEnterRegion(regionId);
    navigate("map");
  };

  const modeId = session.regionModeAssignment[regionId];
  const mode = !isRuneterra && modeId ? getModeById(modeId) : null;
  const marker = isRuneterra ? region.defaultMarker : getRegionMarker(region.id);
  const bgUrl = isAram
    ? resolveImageSrc(assetsOf(state, regionId).background) || ARAM_DEF.defaultBackground
    : isRuneterra
    ? resolveImageSrc(assetsOf(state, regionId).background) || null
    : resolveImageSrc(region.assets.background) || getDefaultRegionBackground(region.id);

  // أولوية الجملة الترحيبية: جملة خاصة بالـMode المُختار (لو مكتوبة) > جملة
  // المنطقة الافتراضية (لو مكتوبة) > جملة عامة افتراضية.
  const regionModeEntry = !isRuneterra
    ? region.modes.find((m) => m.modeId === modeId)
    : null;
  const modeWelcome = regionModeEntry?.config;
  let welcomeTitle = GENERIC_WELCOME.title;
  let welcomeText = GENERIC_WELCOME.text;
  if (isRuneterra) {
    // العنوان والنص بيتعدّلوا من لوحة التحكم (فاضي = الافتراضي)
    const custom = state.introTexts?.[regionId] || {};
    const dflt = isAram ? ARAM_WELCOME : RUNETERRA_WELCOME;
    welcomeTitle = (custom.title || "").trim() || dflt.title;
    welcomeText = (custom.text || "").trim() || dflt.text;
  } else if (modeWelcome?.welcomeTitle || modeWelcome?.welcomeText) {
    welcomeTitle = modeWelcome.welcomeTitle || welcomeTitle;
    welcomeText = modeWelcome.welcomeText || welcomeText;
  } else if (region.welcomeMessage?.title || region.welcomeMessage?.text) {
    welcomeTitle = region.welcomeMessage.title || welcomeTitle;
    welcomeText = region.welcomeMessage.text || welcomeText;
  }

  // كروت مود المؤقت / الرهان: بتظهر بس لو المود مفعّل وصاحب المشروع كتب لها
  // عنوان و/أو نص بنفسه — مفيش أي نص افتراضي بيظهر في الإنترو.
  const featureCards = [];
  if (!isRuneterra) {
    const tc = resolveTimerConfig(effectiveSettings(session, regionId), region);
    const timerTitle = (region.timer?.title || "").trim();
    const timerText = (region.timer?.text || "").trim();
    if (tc.modeActive && (timerTitle || timerText)) {
      featureCards.push({ key: "timer", title: timerTitle, text: timerText });
    }
    const betTitle = (region.bettingMessage?.title || "").trim();
    const betText = (region.bettingMessage?.text || "").trim();
    if (region.id === "bilgewater" && region.betting && (betTitle || betText)) {
      featureCards.push({ key: "betting", title: betTitle, text: betText });
    }
  }

  const isFreljordTribal = region.id === "freljord" && region.tribalWarfareEnabled;

  return (
    <div
      className="region-intro-canvas"
      style={bgUrl ? { backgroundImage: `url(${bgUrl})` } : undefined}
    >
      <div className="region-intro-panel fade-in">
        {marker && (
          <img className="region-intro-marker large" src={marker} alt={region.name} />
        )}
        <h1 className="region-intro-name">{region.name}</h1>

        <div className="region-intro-mode">
          <span className="region-intro-mode-name">{welcomeTitle}</span>
          <p className="region-intro-mode-desc">{welcomeText}</p>
        </div>

        {featureCards.map((f) => (
          <div key={f.key} className="region-intro-mode region-intro-feature">
            {f.title && <span className="region-intro-mode-name">{f.title}</span>}
            {f.text && <p className="region-intro-mode-desc">{f.text}</p>}
          </div>
        ))}

        {/* زر البدء في النص، التعديل على يمينه والرجوع على يساره (نفس تصميم التعديل).
            في نزاع القبائل (الفريليورد): «تخطي» تحت «تعديل» في نفس العمود. */}
        <div className="intro-actions">
          {isFreljordTribal ? (
            <>
              <div className="intro-side-right intro-side-stack">
                <button
                  className="btn btn-secondary"
                  onClick={() =>
                    navigate("setup", { edit: true, returnTo: { screen: "regionIntro", regionId } })
                  }
                >
                  تعديل
                </button>
                <button className="btn btn-secondary" onClick={() => navigate("region", { regionId })}>
                  تخطي
                </button>
              </div>
              <button
                className="btn btn-primary intro-center"
                onClick={() => {
                  actions.startTribalWarfare(regionId);
                  navigate("tribalSelect", { regionId });
                }}
              >
                بدأ نزاع القبائل
              </button>
            </>
          ) : (
            <>
              <button
                className="btn btn-secondary intro-side-right"
                onClick={() =>
                  navigate("setup", {
                    edit: true,
                    returnTo: { screen: "regionIntro", regionId },
                  })
                }
              >
                تعديل
              </button>
              <button
                className="btn btn-primary intro-center"
                onClick={() => navigate("region", { regionId })}
              >
                ابدأ الأسئلة
              </button>
            </>
          )}
          <button className="btn btn-secondary intro-side-left" onClick={handleBackToMap}>
            رجوع للخريطة
          </button>
        </div>
      </div>
    </div>
  );
}
