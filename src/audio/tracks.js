// موسيقى الخلفية: كل منطقة ليها assets.music = { src, name, start, end, volume }.
// أغنية رونتيرا هي نفسها موسيقى الخريطة.
import { RUNETERRA_ID, ARAM_ID } from "../data/regions.js";

// رونتيرا وأرام مش ضمن regionsData، فأصولهم متخزنة في globalAssets
export const modeAssetKey = (id) => `mode_${id}`;

export function assetsOf(state, regionId) {
  if (regionId === RUNETERRA_ID || regionId === ARAM_ID) return state.globalAssets?.[modeAssetKey(regionId)] || {};
  return state.regionsData?.[regionId]?.assets || {};
}

export function trackOf(state, regionId) {
  return assetsOf(state, regionId).music || null;
}

export const allAudioIds = (state) => [...Object.keys(state.regionsData || {}), RUNETERRA_ID, ARAM_ID];

/** كل الأغاني المرفوعة (من غير تكرار) علشان تتستخدم تاني. */
export function libraryOf(state) {
  const bySrc = new Map();
  for (const id of allAudioIds(state)) {
    const t = trackOf(state, id);
    if (t) bySrc.set(t.src, t);
  }
  return [...bySrc.values()];
}
