export const QUESTION_TYPES = {
  TEXT: "text",
  MCQ: "mcq",
  ORDERING: "ordering",
};

export const QUESTION_TYPE_LABELS = {
  [QUESTION_TYPES.TEXT]: "سؤال نصي",
  [QUESTION_TYPES.MCQ]: "اختيار من متعدد",
  [QUESTION_TYPES.ORDERING]: "ترتيب أحداث",
};

export const ASSIST_TYPES = {
  HINT: "hint",
  HELPER: "helper",
  SWAP: "swap",
};

export const ASSIST_LABELS = {
  [ASSIST_TYPES.HINT]: "تلميحة",
  [ASSIST_TYPES.HELPER]: "طلب مساعد",
  [ASSIST_TYPES.SWAP]: "استبدال السؤال",
};

export const MAX_PARTICIPANTS = 8;
export const MIN_PARTICIPANTS = 2;

export const SCOREBOARD_VISIBLE_WINDOW = 4;

/** درجة صعوبة السؤال — حقل على كل سؤال (مستقل عن "تلقائي" اللي هو إعداد
 * جلسة بس، مش قيمة تتخزن على سؤال). */
export const QUESTION_DIFFICULTIES = {
  EASY: "easy",
  MEDIUM: "medium",
  HARD: "hard",
};

export const QUESTION_DIFFICULTY_LABELS = {
  [QUESTION_DIFFICULTIES.EASY]: "سهلة",
  [QUESTION_DIFFICULTIES.MEDIUM]: "متوسطة",
  [QUESTION_DIFFICULTIES.HARD]: "صعبة",
};

/** قيمة "تلقائي" في إعدادات الجلسة (كانت "مغامرة" زمان — القيمة القديمة
 * "adventure" لسه بتتقري كـ"تلقائي" عشان الجلسات المحفوظة، انظر isAuto). */
export const AUTO = "auto";
export function isAuto(value) {
  return value === AUTO || value === "adventure";
}

/** إعداد صعوبة الجلسة: أي مستوى محدد (بيظهر في الجولة أسئلته بس)، أو
 * "تلقائي" (الصعوبات الثلاثة مع بعض عشوائيًا) — ده إعداد جلسة
 * (session.settings.difficulty)، مش حقل سؤال. */
export const SESSION_DIFFICULTY_OPTIONS = [
  { id: QUESTION_DIFFICULTIES.EASY, name: "سهلة" },
  { id: QUESTION_DIFFICULTIES.MEDIUM, name: "متوسطة" },
  { id: QUESTION_DIFFICULTIES.HARD, name: "صعبة" },
  { id: AUTO, name: "تلقائي" },
];

/** وضع المساعدات على مستوى الجلسة كلها (session.settings.assistPolicy). */
export const ASSIST_POLICY = {
  ALWAYS_OPEN: "always_open",
  FULLY_CLOSED: "fully_closed",
  // قديم: خيار "استعمال واحد لكل منطقة" اتشال من الإعداد؛ القيمة لسه بتتقري
  // كـ"تلقائي" لو جلسة قديمة محفوظة (انظر normalizeSessionSettings).
  SINGLE_USE: "single_use",
  AUTO: AUTO,
};

export const ASSIST_POLICY_OPTIONS = [
  { id: ASSIST_POLICY.ALWAYS_OPEN, name: "مفتوحة دائماً" },
  { id: ASSIST_POLICY.FULLY_CLOSED, name: "مغلقة تماماً" },
  { id: ASSIST_POLICY.AUTO, name: "تلقائي" },
];

export const MIN_QUESTIONS_PER_REGION = 4;
export const MAX_QUESTIONS_PER_REGION = 40;
/** عدد الأسئلة اللي بيتخصم من أقل منطقة عند حساب الحد الأقصى لأسئلة المنطقة (للاستبدال/عدم التكرار). */
export const QUESTIONS_RESERVE = 3;
export const DEFAULT_QUESTIONS_PER_REGION = 10;

/** الإعدادات الافتراضية لأي جلسة جديدة (تُستخدم كذلك لو جلسة قديمة متخزّنة
 * من نسخة أقدم من غير الحقل ده أصلاً). */
export const DEFAULT_SESSION_SETTINGS = {
  difficulty: AUTO,
  // «تطبيق نظام توزيع نقاط الأسئلة»: لو مفعّل، كل اللاعبين بياخدوا أسئلة بنفس
  // النقاط في كل «دفعة» (انظر distributeByPoints في utils/modeEngine.js). مقفول افتراضيًا.
  pointsDistribution: false,
  questionsPerRegion: DEFAULT_QUESTIONS_PER_REGION,
  // عدد أسئلة رونتيرا وأرام (الحد الأقصى = مجموع أسئلة كل المناطق). null = نفس عدد المناطق العادية.
  mixedQuestions: null,
  // «أرام»: تفعيل/إخفاء الـhealth packs (القلوب) على الجسر. مفعّلة افتراضيًا.
  aramHealthPacks: true,
  assistPolicy: ASSIST_POLICY.AUTO,
  // «اخفاء مؤقت الأسئلة»: مقفول افتراضيًا (يعني المؤقت ظاهر). لو اتفعّل المؤقت
  // مبيظهرش خالص. بقية إعدادات المؤقت (الثواني + حالة المؤقت في كل المناطق:
  // "fixed" ثابت للكل | "auto" كل منطقة بإعداداتها الخاصة) بتظهر طالما الخيار مقفول.
  hideTimer: false,
  timerSeconds: 30,
  timerPolicy: AUTO,
};

/**
 * يوحّد إعدادات جلسة (حتى لو جاية من نسخة أقدم): "مغامرة" ← "تلقائي"،
 * خيار المساعدات المحذوف "استعمال واحد لكل منطقة" ← "تلقائي"،
 * timerEnabled القديم ← hideTimer، ونظام الترتيب العشوائي القديم اتشال.
 */
export function normalizeSessionSettings(settings) {
  const s = { ...DEFAULT_SESSION_SETTINGS, ...(settings || {}) };
  if (isAuto(s.difficulty)) s.difficulty = AUTO;
  if (isAuto(s.assistPolicy) || s.assistPolicy === ASSIST_POLICY.SINGLE_USE) s.assistPolicy = AUTO;
  if (isAuto(s.timerPolicy)) s.timerPolicy = AUTO;
  if (settings && settings.hideTimer === undefined && settings.timerEnabled === false) {
    s.hideTimer = true;
  }
  delete s.timerEnabled;
  delete s.randomOrder;
  return s;
}

/**
 * الإعدادات الفعلية لمنطقة معينة: إعدادات الجلسة + أي تعديلات خاصة بالمنطقة دي بس
 * (session.regionSettings[regionId]، بتتحفظ من زر «تعديل» في إنترو المنطقة).
 */
export function effectiveSettings(session, regionId) {
  return normalizeSessionSettings({
    ...(session?.settings || {}),
    ...((regionId && session?.regionSettings?.[regionId]) || {}),
  });
}

/** رقم سري فتح "اعدادات الادمن" (يتغيّر من هنا). */
export const ADMIN_PASSWORD = "123";

export const TIMER_DEFAULT_SECONDS = 30;
export const TIMER_MIN_SECONDS = 5;
export const TIMER_MAX_SECONDS = 600;
export const TIMER_POLICY_OPTIONS = [
  { id: "fixed", name: "ثابت للكل" },
  { id: AUTO, name: "تلقائي" },
];

/**
 * إعدادات المؤقت الفعلية لمنطقة: { enabled, seconds, modeActive }.
 * المؤقت شغّال افتراضيًا وبشكل ثابت في كل المناطق (بمدة الجلسة). مود المؤقت
 * الخاص بالمنطقة (region.timer.enabled) هو اللي بيعدّل المدة أو بيوقف العداد
 * (region.timer.stopped) — وبيأثر بس لو حالة المؤقت في الجلسة «تلقائي». لو المود
 * مقفول بيفضل المؤقت العادي زي ما هو. ولو «اخفاء مؤقت الأسئلة» مفعّل مفيش مؤقت.
 */
export function resolveTimerConfig(settings, regionConfig) {
  const s = normalizeSessionSettings(settings);
  if (s.hideTimer) return { enabled: false, seconds: s.timerSeconds, modeActive: false };
  const mode = regionConfig?.timer;
  if (isAuto(s.timerPolicy) && mode?.enabled === true) {
    if (mode.stopped) return { enabled: false, seconds: s.timerSeconds, modeActive: true };
    return { enabled: true, seconds: mode.seconds || s.timerSeconds, modeActive: true };
  }
  return { enabled: true, seconds: s.timerSeconds, modeActive: false };
}

/**
 * بيانات الحالات (Status Effects) — أيقونة + نص مختصر يظهر كـtooltip عند
 * الـhover، يُستخدم في نفس المكان في: صندوق المساعدات وقت السؤال، الـ
 * Scoreboard الدائم، ومكتبة المساعدين وقت اختيار التأثير الفوري.
 * ملحوظة: "كرة الثلج" ماليهاش أيقونة دائمة على الـScoreboard لأنها مجرد
 * تعديل يدوي لقيمة نقاط السؤال القادم، مش حالة "ظاهرة" مستمرة.
 */
export const STATUS_EFFECTS_META = {
  sleep: { icon: "💤", label: "نوم", tooltip: "نائم — هيفقد دوره تلقائيًا في المرة الجاية" },
  freeze: {
    icon: "❄",
    label: "تجميد",
    tooltip: "مجمّد — مش هيقدر يجاوب على سؤاله فيخسر نقاطه، بس لسه يقدر يستخدم أي مساعدة يجرب بيها حظه",
  },
  stun: { icon: "⚡", label: "صاعقة", tooltip: "لن تتمكن من استخدام اي مساعدات لهذا الدور" },
  shield: { icon: "🛡", label: "حماية", tooltip: "محمي لعدد من الأسئلة القادمة" },
  zonya: { icon: "⏳", label: "زونيا", tooltip: "المؤقت متوقف تمامًا — مش بيعدّ لحد ما التأثير يخلص" },
  ghost: { icon: "🏃", label: "جوست", tooltip: "المؤقت بيقل أسرع (1.5 ثانية في كل ثانية)" },
  exhaust: { icon: "🥱", label: "إرهاق", tooltip: "المؤقت بيقل أبطأ (0.5 ثانية في كل ثانية)" },
  charmChooser: { icon: "🔗", label: "صاحب التأثير", tooltip: "صاحب التأثير" },
  charmTarget: { icon: "🔗", label: "مربوط", tooltip: "تم ربطه باللاعب صاحب الرابط" },
};
/** ألوان مقترحة يختار منها صاحب المشروع لون كل فريق/لاعب */
export const TEAM_COLOR_PALETTE = [
  "#e2453c", // أحمر
  "#4fa8e0", // أزرق
  "#2fbf5f", // أخضر
  "#d4af37", // ذهبي
  "#a56cd6", // بنفسجي
  "#e0812f", // برتقالي
  "#3ad0c4", // تركواز
  "#e05c9d", // وردي
  "#5b5fe8", // نيلي
  "#b8e62e", // ليموني
  "#a0693a", // بني
  "#cfd6df", // فضي
];
