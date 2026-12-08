import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import { GameProvider } from "./context/GameContext.jsx";
import { Analytics } from "@vercel/analytics/react";
import "./styles/global.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <GameProvider>
      <App />
      <Analytics />
    </GameProvider>
  </React.StrictMode>
);