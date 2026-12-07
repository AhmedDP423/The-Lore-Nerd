import { buildDefaultState, buildDefaultPlayerIcons, buildDefaultIconGroups, STORAGE_SCHEMA_VERSION } from "../data/defaultData";
import { SYSTEM_MODES } from "../data/modes";
import { normalizeSessionSettings } from "../data/constants";

const STORAGE_KEY = "dahih_alolly_quiz_state_v1";

/**
 * تطبيع دفاعي: لو فيه أسئلة MCQ/ترتيب قديمة كانت choices/items عندها نصوص
 * بسيطة (قبل إضافة دعم الصور لكل اختيار/عنصر)، نحولها هنا لنفس شكل
 * {text, image} الحالي بدل ما تتكسر شاشة العرض أو الأدمن.
 * كمان: نوع السؤال "image" اتلغى ودُمج داخل "text" (الصور والبونص بقوا
 * حقول اختيارية على نفس نوع السؤال النصي بدل ما يكونوا نوع منفصل) — أي
 * سؤال قديم متخزّن بنوع "image" بيتحول هنا لـ"text" تلقائيًا بدون أي
 * فقدان بيانات (الصور والبونص كانت دايمًا موجودة كحقول مشتركة أصلاً).
 */
function normalizeQuestionBanks(regionsData) {
  for (const region of Object.values(regionsData)) {
    if (!Array.isArray(region.questionBank)) continue;
    for (const q of region.questionBank) {
      if (q.type === "image") q.type = "text";
      if (q.difficulty === undefined) q.difficulty = "medium";
      if (Array.isArray(q.choices)) {
        q.choices = q.choices.map((c) =>
          typeof c === "string" ? { text: c, image: null } : c
        );
      }
      if (Array.isArray(q.items)) {
        q.items = q.items.map((it) =>
          typeof it === "string" ? { text: it, image: null } : it
        );
      }
    }
  }
  return regionsData;
}

/**
 * يضمن إن كل منطقة عندها إدخال enabled/disabled لكل الـModes الموجودة حاليًا
 * في النظام (حتى لو الحالة المحفوظة قديمة وماكانش فيها Modes لسه متضافة
 * وقتها زي "المساعدات المفتوحة" و"بدون مساعدات"). آمن يتنفّذ في كل تحميل.
 * وكمان يضمن وجود "config" لكل Mode (خصوصًا "الانسجام" اللي بقى محتاج قيمة
 * نقاط ثابتة تُكتب يدويًا بدل ما تُحسب تلقائيًا كمتوسط) — لو مفيش قيمة
 * متخزّنة قبل كده، بنحسبها مرة واحدة من متوسط أسئلة المنطقة الحالية (نفس
 * منطق النظام القديم) عشان التجربة ما تتغيرش فجأة لأصحاب البيانات القديمة.
 */
function ensureRegionModesComplete(regionsData) {
  for (const region of Object.values(regionsData)) {
    if (!Array.isArray(region.modes)) region.modes = [];
    for (const mode of SYSTEM_MODES) {
      if (!region.modes.some((m) => m.modeId === mode.id)) {
        region.modes.push({ modeId: mode.id, enabled: false, config: {} });
      }
    }
    for (const m of region.modes) {
      if (!m.config) m.config = {};
      if (m.modeId === "harmony" && !m.config.harmonyPoints) {
        const bank = region.questionBank || [];
        if (bank.length > 0) {
          const avg =
            bank.reduce((sum, q) => sum + Math.abs(q.points || 0), 0) / bank.length;
          m.config.harmonyPoints = Math.max(1, Math.round(avg));
        } else {
          m.config.harmonyPoints = 5;
        }
      }
    }
  }
  return regionsData;
}

/**
 * يحوّل أي شكل قديم من كائن "تأثير" (حقول منفصلة زي pointsDelta/revealHint
 * كـ booleans مباشرة) لشكل effect الموحّد الحالي {kind, scope, pointsDelta}.
 */
function legacyFieldsToEffect(obj) {
  if (obj?.pointsDelta) {
    return { kind: "points", scope: "self", pointsDelta: obj.pointsDelta };
  }
  if (obj?.revealHint) return { kind: "revealHint", scope: "self", pointsDelta: 0 };
  if (obj?.swapQuestion) return { kind: "swapQuestion", scope: "self", pointsDelta: 0 };
  if (obj?.blockOtherAssists) return { kind: "blockAssists", scope: "all", pointsDelta: 0 };
  return { kind: "none", scope: "self", pointsDelta: 0 };
}

function normalizeChoice(c) {
  const choice = { ...c };
  if (choice.replyText === undefined) choice.replyText = choice.closingText || "";
  delete choice.closingText;

  if (!choice.effect) {
    choice.effect = legacyFieldsToEffect(choice);
  } else {
    // "منع استخدام المساعدات" اتلغى تمامًا ودُمج جوه "صعقة" (نفس الأثر
    // بالظبط) — أي بيانات قديمة بالنوع ده بتتحول هنا تلقائيًا لـ"stun".
    const kind = choice.effect.kind === "blockAssists" ? "stun" : choice.effect.kind || "none";
    choice.effect = {
      ...choice.effect,
      kind,
      scope: choice.effect.scope || "self",
      pointsDelta: choice.effect.pointsDelta || 0,
      includeSelfInAll:
        choice.effect.includeSelfInAll === undefined ? true : choice.effect.includeSelfInAll,
    };
  }
  // تأثيرات إضافية لنفس الاختيار (غير التأثير الأساسي)
  choice.extraEffects = (Array.isArray(choice.extraEffects) ? choice.extraEffects : [])
    .filter(Boolean)
    .map((e) => ({
      ...e,
      kind: e.kind === "blockAssists" ? "stun" : e.kind || "none",
      scope: e.scope || "self",
      pointsDelta: e.pointsDelta || 0,
      includeSelfInAll: e.includeSelfInAll === undefined ? true : e.includeSelfInAll,
    }));
  delete choice.pointsDelta;
  delete choice.revealHint;
  delete choice.swapQuestion;
  delete choice.blockOtherAssists;

  if (choice.text === undefined || choice.text === null) choice.text = "حسناً";
  if (choice.image === undefined) choice.image = null;
  return choice;
}

/**
 * يحوّل مكتبة المساعدين (أيًا كان شكلها القديم: helpText بسيط، أو
 * mainText/persistent/تأثيرات منفصلة) لنفس شكل النظام الحالي بالظبط:
 * name/title/image/regionIds/dialogue/choices[{text,image,replyText,effect}].
 * بيحافظ على كل نص وكل تأثير موجود فعليًا بدون أي فقدان بيانات.
 */
export function normalizeHelpers(helpers) {
  return (helpers || []).map((h) => {
    const helper = { ...h };

    // حقل "اللقب" اتلغى تمامًا من نموذج البيانات — أي بيانات قديمة فيها
    // القيمة دي بتتشال هنا بدل ما تفضل متخزّنة من غير أي استخدام.
    delete helper.title;
    if (helper.dialogue === undefined) helper.dialogue = helper.mainText || helper.helpText || "";
    delete helper.mainText;
    delete helper.helpText;
    delete helper.persistent;

    // «شخصية ثابتة» بقت على مستوى كل اختيار (choice) مش الشخصية كلها. بيانات قديمة
    // فيها الإعداد على مستوى الشخصية بتتنسخ لكل اختيارات الشخصية دي (نفس السلوك القديم).
    const legacyPin =
      helper.pinned === true
        ? {
            pinned: true,
            pinnedDurationType: helper.pinnedDurationType || "turns",
            pinnedTurns: helper.pinnedTurns || 3,
          }
        : null;
    delete helper.pinned;
    delete helper.pinnedDurationType;
    delete helper.pinnedTurns;

    let choices = Array.isArray(helper.choices) ? helper.choices : [];

    if (choices.length === 0) {
      // شكل قديم جدًا: التأثيرات كانت على مستوى الشخصية نفسها مباشرة
      choices = [
        {
          id: `${helper.id}_choice_migrated`,
          text: "حسناً",
          image: null,
          replyText: helper.dialogue || "",
          effect: legacyFieldsToEffect(helper),
        },
      ];
    } else {
      choices = choices.map(normalizeChoice);
    }

    delete helper.pointsDelta;
    delete helper.revealHint;
    delete helper.swapQuestion;
    delete helper.blockOtherAssists;

    helper.choices = choices.map((c) => {
      const next = { ...c };
      if (next.pinned === undefined) {
        next.pinned = Boolean(legacyPin);
        next.pinnedDurationType = legacyPin?.pinnedDurationType || "turns";
        next.pinnedTurns = legacyPin?.pinnedTurns || 3;
      } else {
        next.pinned = Boolean(next.pinned);
        if (!next.pinnedDurationType) next.pinnedDurationType = "turns";
        if (!next.pinnedTurns) next.pinnedTurns = 3;
      }
      return next;
    });
    if (!Array.isArray(helper.regionIds)) helper.regionIds = [];
    if (helper.aramOk === undefined) helper.aramOk = true;
    if (helper.runeterraOk === undefined) helper.runeterraOk = true;
    return helper;
  });
}

/**
 * ترحيل من الإصدار 1 (المساعدين مخزّنين جوه كل منطقة على حدة) للإصدار 2
 * (مكتبة مساعدين عامة واحدة، كل مساعد ليه regionIds). بيحافظ على كل
 * المساعدين الموجودين بدون أي فقدان، وبيربط كل واحد منهم بالمنطقة اللي
 * كان متخزّن فيها أصلًا.
 */
function migrateV1ToV2(parsed) {
  const helpers = [];
  for (const region of Object.values(parsed.regionsData || {})) {
    if (Array.isArray(region.helperPool)) {
      for (const oldHelper of region.helperPool) {
        helpers.push({
          id: oldHelper.id,
          name: oldHelper.name || "",
          image: oldHelper.image || null,
          regionIds: [region.id],
          dialogue: oldHelper.helpText || "",
          choices: [],
        });
      }
      delete region.helperPool;
    }
  }
  parsed.helpers = helpers;

  parsed.version = 2;
  return parsed;
}

/**
 * يطبّق كل خطوات الترحيل/التطبيع الدفاعي على أي كائن حالة خام (سواء جاي من
 * localStorage أو من ملف نسخة احتياطية مستوردة يدويًا)، ويرجّع حالة نظيفة
 * متوافقة مع الإصدار الحالي دايمًا.
 */
function normalizeParsedState(parsed) {
  if (!parsed || typeof parsed !== "object" || !parsed.regionsData) {
    return null;
  }

  if (!parsed.introTexts) parsed.introTexts = {};

  if (!parsed.globalAssets) {
    parsed.globalAssets = buildDefaultState().globalAssets;
  }

  if (!parsed.version || parsed.version < 2) {
    parsed = migrateV1ToV2(parsed);
  }

  // أيقونات اللاعبين (أُضيفت في 0.0.20) — نسخ قديمة من غيرها بتاخد الافتراضية.
  if (!Array.isArray(parsed.playerIcons)) parsed.playerIcons = buildDefaultPlayerIcons();
  // مجموعات الأيقونات (أُضيفت بعد 0.0.20): نسخ قديمة بتبدأ من غير مجموعات.
  if (!Array.isArray(parsed.playerIconGroups)) {
    parsed.playerIconGroups = [];
    parsed.playerIcons = parsed.playerIcons.map((i) => ({ ...i, groupId: null }));
  }
  {
    const groupIds = new Set(parsed.playerIconGroups.map((g) => g.id));
    parsed.playerIcons = parsed.playerIcons.map((i) => ({
      ...i,
      groupId: i.groupId && groupIds.has(i.groupId) ? i.groupId : null,
    }));
  }
  // أيقونات من غير اسم ملف (قديمة) بتاخد اسم من معرّفها عشان فحص التكرار.
  parsed.playerIcons = parsed.playerIcons.map((i) => ({
    ...i,
    name: i.name || String(i.id || "").replace(/^icon_/, ""),
  }));

  if (!Array.isArray(parsed.helpers)) parsed.helpers = [];
  parsed.helpers = normalizeHelpers(parsed.helpers);
  // خيار "تفعيل Mode في كل المناطق تلقائيًا" اتلغى تمامًا من النظام — أي
  // بيانات قديمة فيها الحقل ده بتتشال هنا.
  delete parsed.globalModeSettings;

  ensureRegionModesComplete(parsed.regionsData);
  normalizeQuestionBanks(parsed.regionsData);

  const legacyTimer = (parsed.version || 0) < 14;

  // إضافات هذه النسخة: جملة ترحيبية لكل منطقة + تفعيل نزاع القبائل حصريًا
  // للفريليورد — أي منطقة قديمة من غير الحقول دي بتتكمّل بقيم افتراضية آمنة.
  for (const region of Object.values(parsed.regionsData)) {
    if (!region.welcomeMessage) region.welcomeMessage = { title: "", text: "" };
    if (region.tribalWarfareEnabled === undefined) region.tribalWarfareEnabled = false;
    // مؤقت الأسئلة ووضع الرهان لكل منطقة (أُضيفوا في 0.0.20)
    if (!region.timer) region.timer = { enabled: false, stopped: false, seconds: null };
    if (region.betting === undefined) region.betting = false;
    if (!region.bettingMessage) region.bettingMessage = { title: "", text: "" };
    region.timer = { stopped: false, title: "", text: "", ...region.timer };
    // ترحيل (v14): المؤقت بقى شغّال افتراضيًا في كل المناطق، ومود المؤقت هو اللي
    // بيعدّل المدة أو يوقف العداد. أي بيانات أقدم من 14 بتتحوّل لنفس السلوك:
    //  - المؤقت كان مقفول في المنطقة → المود مفعّل + «إيقاف المؤقت».
    //  - كان مفعّل بمدة خاصة → المود مفعّل بنفس المدة.
    //  - كان مفعّل بالوضع العادي → المود مقفول (المؤقت العادي بيفضل زي ما هو).
    if (legacyTimer) {
      const old = region.timer;
      if (old.enabled === false) {
        region.timer = { ...old, enabled: true, stopped: true };
      } else if (old.seconds) {
        region.timer = { ...old, enabled: true, stopped: false };
      } else {
        region.timer = { ...old, enabled: false, stopped: false };
      }
    }
  }

  // خيار رفع خريطة رونتيرا اتلغى تمامًا (الخريطة أصل ثابت في النظام دلوقتي)
  delete parsed.globalAssets.mapBackground;
  delete parsed.globalAssets.mapBackgroundUnmarked;

  // جلسة قديمة كانت شغّالة قبل إضافة نزاع القبائل/تتبّع الافتتان — نكمّلها
  // بالقيم الافتراضية الآمنة بدل ما تتكسر.
  if (parsed.session) {
    if (parsed.session.activeTribalWarfare === undefined) {
      parsed.session.activeTribalWarfare = null;
    }
    // «رابط»: الشكل القديم (targetId / targetIds + turnsLeft واحد) بقى targets: [{ id, turnsLeft }]
    const oc = parsed.session.activeCharm;
    if (oc && !oc.targets) {
      const ids = oc.targetIds || (oc.targetId ? [oc.targetId] : []);
      parsed.session.activeCharm = {
        chooserId: oc.chooserId,
        targets: ids.map((id) => ({ id, turnsLeft: oc.turnsLeft || 1 })),
      };
    }
    if (parsed.session.activeCharm === undefined) {
      parsed.session.activeCharm = null;
    }
    if (parsed.session.pinnedHelpers === undefined) {
      parsed.session.pinnedHelpers = {};
    }
    if (parsed.session.mapTurnIndex === undefined) {
      parsed.session.mapTurnIndex = 0;
    }
  }

  // جلسة قديمة كانت شغّالة قبل إضافة إعدادات الجلسة (صعوبة/ترتيب/عدد
  // أسئلة/سياسة مساعدات) — نكمّلها بالقيم الافتراضية بدل ما تتكسر.
  // (وكمان بيحوّل القيم القديمة: "مغامرة" ← "تلقائي"، timerEnabled ← hideTimer، إلخ.)
  if (parsed.session) {
    parsed.session.settings = normalizeSessionSettings(parsed.session.settings);
  }

  parsed.version = STORAGE_SCHEMA_VERSION;
  return parsed;
}

/**
 * تحميل الحالة من localStorage. لو مفيش حاجة متخزنة أو الداتا تالفة أو
 * الإصدار قديم بشكل غير متوافق، يرجع الحالة الافتراضية بدل ما التطبيق يكسر.
 * أي بيانات من إصدار أقدم (أسئلة/مساعدين/إعدادات) بتتحوّل تلقائيًا للشكل
 * الجديد بدل ما تتصفّر — الغرض إن صاحب المشروع محتاج يفضل شغله محفوظ دايمًا.
 */
export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildDefaultState();

    const normalized = normalizeParsedState(JSON.parse(raw));
    return normalized || buildDefaultState();
  } catch (err) {
    console.warn("تعذّرت قراءة بيانات المسابقة المحفوظة، سيتم البدء من جديد.", err);
    return buildDefaultState();
  }
}

/**
 * تحليل نص JSON من ملف نسخة احتياطية مستورد يدويًا، وتطبيع/ترحيل نفس خطوات
 * loadState بالظبط. يرجع null لو الملف مش صالح بدل ما يكسر التطبيق.
 */
/**
 * ملفات النسخة الاحتياطية بقت بتحتوي على الحالة + الصور المرتبطة بيها مع
 * بعض (عشان الصور بقت متخزّنة في IndexedDB منفصلة عن باقي الحالة، ولازم
 * تتصدّر/تتسترجع مع بعض عشان محدش يلاقي صوره ناقصة بعد استيراد نسخة قديمة).
 * لسه بيدعم الصيغة القديمة (ملف الحالة مباشرة من غير غلاف) للتوافق مع نسخ
 * احتياطية اتصدّرت قبل التحديث ده.
 */
export function parseBackupJson(rawJsonString) {
  try {
    const parsed = JSON.parse(rawJsonString);
    // ملف مساعدين فقط (من «استيراد/تصدير مساعدين»): مفيهوش مناطق ولا أي بيانات تانية
    if (parsed && parsed.__kind === "lol-quiz-backup" && parsed.__scope === "helpers") {
      return {
        state: { regionsData: {}, helpers: normalizeHelpers(parsed.state?.helpers) },
        images: parsed.images || {},
        cropRects: parsed.cropRects || {},
        scope: "helpers",
      };
    }
    if (parsed && parsed.__kind === "lol-quiz-backup") {
      return {
        scope: parsed.__scope || null,
        state: normalizeParsedState(parsed.state),
        images: parsed.images || {},
        cropRects: parsed.cropRects || {},
      };
    }
    // صيغة قديمة: الملف نفسه هو الحالة مباشرة (من غير صور IndexedDB)
    return { state: normalizeParsedState(parsed), images: {} };
  } catch (err) {
    console.error("ملف النسخة الاحتياطية غير صالح.", err);
    return null;
  }
}

/** حفظ الحالة كاملة في localStorage. */
export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    // الحالة الأكثر شيوعًا للفشل هنا: تخطي حجم التخزين المسموح به
    // (غالبًا بسبب صور base64 كبيرة جدًا في بنك الأسئلة/المساعدين).
    console.error("فشل حفظ بيانات المسابقة في localStorage.", err);
  }
}

/**
 * الحالة بعد «حذف كل البيانات»: الأسئلة والمساعدين وإعدادات المناطق (الـModes، الإنترو، المؤقت،
 * الرهان، نزاع القبائل) ونصوص الإنترو والجلسة بترجع للوضع الأولي.
 * أيقونات اللاعبين (ومجموعاتها) وخلفيات المناطق والأصول العامة بتفضل زي ما هي.
 */
export function buildClearedState(state) {
  const fresh = buildDefaultState();
  const regionsData = {};
  for (const [id, region] of Object.entries(state.regionsData || {})) {
    const base = fresh.regionsData[id];
    regionsData[id] = base ? { ...base, assets: region.assets || base.assets } : region;
  }
  return {
    ...fresh,
    regionsData,
    playerIcons: state.playerIcons,
    playerIconGroups: state.playerIconGroups,
    globalAssets: state.globalAssets || {},
    imagesMigrated: state.imagesMigrated,
  };
}

export { STORAGE_KEY };
