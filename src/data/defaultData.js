import { REGION_DEFINITIONS } from "./regions";
import { SYSTEM_MODES, DEFAULT_MODE_ID } from "./modes";

export const STORAGE_SCHEMA_VERSION = 14;

/**
 * بعض المناطق ليها Modes إضافية مفعّلة افتراضيًا (بناءً على أمثلة الـSpec):
 * آيونيا -> "الانسجام"، الشادو آيلز -> "كله سالب".
 * الـDefault يفضل مفعّل دايمًا زي الباقي (صاحب المشروع حر يعطّله لاحقًا
 * طالما فاضل Mode واحد مفعّل على الأقل).
 */
const EXTRA_ENABLED_MODES_BY_REGION = {
  ionia: ["harmony"],
  shadow_isles: ["all_negative"],
};

/** إعدادات إضافية خاصة بكل Mode (حاليًا بس "الانسجام" محتاج قيمة نقاط ثابتة
 * تُكتب يدويًا من الأدمن بدل ما تتحسب من متوسط الأسئلة تلقائيًا). */
function buildModeConfig(modeId) {
  if (modeId === "harmony") return { harmonyPoints: 5 };
  return {};
}

function buildRegionModes(regionId) {
  const extra = EXTRA_ENABLED_MODES_BY_REGION[regionId] || [];
  return SYSTEM_MODES.map((mode) => ({
    modeId: mode.id,
    enabled: mode.id === DEFAULT_MODE_ID || extra.includes(mode.id),
    config: buildModeConfig(mode.id),
  }));
}

function buildRegionData(def) {
  return {
    id: def.id,
    name: def.name,
    order: def.order,
    themeColor: def.themeColor,
    assets: {
      background: null, // dataUrl يترفع من الأدمن (الخلفية الثيماتيكية للمنطقة)
      // ملحوظة: شعار المنطقة (marker) بقى قيمة ثابتة تُقرأ مباشرة من
      // REGION_DEFINITIONS عبر getRegionMarker() ومش جزء من الحالة القابلة
      // للتعديل أو التصفير — انظر src/data/regions.js.
    },
    // الجملة الترحيبية الافتراضية لهذه المنطقة (تظهر في شاشة الإنترو أسفل
    // اسم المنطقة) — تُكتب يدويًا من الأدمن. لو فاضية، بيظهر نص عام افتراضي.
    // كل Mode كمان ممكن يكون له جملة ترحيبية خاصة بيه تجاوزها (انظر modes[].config).
    welcomeMessage: { title: "", text: "" },
    // خاص بمنطقة الفريليورد فقط — تفعيل/تعطيل وضع "نزاع القبائل" (انظر
    // data/tribes.js وRegionIntroScreen/TribalSelectScreen).
    tribalWarfareEnabled: false,
    // مود المؤقت لهذه المنطقة: مقفول افتراضيًا (المؤقت العادي شغّال في كل المناطق
    // بإعدادات الجلسة). لو اتفعّل: يقدر يغيّر المدة (seconds) أو يوقف العداد
    // (stopped) — وبيأثر فقط لو سياسة المؤقت في الجلسة "تلقائي".
    timer: { enabled: false, stopped: false, seconds: null, title: "", text: "" },
    // وضع الرهان (سؤال "هتراهن؟" قبل كل سؤال في المنطقة)
    betting: false,
    bettingMessage: { title: "", text: "" },
    questionBank: [],
    modes: buildRegionModes(def.id),
  };
}

/** أيقونات اللاعبين الافتراضية (شعارات المناطق الثابتة) — صاحب المشروع يقدر
 * يضيف/يحذف منها من الأدمن (تعديل ايقونات اللاعبين). */
export const DEFAULT_ICON_GROUP_ID = "igroup_regions";

export function buildDefaultIconGroups() {
  return [{ id: DEFAULT_ICON_GROUP_ID, name: "شعارات المناطق" }];
}

/** أيقونات المناطق مبقتش متاحة كأيقونات للاعبين. */
export function isRegionIcon(icon) {
  return REGION_DEFINITIONS.some((def) => icon.id === `icon_${def.id}` || icon.image === def.defaultMarker);
}

export function buildDefaultPlayerIcons() {
  return REGION_DEFINITIONS.map((def) => ({
    id: `icon_${def.id}`,
    groupId: DEFAULT_ICON_GROUP_ID,
    name: def.id,
    image: def.defaultMarker,
  }));
}

export function buildDefaultState() {
  const regionsData = {};
  for (const def of REGION_DEFINITIONS) {
    regionsData[def.id] = buildRegionData(def);
  }

  return {
    version: STORAGE_SCHEMA_VERSION,
    regionsData,
    // مكتبة المساعدين بقت عامة (مش نطاق كل منطقة على حدة)، كل مساعد ليه
    // regionIds بتحدد في أي مناطق يظهر (ممكن تشمل "runeterra" = كل المناطق).
    helpers: [],
    // أيقونات اللاعبين المتاحة للاختيار في إعداد الجلسة: [{ id, image }]
    playerIcons: buildDefaultPlayerIcons(),
    // مجموعات الأيقونات: [{ id, name }] — الأيقونة ليها groupId (أو null = بدون مجموعة)
    playerIconGroups: buildDefaultIconGroups(),
    // أصول بصرية عامة على مستوى التطبيق (مش خاصة بمنطقة بعينها) — حاليًا
    // خلفية خريطة رونتيرا الرئيسية فقط، قابلة للتوسعة لاحقًا لو احتجنا.
    globalAssets: {},
    // عنوان/نص إنترو رونتيرا وأرام: { runeterra: {title,text}, aram: {title,text} } (فاضي = النص الافتراضي)
    introTexts: {},
    session: null, // لا توجد جلسة لعب نشطة بعد
    imagesMigrated: false, // علامة ترحيل الصور القديمة المضمّنة لـIndexedDB (مرة واحدة بس)
  };
}
