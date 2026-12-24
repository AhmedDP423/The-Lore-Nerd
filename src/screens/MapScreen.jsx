import React, { useEffect, useRef, useState } from "react";
import { useGame, selectMapTurnParticipant } from "../context/GameContext.jsx";
import { getMarkerPosition } from "../data/mapLayout.js";
import {
  getRegionMarker,
  getDefaultRuneterraMapImage,
  getDefaultRuneterraMapUnmarkedImage,
  RUNETERRA_ID,
  RUNETERRA_DEF,
  TIEBREAKER_ID,
  ARAM_ID,
  ARAM_DEF,
} from "../data/regions.js";
import SettingsMenu from "../components/SettingsMenu.jsx";
import Scoreboard from "../components/Scoreboard.jsx";
import ResultsModal from "../components/ResultsModal.jsx";
import AramResultsModal from "../components/AramResultsModal.jsx";

export default function MapScreen({ navigate, params = {} }) {
  const { state, actions } = useGame();
  const { session, regionsData } = state;
  const currentParticipant = selectMapTurnParticipant(state);
  // بعد جولة كسر التعادل بنرجع للخريطة ونفتح شاشة النتيجة تلقائيًا
  const [showResults, setShowResults] = useState(Boolean(params.showResults));
  // بعد ما أرام تخلص بنفتح نتيجتها (الجديرين / الغير جديرين) تلقائيًا
  const [showAram, setShowAram] = useState(Boolean(params.showAram));
  const [markedRevealed, setMarkedRevealed] = useState(false);
  const [markersRevealed, setMarkersRevealed] = useState(false);
  const canvasRef = useRef(null);
  const [panHint, setPanHint] = useState(true); // تلميح «اسحب الخريطة» (موبايل طولي بس) بيختفي بعد أول سحب

  // على الموبايل الطولي الخريطة أعرض من الشاشة وبتتحرك بالإصبع (انظر mobile.css)،
  // فبنبدأ بيها متمركزة في النص (على الكمبيوتر مفيش سكرول فمفيش تأثير).
  useEffect(() => {
    const el = canvasRef.current;
    if (el && el.scrollWidth > el.clientWidth) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, [Boolean(session)]);

  // الرجوع للخريطة بأي طريقة = خروج من أرام/رونتيرا
  useEffect(() => {
    actions.leaveIsolated();
  }, []);
  const [askAram, setAskAram] = useState(false);

  useEffect(() => {
    setMarkedRevealed(false);
    setMarkersRevealed(false);
    // 1) الخريطة "بدون تحديد" ظاهرة فورًا (الحالة الابتدائية) —
    // 2) بعد ~450ms تتحول للنسخة "بالتحديد" (حدود/تلوين المناطق) —
    // 3) بعدها بحوالي نص ثانية توضح شعارات المناطق فوقها.
    const t1 = setTimeout(() => setMarkedRevealed(true), 450);
    const t2 = setTimeout(() => setMarkersRevealed(true), 950);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  if (!session) {
    return (
      <div className="app-screen start-screen-bg">
        <div className="panel stack center-col fade-in">
          <p className="subtitle">لا توجد جلسة لعب نشطة حاليًا.</p>
          <button className="btn btn-primary" onClick={() => navigate("start")}>
            رجوع للبداية
          </button>
        </div>
      </div>
    );
  }

  const openRegion = (regionId) => {
    const alreadyStarted = Boolean(session.regionModeAssignment[regionId]);
    if (
      regionId === ARAM_ID &&
      !session.completedRegions.includes(ARAM_ID) &&
      session.regionProgress?.[ARAM_ID]?.currentIndex > 0
    ) {
      setAskAram(true);
    } else if (alreadyStarted) {
      if (regionId === ARAM_ID || regionId === RUNETERRA_ID) actions.enterIsolated(regionId);
      navigate("region", { regionId });
    } else {
      navigate("regionIntro", { regionId });
    }
  };

  const handleReopen = (e, regionId) => {
    e.stopPropagation();
    actions.reopenRegion(regionId);
  };

  const markedUrl = getDefaultRuneterraMapImage();
  const unmarkedUrl = getDefaultRuneterraMapUnmarkedImage();

  return (
    <div className="map-canvas" ref={canvasRef} onScroll={() => setPanHint(false)}>
      <div className="map-blur-bg" style={{ backgroundImage: `url(${markedUrl})` }} />
      <div className="map-bg-layer" style={{ backgroundImage: `url(${unmarkedUrl})` }} />
      <div
        className={`map-bg-layer map-bg-marked ${markedRevealed ? "revealed" : ""}`}
        style={{ backgroundImage: `url(${markedUrl})` }}
      />

      <div className="map-top-bar">
        <span />
        <div className="stack" style={{ gap: 8, alignItems: "stretch" }}>
          <button
            className="btn btn-secondary"
            style={{ borderColor: "var(--negative)" }}
            onClick={() => setShowResults(true)}
          >
            إنهاء المسابقة
          </button>
          <button
            className="btn btn-gray"
            onClick={() => navigate("setup", { edit: true, returnTo: { screen: "map" } })}
          >
            اعدادات الجلسة
          </button>
        </div>
      </div>

      {currentParticipant && (
        <div
          className="turn-banner fade-in"
          style={{ "--box-color": currentParticipant.color }}
        >
          <span className="dot" />
          دور <span dir="auto">{currentParticipant.name}</span> لأختيار المنطقة التالية
        </div>
      )}

      {panHint && markersRevealed && <div className="map-pan-hint">↔ اسحب الخريطة يمين وشمال</div>}

      <div className={`map-markers-layer ${markersRevealed ? "revealed" : ""}`}>
        {Object.values(regionsData).map((region) => {
          const pos = getMarkerPosition(region.id);
          const done = session.completedRegions.includes(region.id);
          const marker = getRegionMarker(region.id);
          return (
            <button
              key={region.id}
              className={`region-marker ${done ? "completed" : ""} scale-pop`}
              style={{
                top: `${pos.top}%`,
                left: `${pos.left}%`,
                "--marker-color": region.themeColor,
              }}
              onClick={() => openRegion(region.id)}
            >
              <span className="marker-ring">
                {marker && <img src={marker} alt={region.name} draggable={false} />}
                {done && (
                  <span
                    className="marker-check"
                    onClick={(e) => handleReopen(e, region.id)}
                    title="إزالة علامة الإكمال وإعادة اللعب"
                  >
                    <span className="icon-check">✓</span>
                  </span>
                )}
              </span>
              <span className="marker-label">{region.name}</span>
            </button>
          );
        })}

        {/* شعار «أرام»: وضع لعب خاص (أزرق) في الناحية المقابلة لرونتيرا */}
        <button
          key={ARAM_ID}
          className={`region-marker runeterra-marker aram-marker ${
            session.completedRegions.includes(ARAM_ID) ? "completed" : ""
          } scale-pop`}
          style={{ top: "12%", left: "13%", "--marker-color": ARAM_DEF.themeColor }}
          onClick={() => openRegion(ARAM_ID)}
        >
          <span className="marker-ring">
            <img src={ARAM_DEF.defaultMarker} alt={ARAM_DEF.name} />
            {session.completedRegions.includes(ARAM_ID) && (
              <span
                className="marker-check"
                onClick={(e) => handleReopen(e, ARAM_ID)}
                title="إزالة علامة الإكمال وإعادة اللعب"
              >
                <span className="icon-check">✓</span>
              </span>
            )}
          </span>
          <span className="marker-label">{ARAM_DEF.name}</span>
        </button>

        {/* شعار رونتيرا الخاص (أكبر وأبرز من باقي المناطق) — أسئلة مختلطة
            من كل المناطق مع بعض، ثابت أعلى يمين الخريطة في البحر. */}
        <button
          key={RUNETERRA_ID}
          className={`region-marker runeterra-marker ${
            session.completedRegions.includes(RUNETERRA_ID) ? "completed" : ""
          } scale-pop`}
          style={{ top: "12%", left: "87%", "--marker-color": RUNETERRA_DEF.themeColor }}
          onClick={() => openRegion(RUNETERRA_ID)}
        >
          <span className="marker-ring">
            <img src={RUNETERRA_DEF.defaultMarker} alt={RUNETERRA_DEF.name} />
            {session.completedRegions.includes(RUNETERRA_ID) && (
              <span
                className="marker-check"
                onClick={(e) => handleReopen(e, RUNETERRA_ID)}
                title="إزالة علامة الإكمال وإعادة اللعب"
              >
                <span className="icon-check">✓</span>
              </span>
            )}
          </span>
          <span className="marker-label">{RUNETERRA_DEF.name}</span>
        </button>
      </div>

      <Scoreboard />
      <SettingsMenu />

      {askAram && (
        <div className="modal-backdrop" onClick={() => setAskAram(false)}>
          <div className="modal-box" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-body stack center-col" style={{ gap: 10 }}>
              <p>فيه مباراة أرام لسه مخلصتش.</p>
              <button
                className="btn btn-primary"
                onClick={() => {
                  actions.enterIsolated(ARAM_ID);
                  navigate("region", { regionId: ARAM_ID });
                }}
              >
                كمّلوا من مكان ما وقفتوا
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  actions.reopenRegion(ARAM_ID);
                  navigate("regionIntro", { regionId: ARAM_ID });
                }}
              >
                ابدأوا من الأول بأسئلة جديدة
              </button>
            </div>
          </div>
        </div>
      )}

      {showAram && (
        <AramResultsModal
          onClose={() => setShowAram(false)}
          onGoHome={() => {
            actions.endSession();
            setShowAram(false);
            navigate("start");
          }}
        />
      )}

      {showResults && (
        <ResultsModal
          onClose={() => setShowResults(false)}
          onContinue={() => setShowResults(false)}
          onStartTiebreak={() => {
            actions.startTiebreak();
            setShowResults(false);
            navigate("region", { regionId: TIEBREAKER_ID });
          }}
          onGoHome={() => {
            actions.endSession();
            setShowResults(false);
            navigate("start");
          }}
        />
      )}
    </div>
  );
}
