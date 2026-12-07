import React, { useState } from "react";
import { useGame } from "../context/GameContext.jsx";
import { RUNETERRA_ID, RUNETERRA_DEF, ARAM_ID, ARAM_DEF } from "../data/regions.js";
import AdminMap from "../components/admin/AdminMap.jsx";
import AdminRegionMenu from "../components/admin/AdminRegionMenu.jsx";
import AdminQuestionList from "../components/admin/AdminQuestionList.jsx";
import AdminQuestionEditor from "../components/admin/AdminQuestionEditor.jsx";
import AdminHelperList from "../components/admin/AdminHelperList.jsx";
import AdminModesPanel from "../components/admin/AdminModesPanel.jsx";
import AdminPlayerIcons from "../components/admin/AdminPlayerIcons.jsx";
import ExportToFilesModal from "../components/admin/ExportToFilesModal.jsx";
import DeleteAllDataModal from "../components/admin/DeleteAllDataModal.jsx";
import RestoreContentModal from "../components/admin/RestoreContentModal.jsx";

const SCREEN_TITLES = {
  main: "لوحة التحكم",
  region: "المنطقة",
  questions: "بنك الأسئلة",
  editor: "محرر السؤال",
  helpers: "مكتبة المساعدين",
  modes: "الـModes",
  icons: "تعديل ايقونات اللاعبين",
};

export default function AdminScreen({ navigate }) {
  const { state, actions } = useGame();
  const [view, setView] = useState({ screen: "main" });
  const [showReset, setShowReset] = useState(false);
  const [showRestore, setShowRestore] = useState(false);
  const [showExport, setShowExport] = useState(false);

  const go = (screen, extra = {}) => setView({ screen, ...extra });

  const region = view.regionId
    ? view.regionId === RUNETERRA_ID
      ? RUNETERRA_DEF
      : view.regionId === ARAM_ID
      ? ARAM_DEF
      : state.regionsData[view.regionId]
    : null;

  const goBack = () => {
    switch (view.screen) {
      case "main":
        navigate("start");
        break;
      case "region":
        go("main");
        break;
      case "questions":
      case "helpers":
      case "modes":
        go("region", { regionId: view.regionId });
        break;
      case "editor":
        go("questions", { regionId: view.regionId });
        break;
      case "icons":
        go("main");
        break;
      default:
        go("main");
    }
  };

  let body = null;
  if (view.screen === "main") {
    body = (
      <AdminMap
        regionsData={state.regionsData}
        helpers={state.helpers}
        onSelectRegion={(id) => go("region", { regionId: id })}
      />
    );
  } else if (view.screen === "icons") {
    body = <AdminPlayerIcons />;
  } else if (!region) {
    body = <p className="empty-state">المنطقة غير موجودة.</p>;
  } else if (view.screen === "region") {
    body = <AdminRegionMenu region={region} helpers={state.helpers} go={go} />;
  } else if (view.screen === "questions") {
    body = <AdminQuestionList region={region} go={go} />;
  } else if (view.screen === "editor") {
    body = <AdminQuestionEditor region={region} questionId={view.questionId} go={go} />;
  } else if (view.screen === "helpers") {
    body = <AdminHelperList region={region} allHelpers={state.helpers} />;
  } else if (view.screen === "modes") {
    body = <AdminModesPanel region={region} />;
  }

  return (
    <div className="admin-shell start-screen-bg">
      <div className="admin-content">
        <div className="admin-header">
          <div className="row" style={{ gap: 14 }}>
            <button className="btn btn-secondary" style={{ padding: "8px 16px" }} onClick={goBack}>
              → رجوع
            </button>
            <div className="admin-breadcrumb">
              <button onClick={() => navigate("start")}>الرئيسية</button>
              <span className="sep">/</span>
              <button onClick={() => go("main")}>لوحة التحكم</button>
              {region && view.screen !== "main" && (
                <>
                  <span className="sep">/</span>
                  <button onClick={() => go("region", { regionId: region.id })}>
                    {region.name}
                  </button>
                </>
              )}
              {!["main", "region"].includes(view.screen) && (
                <>
                  <span className="sep">/</span>
                  <span>{SCREEN_TITLES[view.screen]}</span>
                </>
              )}
            </div>
          </div>

          {view.screen === "main" && (
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <button className="btn btn-secondary btn-ghost" onClick={() => go("icons")}>
                🧑‍🎤 تعديل ايقونات اللاعبين
              </button>
              <button className="btn btn-secondary btn-ghost" onClick={() => setShowExport(true)}>
                📁 تصدير إلى ملفات التطبيق
              </button>
              <button
                className="btn btn-icon-success"
                onClick={() => setShowRestore(true)}
                title="استعادة عناصر اللعبة"
                aria-label="استعادة عناصر اللعبة"
              >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 12a9 9 0 1 0 3-6.7" />
                  <path d="M3 4v5h5" />
                </svg>
              </button>
              <button
                className="btn btn-icon-danger"
                onClick={() => setShowReset(true)}
                title="حذف كل البيانات"
                aria-label="حذف كل البيانات"
              >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 6h18" />
                  <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                  <path d="M10 11v6M14 11v6" />
                </svg>
              </button>
            </div>
          )}

        </div>

        {body}
      </div>

      {showExport && <ExportToFilesModal onClose={() => setShowExport(false)} />}
      {showRestore && (
        <RestoreContentModal
          onClose={() => setShowRestore(false)}
          onDone={() => {
            setShowRestore(false);
            go("main");
          }}
        />
      )}
      {showReset && (
        <DeleteAllDataModal
          onClose={() => setShowReset(false)}
          onConfirm={() => {
            actions.deleteAllData();
            setShowReset(false);
            go("main");
          }}
        />
      )}
    </div>
  );
}
