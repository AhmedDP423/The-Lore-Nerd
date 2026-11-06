/**
 * إحداثيات (top/left كنسبة % من إطار الخريطة) لموضع شعار كل منطقة،
 * مُعايَرة بدقة على صورة الخريطة المرجعية اللي بعتها (أبعاد 2048×1152)
 * عبر تحليل الصورة فعليًا وتحديد مركز كل شعار بالبكسل بالظبط.
 * إطار الخريطة في MapScreen بيحافظ دايمًا على نفس نسبة الأبعاد دي (2048:1152)،
 * فالنسب هنا هتفضل دقيقة على أي حجم شاشة.
 * لو حبيت تظبط مكان أي منطقة أكتر، غيّر رقم واحد بس هنا.
 */
export const MAP_MARKER_POSITIONS = {
  freljord: { top: 24.3, left: 32.1 },
  demacia: { top: 41.6, left: 29.4 }, // اتحرك لفوق ~1 سم
  noxus: { top: 42.2, left: 53.0 },
  ionia: { top: 20.5, left: 72.3 }, // اتحرك لفوق ~1 سم
  piltover_zaun: { top: 56.7, left: 60.0 },
  bandle_city: { top: 38.5, left: 41.0 }, // اتحرك لفوق ~1 سم
  shadow_isles: { top: 73.7, left: 88.8 },
  targon: { top: 81.7, left: 36.6 },
  bilgewater: { top: 58.8, left: 77.6 }, // اتحرك لليسار ~0.5 سم
  ixtal: { top: 73.7, left: 65.8 },
  shurima: { top: 77.7, left: 52.3 },
};

export function getMarkerPosition(regionId) {
  return MAP_MARKER_POSITIONS[regionId] || { top: 50, left: 50 };
}
