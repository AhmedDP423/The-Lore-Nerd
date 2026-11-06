/**
 * مكتبة الـ Modes الجاهزة في النظام.
 * كل منطقة تحتفظ بحالة enabled/disabled + config خاصة بيها لكل mode (انظر
 * data/regions.js وdata/defaultData.js). منطق تطبيق كل Mode على بنك
 * الأسئلة موجود في utils/modeEngine.js.
 *
 * assistBehavior بيحدد سلوك نظام المساعدات وقت اختيار هذا الـMode للجلسة
 * (يُستخدم فقط لو سياسة مساعدات الجلسة كانت "تلقائي" — غير كده بتتحكم
 * سياسة الجلسة نفسها في كل المناطق، انظر ASSIST_POLICY في data/constants.js):
 *  - "normal": مساعدة واحدة من كل نوع لكل متسابق لكل منطقة (السلوك الافتراضي).
 *  - "open"  : كل المساعدات متاحة بحرية في كل سؤال بدون حد أقصى.
 *  - "locked": المساعدات مقفولة تمامًا في هذه المنطقة.
 */
export const ASSIST_BEHAVIOR = {
  NORMAL: "normal",
  OPEN: "open",
  LOCKED: "locked",
};

export const SYSTEM_MODES = [
  {
    id: "default",
    name: "الافتراضي",
    description: "الترتيب الطبيعي التصاعدي حسب نقاط الأسئلة (1 → 2 → 3 ...).",
    assistBehavior: ASSIST_BEHAVIOR.NORMAL,
  },
  {
    id: "all_negative",
    name: "كله سالب",
    description: "كل الأسئلة تُعرض بنقاط سالبة فقط.",
    assistBehavior: ASSIST_BEHAVIOR.NORMAL,
  },
  {
    id: "harmony",
    name: "الانسجام",
    description: "كل الأسئلة بنفس عدد النقاط، بدون تفرقة في الصعوبة.",
    assistBehavior: ASSIST_BEHAVIOR.NORMAL,
  },
  {
    id: "open_assists",
    name: "المساعدات المفتوحة",
    description: "كل المساعدات الثلاثة متاحة بحرية لكل متسابق في كل سؤال، بدون حد استخدام واحد.",
    assistBehavior: ASSIST_BEHAVIOR.OPEN,
  },
  {
    id: "no_assists",
    name: "بدون مساعدات",
    description: "المساعدات مقفولة تمامًا في هذه المنطقة، مفيش تلميحة ولا مساعد ولا استبدال.",
    assistBehavior: ASSIST_BEHAVIOR.LOCKED,
  },
];

export function getModeById(modeId) {
  return SYSTEM_MODES.find((m) => m.id === modeId);
}

export function getAssistBehavior(modeId) {
  return getModeById(modeId)?.assistBehavior || ASSIST_BEHAVIOR.NORMAL;
}

export const DEFAULT_MODE_ID = "default";
