/**
 * قائمة المناطق الثابتة على خريطة رونتيرا (11 منطقة).
 * themeColor: لون مميز لكل منطقة يُستخدم في التصميم (بادجات، حدود، عناوين...).
 * defaultMarker: شعار المنطقة الرسمي — قيمة ثابتة في الكود (asset ثابت)، غير
 *   قابلة للتعديل أو التصفير من أي مكان في التطبيق (انظر getRegionMarker أدناه).
 * الخلفية الثيماتيكية للمنطقة هي الحاجة الوحيدة اللي بتترفع يدويًا من الـAdmin
 * وبتتخزن كـ Data URL جوه localStorage (region.assets.background).
 */
export const REGION_DEFINITIONS = [
  {
    id: "demacia",
    name: "ديماسيا",
    order: 1,
    themeColor: "#9fb4d6",
    defaultMarker: "/assets/regions/demacia.png",
  },
  {
    id: "noxus",
    name: "نوكسوس",
    order: 2,
    themeColor: "#a41e1e",
    defaultMarker: "/assets/regions/noxus.png",
  },
  {
    id: "shurima",
    name: "شوريما",
    order: 3,
    themeColor: "#d1a441",
    defaultMarker: "/assets/regions/shurima.png",
  },
  {
    id: "ionia",
    name: "آيونيا",
    order: 4,
    themeColor: "#2f9e6e",
    defaultMarker: "/assets/regions/ionia.png",
  },
  {
    id: "freljord",
    name: "الفريليورد",
    order: 5,
    themeColor: "#4fa8e0",
    defaultMarker: "/assets/regions/freljord.png",
  },
  {
    id: "bilgewater",
    name: "بيلجواتر",
    order: 6,
    themeColor: "#1f7a6c",
    defaultMarker: "/assets/regions/bilgewater.png",
  },
  {
    id: "shadow_isles",
    name: "الشادو آيلز",
    order: 7,
    themeColor: "#355e78",
    defaultMarker: "/assets/regions/shadow_isles.png",
  },
  {
    id: "ixtal",
    name: "إيشتال",
    order: 8,
    themeColor: "#4a8f3d",
    defaultMarker: "/assets/regions/ixtal.png",
  },
  {
    id: "targon",
    name: "تارجون",
    order: 9,
    themeColor: "#6c4fa0",
    defaultMarker: "/assets/regions/targon.png",
  },
  {
    id: "bandle_city",
    name: "باندل سيتي",
    order: 10,
    themeColor: "#d98a2e",
    defaultMarker: "/assets/regions/bandle_city.png",
  },
  {
    id: "piltover_zaun",
    name: "بيلتوفر وزون",
    order: 11,
    themeColor: "#8f8f3d",
    defaultMarker: "/assets/regions/piltover_zaun.png",
  },
];

export function getRegionDefinition(regionId) {
  return REGION_DEFINITIONS.find((r) => r.id === regionId);
}

/**
 * خلفية المنطقة الافتراضية — أصل ثابت (public/assets/backgrounds) بنفس فكرة
 * الشعارات: أسماء ملفات بحروف صغيرة "region-background.jpg" (بيلتوفر/زون
 * لهم اسم مختصر خاص: pnz-background). صاحب المشروع لسه يقدر يرفع خلفية
 * مخصّصة تحل محلها من الـAdmin (region.assets.background) لو حب يغيّرها.
 */
const BACKGROUND_SLUG_OVERRIDES = {
  shadow_isles: "shadow-isles",
  piltover_zaun: "pnz",
  bandle_city: "bandle-city",
};

export function getRegionBackgroundSlug(regionId) {
  return BACKGROUND_SLUG_OVERRIDES[regionId] || regionId.replace(/_/g, "-");
}

export function getDefaultRegionBackground(regionId) {
  return `/assets/backgrounds/${getRegionBackgroundSlug(regionId)}-background.jpg`;
}

/**
 * صورة خريطة رونتيرا الرئيسية (أبعاد 2048×1152) — أصل ثابت في النظام
 * (public/assets/map/runeterra-map.png)، ومفيش خيار لاستبدالها من الأدمن
 * (الخريطة عمرها ما بتتغير).
 */
export function getDefaultRuneterraMapImage() {
  return "/assets/map/runeterra-map.png";
}

/**
 * نسخة "بدون تحديد" من خريطة رونتيرا (بدون حدود/تلوين المناطق) — بتظهر
 * أول لحظة فتح شاشة الخريطة، وبعدها تتحول تلقائيًا للنسخة "بالتحديد"
 * (getDefaultRuneterraMapImage) قبل ما تظهر شعارات المناطق فوقها.
 */
export function getDefaultRuneterraMapUnmarkedImage() {
  return "/assets/map/runeterra-map-unmarked.png";
}

/**
 * شعار المنطقة (Marker) ثابت في النظام دائمًا — لا يُخزَّن في الحالة القابلة
 * للتعديل/التصفير، ولا يظهر له خيار رفع في الـAdmin، عشان يستحيل ينكسر أو
 * يختفي بأي عملية تصفير بيانات أو تعديل. الخلفية الثيماتيكية للمنطقة هي
 * الحاجة الوحيدة القابلة للرفع/التغيير من صاحب المشروع.
 */
export function getRegionMarker(regionId) {
  return getRegionDefinition(regionId)?.defaultMarker || null;
}

/**
 * "رونتيرا" مش منطقة فعلية على الخريطة (مفيش مكان محدد ليها) — هي كيان
 * خاص بمكتبة المساعدين بس، أي شخصية مساعدة مربوطة بيها تظهر في كل
 * مناطق اللعبة بدون استثناء. بتظهر كخيار إضافي في صفحة "مكتبة المساعدين"
 * بالأدمن فقط، ومش موجودة في REGION_DEFINITIONS ولا على الخريطة الحقيقية.
 */
export const RUNETERRA_ID = "runeterra";
export const RUNETERRA_DEF = {
  id: RUNETERRA_ID,
  name: "رونتيرا (كل المناطق)",
  themeColor: "#d4af37",
  defaultMarker: "/assets/regions/runeterra.png",
};

/**
 * «أرام» — وضع لعب خاص على خريطة رونتيرا (زر كبير أزرق في الناحية المقابلة لرونتيرا):
 * أسئلة عشوائية من كل المناطق بتتقسم لثلاث أجزاء (سهل ← متوسط ← صعب) وبدون مؤقت،
 * واللي يجاوب غلط في دوره بيخسر ويخرج، واللي يوصل لآخر الجسر يبقى «من الجديرين».
 */
export const ARAM_ID = "aram";
export const ARAM_DEF = {
  id: ARAM_ID,
  name: "أرام",
  themeColor: "#2347c9",
  defaultMarker: "/assets/regions/aram.webp",
  defaultBackground: "/assets/backgrounds/aram-background.png",
};

/**
 * «كسر التعادل» — وضع خاص بيشبه رونتيرا (أسئلة من كل المناطق) بس بأسئلة
 * الصعوبة «صعبة» فقط، وبيتفتح من شاشة النتيجة لو في تعادل على المركز الأول.
 * مش منطقة على الخريطة ومالوش بنك أسئلة؛ كل سؤال بياخد خلفية/شعار منطقته.
 */
export const TIEBREAKER_ID = "tiebreaker";
export const TIEBREAKER_DEF = {
  id: TIEBREAKER_ID,
  name: "كسر التعادل",
  themeColor: "#d4af37",
  defaultMarker: "/assets/regions/runeterra.png",
};
export const TIEBREAKER_QUESTIONS_PER_PLAYER = 3;

/** كل "الأماكن" المتاحة لربط شخصية مساعدة بيها: المناطق الحقيقية + رونتيرا */
export function getHelperScopeOptions() {
  return [...REGION_DEFINITIONS, RUNETERRA_DEF];
}

export function getHelperScopeDefinition(id) {
  if (id === RUNETERRA_ID) return RUNETERRA_DEF;
  return getRegionDefinition(id);
}
