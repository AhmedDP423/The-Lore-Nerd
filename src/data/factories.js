import { uid } from "../utils/id";
import { QUESTION_TYPES } from "./constants";

/**
 * سؤال فاضي بالشكل القياسي المتفق عليه في الـ Data Model (قسم 12 من الـSpec).
 * الحقول الخاصة بكل نوع (images/bonus/choices/items) بتتضاف فاضية بغض النظر
 * عن النوع الحالي، عشان لو الأدمن غيّر نوع السؤال بعدين تفضل الحقول جاهزة.
 */
export function createEmptyQuestion(type = QUESTION_TYPES.TEXT) {
  return {
    id: uid("q"),
    type,
    header: "أجب ما يلي:",
    questionText: "",
    answerText: "",
    points: 1,
    difficulty: "medium", // easy | medium | hard — يُستخدم لفلترة إعداد صعوبة الجلسة
    hint: "",
    explanation: "",
    // نوع "image"
    images: [], // [{ before: dataUrl, after?: dataUrl }]
    bonus: null, // { questionText, answerText, image?, points }
    // نوع "mcq" — صورة السؤال (كلها اختيارية): قبل الإجابة، وبعد اختيار الإجابة
    // الصحيحة، وبعد اختيار أي إجابة خاطئة.
    mcqImage: { before: null, afterCorrect: null, afterWrong: null },
    // نوع "mcq" — الأول دائمًا الصحيح وقت الإدخال، كل اختيار ممكن يكون له صورة
    choices: [
      { text: "", image: null },
      { text: "", image: null },
      { text: "", image: null },
      { text: "", image: null },
    ],
    // نوع "ordering" — صورة مرفقة اختيارية: قبل الإجابة وبعد الإجابة (بعد «انتهيت من الترتيب»)
    orderingImage: { before: null, after: null },
    // نوع "ordering" — بالترتيب الصحيح وقت الإدخال، كل عنصر ممكن يكون له صورة
    items: [
      { text: "", image: null },
      { text: "", image: null },
    ],
  };
}

/**
 * أنواع التأثير الفوري لأي خيار داخل فقاعة كلام الشخصية المساعدة.
 * التأثير يتطبّق فور الضغط على الزر مباشرة (مش فور استدعاء الشخصية).
 *  - "none": مفيش تأثير برمجي، النص بس (يسيب التقدير للـGame Master يدويًا).
 *  - "points": تعديل نقاط فوري ومباشر على السكوربورد (+/-)، حسب scope.
 *  - "freeze": تفعيل حالة تجميد (Freeze) على المتسابق (حسب scope: نفسه/مستهدف).
 *  - "stun": تفعيل حالة صاعقة (Lightning) — تقفل المساعدات تمامًا هذا الدور
 *    (حسب scope: نفسه/كل الباقيين/مستهدف — دي بقت الطريقة الوحيدة لمنع
 *    استخدام المساعدات، الخيار القديم "blockAssists" اتلغى ودُمج هنا).
 *  - "sleep": تفعيل حالة نوم — يفقد المتسابق دوره القادم بالكامل تلقائيًا.
 *  - "shield": حماية لعدد أسئلة محدد (حسب scope: نفسه/كل الباقيين/مستهدف).
 *  - "snowball": يغيّر نقاط السؤال القادم لمتسابق مستهدف لقيمة ثابتة محددة.
 *  - "charm": افتتان — يربط المتسابق الحالي (💖) بمتسابق مستهدف (❤) لحد ما
 *    يخلص دوره القادم.
 *  - "revealHint": كشف تلميحة السؤال فورًا (مجانًا، بدون استهلاك كارت التلميحة).
 *  - "revealAnswer": كشف الإجابة الصحيحة كاملة فورًا.
 *  - "swapQuestion": استبدال السؤال الحالي بسؤال عشوائي فورًا (مجانًا).
 *  - "zonya": حالة زونيا — المؤقت يقف تمامًا (لعدد أسئلة محدد).
 *  - "ghost": حالة جوست — المؤقت يقل أسرع (1.5× لعدد أسئلة محدد).
 *  - "exhaust": حالة إرهاق — المؤقت يقل أبطأ (0.5× لعدد أسئلة محدد).
 *  - "timeAdjust": تلاعب بالوقت — يزوّد/ينقّص ثواني من مؤقت السؤال (timeDelta).
 */
export const HELPER_EFFECT_KINDS = [
  "none",
  "points",
  "freeze",
  "stun",
  "sleep",
  "shield",
  "snowball",
  "charm",
  "revealHint",
  "revealAnswer",
  "swapQuestion",
  "zonya",
  "ghost",
  "exhaust",
  "timeAdjust",
];

/**
 * نطاق تطبيق التأثير:
 *  - "self": على المتسابق صاحب الدور (اللي استدعى الشخصية).
 *  - "all": على كل المتسابقين بالتساوي (متاح لـ points بس).
 *  - "target": يفتح نافذة اختيار متسابق، ويطبّق عليه هو بالتحديد.
 */
export const HELPER_EFFECT_SCOPES = ["self", "all", "target"];

export function createEmptyHelperEffect() {
  return {
    kind: "none",
    scope: "self",
    pointsDelta: 0,
    includeSelfInAll: true,
  };
}

/**
 * خيار (زر) داخل فقاعة كلام الشخصية. كل شخصية جديدة بتتولد بخيار واحد
 * افتراضي نصه "حسناً" (زي ما هو محدد في نظام الإضافة).
 */
export function createEmptyHelperChoice(text = "") {
  return {
    id: uid("choice"),
    text,
    image: null, // صورة مصغّرة اختيارية جنب الخيار
    replyText: "", // الرد النصي التالي اللي تتحول له الفقاعة فور الضغط
    effect: createEmptyHelperEffect(),
    extraEffects: [], // تأثيرات إضافية لنفس الاختيار (نفس شكل effect)
    // «شخصية ثابتة» (على مستوى الاختيار): لو الاختيار ده اتضغط وهو مفعّل، فقاعة الشخصية
    // تفضل ظاهرة في أدوار نفس اللاعب لحد ما تنتهي مدتها.
    pinned: false,
    pinnedDurationType: "turns", // "turns" | "untilLeaveRegion"
    pinnedTurns: 3,
  };
}

/**
 * شخصية مساعدة (Champion). regionIds بتحدد في أي مناطق تظهر (تقدر تحتوي
 * "runeterra" عشان تظهر في كل المناطق دفعة واحدة). كل شخصية لازم يكون
 * عندها خيار واحد على الأقل داخل فقاعة كلامها (choices).
 */
export function createEmptyHelper() {
  return {
    id: uid("helper"),
    name: "",
    image: null, // dataUrl
    regionIds: [], // مناطق الظهور، ممكن تحتوي "runeterra"
    aramOk: true, // مناسب لمود أرام (لو مقفول مبتظهرش فيه)
    runeterraOk: true, // مناسب لمود رونتيرا (لو مقفول مبتظهرش فيه)
    dialogue: "", // النص الحواري الأساسي اللي يظهر في الفقاعة عند الاستدعاء
    choices: [createEmptyHelperChoice("حسناً")],
  };
}

export function createEmptyBonus() {
  return {
    questionText: "",
    answerText: "",
    image: null, // صورة قبل إجابة البونص (اختياري)
    imageAfter: null, // صورة بعد إجابة البونص (اختياري)
    points: 1,
  };
}
