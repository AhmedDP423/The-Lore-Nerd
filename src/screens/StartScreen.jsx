import React, { useEffect, useState } from "react";
import { useGame } from "../context/GameContext.jsx";
import AdminPasswordModal from "../components/AdminPasswordModal.jsx";
import ResumeSessionModal from "../components/ResumeSessionModal.jsx";
import VersionBadge from "../components/VersionBadge.jsx";
import LanguageMenu from "../components/LanguageMenu.jsx";
import ContactLinks from "../components/ContactLinks.jsx";
import HyperGrid from "../components/HyperGrid.jsx";

// نافذة الاستكمال بتظهر مرة واحدة بس لكل فتح للبرنامج (مش كل ما نرجع للرئيسية).
let resumePromptHandled = false;

export default function StartScreen({ navigate }) {
  const { state, actions } = useGame();
  const [showPassword, setShowPassword] = useState(false);
  const [showResume, setShowResume] = useState(false);

  // في effect (مش في initializer) عشان StrictMode في وضع التطوير ما يبوّظش الفلاج.
  useEffect(() => {
    if (resumePromptHandled) return;
    resumePromptHandled = true;
    if (state.session?.participants?.length) setShowResume(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleResume = () => {
    const route = state.session?.lastRoute;
    setShowResume(false);
    if (route?.screen) navigate(route.screen, route.params || {});
    else navigate("map");
  };

  const handleIgnoreResume = () => {
    actions.endSession();
    setShowResume(false);
  };

  return (
    <div className="app-screen start-hg-page">
      <HyperGrid>
        <div className="center-col" style={{ gap: 10 }}>
          <h1 className="title-xl">
            مرحباً بكم في
            <br />
            مسابقة دحيح اللولي
          </h1>
          <p className="subtitle">من إعداد و تقديم: Lore of Legends</p>
        </div>

        <div className="center-col" style={{ marginTop: 12, gap: 14 }}>
          <button
            className="btn btn-primary main-menu-btn"
            onClick={() => navigate("setup")}
          >
            لعب جماعي
          </button>
          <button className="btn btn-locked main-menu-btn" disabled>
            <span>لعب فردي</span>
            <span className="locked-tag">🔒 قريباً</span>
          </button>
        </div>

        <div className="row">
          <button
            className="btn btn-ghost btn-secondary"
            onClick={() => setShowPassword(true)}
          >
            اعدادات الادمن
          </button>
        </div>
      </HyperGrid>
      <LanguageMenu />

      {showPassword && (
        <AdminPasswordModal
          onClose={() => setShowPassword(false)}
          onSuccess={() => navigate("admin")}
        />
      )}
      {showResume && (
        <ResumeSessionModal onResume={handleResume} onIgnore={handleIgnoreResume} />
      )}

      <ContactLinks />
      <VersionBadge />
    </div>
  );
}
