import { useEffect } from "react";
import { useGame } from "../context/GameContext.jsx";
import { playMusic, preloadMusic } from "../audio/music.js";
import { trackOf } from "../audio/tracks.js";
import { RUNETERRA_ID } from "../data/regions.js";

/** بيختار الأغنية حسب الشاشة: الخريطة (وقبل «بدأ الأسئلة») بموسيقى رونتيرا، وجوه المنطقة بموسيقاها. */
export default function BackgroundMusic({ route }) {
  const { state } = useGame();
  const { screen, params } = route;
  let id = null;
  if (screen === "region") id = params.regionId;
  else if (["map", "regionIntro", "tribalSelect"].includes(screen) || (screen === "setup" && state.session)) id = RUNETERRA_ID;
  const track = id ? trackOf(state, id) : null;

  useEffect(() => {
    playMusic(track);
  }, [track?.src, track?.start, track?.end, track?.volume]);

  const upcoming = screen === "regionIntro" ? trackOf(state, params.regionId) : null;
  useEffect(() => {
    preloadMusic(upcoming);
  }, [upcoming?.src]);

  return null;
}
