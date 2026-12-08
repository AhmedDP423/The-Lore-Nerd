import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import { GameProvider } from "./context/GameContext.jsx";
import "./styles/global.css";

// إحصائيات الزوار (Vercel Web Analytics): بتشتغل في النسخة المنشورة بس، وبتتحمّل لوحدها
// عشان لو إضافة حجب الإعلانات حجبتها (ERR_BLOCKED_BY_CLIENT) الموقع نفسه يفضل شغّال.
if (import.meta.env.PROD) {
  import("@vercel/analytics")
    .then(({ inject }) => inject())
    .catch(() => {});
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <GameProvider>
      <App />
    </GameProvider>
  </React.StrictMode>
);