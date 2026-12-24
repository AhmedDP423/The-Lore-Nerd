import React, { useEffect, useState } from "react";
import { useGame } from "./context/GameContext.jsx";
import StartScreen from "./screens/StartScreen.jsx";
import SetupScreen from "./screens/SetupScreen.jsx";
import MapScreen from "./screens/MapScreen.jsx";
import RegionIntroScreen from "./screens/RegionIntroScreen.jsx";
import TribalSelectScreen from "./screens/TribalSelectScreen.jsx";
import RegionPlayScreen from "./screens/RegionPlayScreen.jsx";
import AdminScreen from "./screens/AdminScreen.jsx";

/**
 * راوتنج داخلي بسيط بدون أي مكتبة خارجية (زي ما مطلوب في المواصفات).
 * كل شاشة بتستقبل `navigate(screen, params)` للانتقال، و`params` الحالية.
 */import BackgroundMusic from "./components/BackgroundMusic.jsx";

export default function App() {
  const [route, setRoute] = useState({ screen: "start", params: {} });

  const { state, actions } = useGame();

  const navigate = (screen, params = {}) => setRoute({ screen, params });

  // حفظ آخر شاشة لعب مع الجلسة (للاستكمال لو البرنامج اتقفل فجأة).
  useEffect(() => {
    if (!state.session) return;
    if (["map", "regionIntro", "tribalSelect", "region"].includes(route.screen)) {
      // showResults مؤقت (بعد كسر التعادل) ومايتحفظش للاستكمال
      const { showResults, showAram, ...persistedParams } = route.params || {};
      actions.setLastRoute(route.screen, persistedParams);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, Boolean(state.session)]);

  const screen = (() => {
  switch (route.screen) {
    case "start":
      return <StartScreen navigate={navigate} />;
    case "setup":
      return <SetupScreen navigate={navigate} params={route.params} />;
    case "map":
      return <MapScreen navigate={navigate} params={route.params} />;
    case "regionIntro":
      return (
        <RegionIntroScreen navigate={navigate} regionId={route.params.regionId} />
      );
    case "tribalSelect":
      return (
        <TribalSelectScreen navigate={navigate} regionId={route.params.regionId} />
      );
    case "region":
      return (
        <RegionPlayScreen navigate={navigate} regionId={route.params.regionId} />
      );
    case "admin":
      return <AdminScreen navigate={navigate} params={route.params} />;
    default:
      return <StartScreen navigate={navigate} />;
  }
  })();

  return (
    <>
      <BackgroundMusic route={route} />
      {screen}
    </>
  );
}
