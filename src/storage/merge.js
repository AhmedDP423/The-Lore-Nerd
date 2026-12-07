/**
 * دمج الأسئلة/المساعدين المستوردين من ملف نسخة احتياطية مع اللي عندك:
 *  - العنصر بنفس الكود (id) موجود بالفعل → بيتبدّل بالنسخة المستوردة لو محتواه اتغيّر، وإلا بيتحسب مكرر.
 *  - الكود مش موجود → بيتضاف.
 *  - أي حاجة عندك وملهاش وجود في الملف بتفضل زي ما هي (مفيش حذف خالص).
 *  - الإعدادات والخلفيات والأيقونات والجلسة مش بتتأثر.
 */
const IMAGE_REF_RE = /idb:\/\/[^"\\]+/g;

export function collectImageRefs(value) {
  return new Set((JSON.stringify(value).match(IMAGE_REF_RE) || []).map((r) => r));
}

const norm = (v) => String(v ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const textOf = (x) => norm(typeof x === "object" && x ? x.text : x);

/** بصمة محتوى السؤال (للتعرّف على الأسئلة المكررة حتى لو كودها مختلف). */
function questionKey(q) {
  return [
    q.type,
    norm(q.questionText),
    norm(q.answerText),
    (q.choices || []).map(textOf).join("|"),
    (q.items || []).map(textOf).join("|"),
  ].join("¦");
}

function helperKey(h) {
  return [norm(h.name), norm(h.dialogue), (h.choices || []).map((c) => norm(c.text)).join("|")].join("¦");
}

/**
 * دمج عناصر مستوردة في قايمة موجودة:
 *  - نفس الكود + نفس المحتوى → مكرر (متضافش).
 *  - نفس الكود + محتوى مختلف → اتعدّل (بيتبدّل في مكانه).
 *  - كود جديد بس نفس المحتوى لعنصر موجود → مكرر (متضافش).
 *  - غير كده → جديد (بيتضاف).
 */
function mergeById(existing, incoming, keyOf) {
  const list = [...existing];
  let added = 0;
  let updated = 0;
  let duplicates = 0;
  const touched = [];
  const keys = new Set(list.map(keyOf));
  for (const item of incoming || []) {
    if (!item || !item.id) continue;
    const idx = list.findIndex((x) => x.id === item.id);
    if (idx >= 0) {
      if (JSON.stringify(list[idx]) !== JSON.stringify(item)) {
        list[idx] = item;
        updated += 1;
        touched.push(item);
        keys.add(keyOf(item));
      } else {
        duplicates += 1;
      }
    } else if (keys.has(keyOf(item))) {
      duplicates += 1;
    } else {
      list.push(item);
      keys.add(keyOf(item));
      added += 1;
      touched.push(item);
    }
  }
  return { list, added, updated, duplicates, touched };
}

/** scope: "questions" | "helpers" | "all" */
export function mergeIncoming(state, incoming, scope = "all") {
  const summary = {
    addedQuestions: 0,
    updatedQuestions: 0,
    duplicateQuestions: 0,
    addedHelpers: 0,
    updatedHelpers: 0,
    duplicateHelpers: 0,
  };
  const touched = [];

  const regionsData = { ...state.regionsData };
  if (scope !== "helpers") {
    for (const [rid, inRegion] of Object.entries(incoming?.regionsData || {})) {
      const region = regionsData[rid];
      if (!region) continue;
      const res = mergeById(region.questionBank, inRegion.questionBank, questionKey);
      summary.addedQuestions += res.added;
      summary.updatedQuestions += res.updated;
      summary.duplicateQuestions += res.duplicates;
      touched.push(...res.touched);
      if (res.added || res.updated) regionsData[rid] = { ...region, questionBank: res.list };
    }
  }

  let helpers = state.helpers || [];
  if (scope !== "questions") {
    const hres = mergeById(helpers, incoming?.helpers, helperKey);
    summary.addedHelpers = hres.added;
    summary.updatedHelpers = hres.updated;
    summary.duplicateHelpers = hres.duplicates;
    touched.push(...hres.touched);
    helpers = hres.list;
  }

  return {
    state: { ...state, regionsData, helpers },
    summary,
    imageRefs: collectImageRefs(touched),
  };
}


/**
 * تطبيق ملف البداية (seed) المدمج مع التطبيق على حالة موجودة (أو فاضية لأول مرة):
 *  - الأسئلة والمساعدين: دمج بالكود (الجديد بيتضاف، المتغيّر بيتحدّث، اللي صنعه المستخدم بنفسه بيفضل).
 *  - إعدادات المناطق (الـModes والخلفيات والإنترو) والأصول العامة والنصوص: من ملف البداية.
 *  - أيقونات اللاعبين ومجموعاتها: بتاعة الملف (الأيقونات بمجموعاتها) + أي أيقونات أو مجموعات
 *    أضافها المستخدم بنفسه.
 *  - الجلسة وإعداداتها مش بتتأثر.
 *
 * keepBackgrounds: لو الزائر حاطط خلفية لمنطقة، بتفضل خلفيته (بنستخدمها في «استعادة عناصر اللعبة»
 * عشان الاستعادة ماتغيّرش الخلفيات).
 */
export function applySeedState(state, seed, { keepBackgrounds = false } = {}) {
  const merged = mergeIncoming(state, seed, "all").state;

  const regionsData = {};
  for (const [rid, region] of Object.entries(merged.regionsData)) {
    const sr = seed.regionsData?.[rid];
    if (!sr) {
      regionsData[rid] = region;
      continue;
    }
    const next = { ...region, ...sr, questionBank: region.questionBank };
    if (keepBackgrounds && region.assets?.background) {
      next.assets = { ...(sr.assets || {}), background: region.assets.background };
    }
    regionsData[rid] = next;
  }

  const seedIcons = Array.isArray(seed.playerIcons) ? seed.playerIcons : [];
  const seedIconIds = new Set(seedIcons.map((i) => i.id));
  const playerIcons = seedIcons.length
    ? [...seedIcons, ...(merged.playerIcons || []).filter((i) => !seedIconIds.has(i.id))]
    : merged.playerIcons;

  // المجموعات لازم تتدمج مع الأيقونات: الأيقونة بتشاور على مجموعتها بالـ id، ولو المجموعة مش
  // موجودة في الحالة بيتشال ارتباط الأيقونة بيها وتبقى «بدون مجموعة» (ودي كانت المشكلة).
  const seedGroups = Array.isArray(seed.playerIconGroups) ? seed.playerIconGroups : null;
  const seedGroupIds = new Set((seedGroups || []).map((g) => g.id));
  const playerIconGroups = seedGroups
    ? [...seedGroups, ...(merged.playerIconGroups || []).filter((g) => !seedGroupIds.has(g.id))]
    : merged.playerIconGroups;

  return {
    ...merged,
    regionsData,
    playerIcons,
    playerIconGroups,
    globalAssets: seed.globalAssets ? { ...merged.globalAssets, ...seed.globalAssets } : merged.globalAssets,
    introTexts: { ...(merged.introTexts || {}), ...(seed.introTexts || {}) },
  };
}
