import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { modeAssetKey } from "../audio/tracks.js";
import { mergeIncoming } from "../storage/merge.js";
import { loadState, saveState, buildClearedState, parseBackupJson } from "../storage/storage";
import { prepareBundledSeed, loadBundledSeed, markSeedApplied, setSeedOptOut, writeSeedToProject } from "../storage/seed.js";
import { applySeedState } from "../storage/merge.js";
import { hydrateImageCache, pruneStoredImages, restoreImagesFromBackup, restoreCropRects, migrateInlineImagesToStore, migrateIdbImagesToFiles, migrateLegacyCroppedFiles } from "../storage/imageCache";
import { uid } from "../utils/id";
import { pickRandom, shuffle } from "../utils/shuffle";
import {
  buildRegionOrder,
  computeSinglePoints,
  getQuestionById,
  selectRegionQuestionPool,
  filterBankByDifficulty,
  distributeByPoints,
} from "../utils/modeEngine";
import { SYSTEM_MODES, DEFAULT_MODE_ID, getAssistBehavior, ASSIST_BEHAVIOR } from "../data/modes";
import {
  ASSIST_TYPES,
  ASSIST_POLICY,
  DEFAULT_SESSION_SETTINGS,
  normalizeSessionSettings,
  effectiveSettings,
  isAuto,
} from "../data/constants";
import { aramPackPoints } from "../utils/aramBridge.js";
import { preloadImages, essentialImageRefs } from "../utils/preload.js";
import "../styles/mobile.css"; // تنسيقات الموبايل (بتتغلّب على global.css)
import { RUNETERRA_ID, ARAM_ID, TIEBREAKER_ID, TIEBREAKER_QUESTIONS_PER_PLAYER } from "../data/regions";

const GameStateContext = createContext(null);

/* =======================================================================
 * Reducer: بيانات المناطق (Admin) — أسئلة / Modes / أصول بصرية
 * ===================================================================== */
function regionsReducer(regionsData, action) {
  const region = regionsData[action.regionId];
  if (!region && action.type !== "RESET_ALL") return regionsData;

  switch (action.type) {
    case "ADD_QUESTION": {
      const updated = {
        ...region,
        questionBank: [...region.questionBank, action.question],
      };
      return { ...regionsData, [region.id]: updated };
    }

    case "UPDATE_QUESTION": {
      const updated = {
        ...region,
        questionBank: region.questionBank.map((q) =>
          q.id === action.questionId ? { ...q, ...action.patch } : q
        ),
      };
      return { ...regionsData, [region.id]: updated };
    }

    case "DELETE_QUESTION": {
      const updated = {
        ...region,
        questionBank: region.questionBank.filter(
          (q) => q.id !== action.questionId
        ),
      };
      return { ...regionsData, [region.id]: updated };
    }

    case "TOGGLE_MODE": {
      const targetMode = region.modes.find(
        (m) => m.modeId === action.modeId
      );
      if (!targetMode) return regionsData;

      // الـMode الافتراضي شغّال دايمًا ومينفعش يتقفل
      if (targetMode.modeId === DEFAULT_MODE_ID) return regionsData;

      const updated = {
        ...region,
        modes: region.modes.map((m) =>
          m.modeId === action.modeId ? { ...m, enabled: !m.enabled } : m
        ),
      };
      return { ...regionsData, [region.id]: updated };
    }

    case "SET_MODE_CONFIG": {
      const updated = {
        ...region,
        modes: region.modes.map((m) =>
          m.modeId === action.modeId
            ? { ...m, config: { ...m.config, ...action.patch } }
            : m
        ),
      };
      return { ...regionsData, [region.id]: updated };
    }

    case "SET_REGION_ASSET": {
      const updated = {
        ...region,
        assets: { ...region.assets, [action.key]: action.dataUrl },
      };
      return { ...regionsData, [region.id]: updated };
    }

    case "SET_REGION_WELCOME_MESSAGE": {
      const updated = { ...region, welcomeMessage: action.welcomeMessage };
      return { ...regionsData, [region.id]: updated };
    }

    case "SET_REGION_TIMER": {
      const updated = {
        ...region,
        timer: { enabled: false, stopped: false, seconds: null, ...(region.timer || {}), ...action.patch },
      };
      return { ...regionsData, [region.id]: updated };
    }

    case "SET_REGION_BETTING_MESSAGE": {
      return { ...regionsData, [region.id]: { ...region, bettingMessage: action.message } };
    }

    case "SET_REGION_BETTING": {
      return { ...regionsData, [region.id]: { ...region, betting: Boolean(action.enabled) } };
    }

    case "SET_TRIBAL_WARFARE_ENABLED": {
      const updated = { ...region, tribalWarfareEnabled: action.enabled };
      return { ...regionsData, [region.id]: updated };
    }

    default:
      return regionsData;
  }
}

/* =======================================================================
 * Reducer: مكتبة المساعدين العامة (state.helpers)
 * ===================================================================== */
function helpersReducer(helpers, action) {
  switch (action.type) {
    case "ADD_HELPER":
      return [...helpers, action.helper];
    case "UPDATE_HELPER":
      return helpers.map((h) =>
        h.id === action.helperId ? { ...h, ...action.patch } : h
      );
    case "DELETE_HELPER":
      return helpers.filter((h) => h.id !== action.helperId);
    default:
      return helpers;
  }
}

/* =======================================================================
 * Reducer: جلسة اللعب (Session)
 * ===================================================================== */
function emptyAssistFlags() {
  return { hint: false, helper: false, swap: false };
}

function fullAssistFlags() {
  return { hint: true, helper: true, swap: true };
}

function emptyStatusEffects() {
  return {
    freeze: false,
    freezeTurnsLeft: 0,
    stun: false,
    stunTurnsLeft: 0,
    sleep: false,
    sleepTurnsLeft: 0,
    shieldQuestionsLeft: 0,
    snowballValue: null,
    // حالات المؤقت: زونيا (إيقاف) / جوست (أسرع) / إرهاق (أبطأ) — بعدد أسئلة
    zonya: false,
    zonyaTurnsLeft: 0,
    ghost: false,
    ghostTurnsLeft: 0,
    exhaust: false,
    exhaustTurnsLeft: 0,
    // تلاعب بالوقت مؤجّل للاعب (ثواني +/-) بيتطبّق على مؤقت سؤاله القادم
    timeAdjust: 0,
  };
}

function ensureParticipantAssistBucket(usedAssists, participantId, regionId) {
  const forParticipant = usedAssists[participantId] || {};
  if (forParticipant[regionId]) return usedAssists;
  return {
    ...usedAssists,
    [participantId]: {
      ...forParticipant,
      [regionId]: emptyAssistFlags(),
    },
  };
}

/** الـModes اللي بتدخل الاختيار العشوائي: الافتراضي (دايمًا) + المفعّلة يدويًا. */
function getEffectiveEnabledModes(region) {
  const list = region.modes.filter((m) => m.enabled || m.modeId === DEFAULT_MODE_ID);
  return list.some((m) => m.modeId === DEFAULT_MODE_ID)
    ? list
    : [{ modeId: DEFAULT_MODE_ID, enabled: true, config: {} }, ...list];
}

function setParticipantAssists(usedAssists, participantId, regionId, flags) {
  const updated = ensureParticipantAssistBucket(usedAssists, participantId, regionId);
  return {
    ...updated,
    [participantId]: { ...updated[participantId], [regionId]: flags },
  };
}

/**
 * أسئلة مؤهّلة لـ"استبدال السؤال": لم تظهر قبل كده خلال الجلسة (seenQuestionIds)
 * وليست مجدولة لاحقًا في ترتيب المنطقة الحالية. في رونتيرا بتتجمع من كل المناطق.
 * @returns {{ sourceRegionId: string, question: object }[]}
 */
export function getFreshSwapCandidates(session, regionsData, regionId) {
  const progress = session?.regionProgress?.[regionId];
  if (!progress) return [];
  const keyOf = (src, id) => `${src}:${id}`;
  const scheduled = new Set(
    progress.order.map((o) => keyOf(o.sourceRegionId || regionId, o.questionId))
  );
  const isAram = regionId === ARAM_ID;
  const sources = regionId === RUNETERRA_ID || isAram ? Object.keys(regionsData) : [regionId];
  const difficulty = effectiveSettings(session, regionId).difficulty;
  // «أرام»: الاستبدال بسؤال من نفس مستوى صعوبة السؤال الحالي
  const currentEntry = progress.order[progress.currentIndex];
  const aramLevel = isAram && currentEntry
    ? (regionsData[currentEntry.sourceRegionId]?.questionBank.find((q) => q.id === currentEntry.questionId)?.difficulty || "medium")
    : null;
  const out = [];
  for (const src of sources) {
    // نفس درجة الصعوبة المختارة في إعداد الجلسة (أو كل الدرجات لو «تلقائي»)
    let bank = isAram
      ? (regionsData[src]?.questionBank || []).filter((q) => (q.difficulty || "medium") === aramLevel)
      : filterBankByDifficulty(regionsData[src]?.questionBank || [], difficulty);
    const seen = session.seenQuestionIds?.[src] || [];
    for (const q of bank) {
      if (seen.includes(q.id) || scheduled.has(keyOf(src, q.id))) continue;
      out.push({ sourceRegionId: src, question: q });
    }
  }
  return out;
}

/**
 * يلغي دخول منطقة لسه ماتلعبش فيها أي سؤال (الرجوع من الإنترو): بيرجّع أسئلتها
 * «لم تظهر» وبيمسح ترتيبها، عشان تتبني من جديد لما حد يدخلها تاني.
 */
function releaseUnplayedRegion(session, rid) {
  const prog = session.regionProgress[rid];
  if (!prog || prog.currentIndex !== 0) return null;
  const seen = { ...(session.seenQuestionIds || {}) };
  const mixed = { ...(session.mixedSeenIds || {}) };
  for (const o of prog.order) {
    const src = o.sourceRegionId || rid;
    seen[src] = (seen[src] || []).filter((id) => id !== o.questionId);
    if (mixed[src]) mixed[src] = mixed[src].filter((id) => id !== o.questionId);
  }
  const regionProgress = { ...session.regionProgress };
  delete regionProgress[rid];
  const regionModeAssignment = { ...session.regionModeAssignment };
  delete regionModeAssignment[rid];
  return {
    ...session,
    seenQuestionIds: seen,
    mixedSeenIds: mixed,
    regionProgress,
    regionModeAssignment,
    aram: rid === ARAM_ID ? { active: false, eliminated: [] } : session.aram,
  };
}

/* =======================================================================
 * «أرام»
 * ===================================================================== */
const ARAM_LEVELS = ["easy", "medium", "hard"];
/** لو مستوى مفيهوش أسئلة كفاية، بنكمّل من أقرب مستوى (سهلة ← متوسطة ← صعبة). */
const ARAM_FALLBACK = {
  easy: ["medium", "hard"],
  medium: ["hard", "easy"],
  hard: ["medium", "easy"],
};

function enterAram(session, regionsData, settings) {
  const seen = session.seenQuestionIds || {};
  const total = Math.max(3, settings.mixedQuestions ?? settings.questionsPerRegion ?? 9);

  // كل الأسئلة مقسّمة بمستوى الصعوبة (اللي ماظهرتش قبل كده الأول)
  const byLevel = { easy: [], medium: [], hard: [] };
  for (const r of Object.values(regionsData)) {
    for (const q of r.questionBank) {
      const lvl = byLevel[q.difficulty || "medium"] ? q.difficulty || "medium" : "medium";
      // أي سؤال ظهر في الجلسة قبل كده مينفعش يظهر في أرام
      if ((seen[r.id] || []).includes(q.id)) continue;
      byLevel[lvl].push({ regionId: r.id, question: q });
    }
  }
  for (const lvl of ARAM_LEVELS) {
    byLevel[lvl] = shuffle(byLevel[lvl]);
  }

  // عدد الأسئلة بيتقسم على المستويات الثلاثة (الباقي بيروح للأسهل أولاً)
  const base = Math.floor(total / 3);
  const extra = total % 3;
  const want = { easy: base + (extra > 0 ? 1 : 0), medium: base + (extra > 1 ? 1 : 0), hard: base };

  const sections = {};
  const shortage = {};
  for (const lvl of ARAM_LEVELS) {
    sections[lvl] = byLevel[lvl].splice(0, want[lvl]);
    shortage[lvl] = want[lvl] - sections[lvl].length;
  }
  for (const lvl of ARAM_LEVELS) {
    for (const from of ARAM_FALLBACK[lvl]) {
      if (shortage[lvl] <= 0) break;
      const taken = byLevel[from].splice(0, shortage[lvl]);
      sections[lvl].push(...taken);
      shortage[lvl] -= taken.length;
    }
  }

  const chosen = ARAM_LEVELS.flatMap((lvl) => sections[lvl]);
  if (chosen.length === 0) {
    return { ...session, regionModeAssignment: { ...session.regionModeAssignment, [ARAM_ID]: "aram_mixed" } };
  }
  const order = chosen.map((c) => ({
    questionId: c.question.id,
    displayPoints: c.question.points,
    sourceRegionId: c.regionId,
  }));

  const newSeen = { ...seen };
  const newMixed = { ...(session.mixedSeenIds || {}) };
  for (const c of chosen) {
    newSeen[c.regionId] = [...(newSeen[c.regionId] || []), c.question.id];
    newMixed[c.regionId] = [...(newMixed[c.regionId] || []), c.question.id];
  }

  let usedAssists = session.usedAssists;
  for (const p of session.participants) {
    usedAssists = setParticipantAssists(usedAssists, p.id, ARAM_ID, emptyAssistFlags());
  }

  return {
    ...session,
    usedAssists,
    aram: { active: true, eliminated: [], lives: {}, losses: [] },
    regionModeAssignment: { ...session.regionModeAssignment, [ARAM_ID]: "aram_mixed" },
    regionProgress: {
      ...session.regionProgress,
      [ARAM_ID]: { order, currentIndex: 0, modeMeta: {} },
    },
    seenQuestionIds: newSeen,
    mixedSeenIds: newMixed,
  };
}

/* =======================================================================
 * «كسر التعادل»
 * ===================================================================== */

/** نتيجة كسر التعادل المحفوظة بتتطبّق بس لو بتخص نفس لاعبي المركز الأول بالظبط (غير كده بتتجاهل). */
function validTiebreakOrder(session, topGroup) {
  const order = session?.tiebreakOrder;
  if (!order || !topGroup) return null;
  const flat = order.flat();
  const topIds = new Set(topGroup.map((p) => p.id));
  return flat.length === topIds.size && flat.every((id) => topIds.has(id)) ? order : null;
}

/**
 * ترتيب المتسابقين في مراكز حسب النقاط (الأعلى = المركز الأول). المتعادلون
 * بياخدوا نفس المركز والمركز اللي بعدهم هو التالي مباشرة (1,2,2,3). ولو في نتيجة
 * «كسر تعادل» محفوظة (session.tiebreakOrder) وبتخص نفس لاعبي المركز الأول
 * الحاليين بالظبط، المركز الأول بيتفكّ على مراكز حسب نتيجتها (الفايز أولاً).
 * @returns {{ place: number, participants: object[] }[]}
 */
export function rankParticipants(session) {
  if (!session || session.participants.length === 0) return [];

  const sorted = [...session.participants].sort((a, b) => b.score - a.score);
  const groups = [];
  let i = 0;
  while (i < sorted.length) {
    const score = sorted[i].score;
    const tied = [];
    while (i < sorted.length && sorted[i].score === score) {
      tied.push(sorted[i]);
      i++;
    }
    groups.push(tied);
  }

  const order = validTiebreakOrder(session, groups[0]);
  if (order) {
    const byId = new Map(groups[0].map((p) => [p.id, p]));
    groups.splice(0, 1, ...order.map((ids) => ids.map((id) => byId.get(id))));
  }

  const decidedGroups = order ? order.length : 0; // أول N مجموعة اتحددت بكسر تعادل
  // المراكز متتالية (1، 2، 3...) حتى لو في أكتر من لاعب في نفس المركز.
  return groups.map((g, gi) => ({ place: gi + 1, participants: g, byTiebreak: gi < decidedGroups }));
}

function startTiebreak(session, regionsData) {
  if (!session) return session;
  const top = rankParticipants(session)[0]?.participants || [];
  if (top.length < 2) return session;
  const ids = top.map((p) => p.id);

  // أسئلة «صعبة» فقط من كل المناطق، ومفيش أي سؤال ظهر قبل كده (في اللعب العادي
  // أو في جولات كسر تعادل سابقة) بيتكرر.
  const seen = session.seenQuestionIds || {};
  const usedKeys = new Set(session.tiebreak?.usedKeys || []);
  const pool = [];
  for (const r of Object.values(regionsData)) {
    for (const q of r.questionBank) {
      const key = `${r.id}:${q.id}`;
      if ((q.difficulty || "medium") !== "hard") continue;
      if ((seen[r.id] || []).includes(q.id) || usedKeys.has(key)) continue;
      pool.push({ regionId: r.id, question: q, key });
    }
  }
  const shuffled = shuffle(pool);

  // 3 أسئلة لكل متعادل؛ لو الأسئلة المتاحة أقل، بنقلل بالتساوي بين الكل (عشان العدل).
  const wanted = ids.length * TIEBREAKER_QUESTIONS_PER_PLAYER;
  const count = Math.floor(Math.min(wanted, shuffled.length) / ids.length) * ids.length;
  if (count < ids.length) return session;
  const picked = shuffled.slice(0, count);

  // الأسئلة بتتوزع على المتعادلين بالتناوب، وكل سؤال بنقطة واحدة (+1) أيًّا كانت نقاطه الأصلية.
  const order = picked.map((item, idx) => ({
    questionId: item.question.id,
    displayPoints: 1,
    sourceRegionId: item.regionId,
    participantId: ids[idx % ids.length],
  }));

  // ترتيب كسر تعادل سابق لنفس مجموعة المتعادلين على النقاط (لو موجود)، عشان
  // الجولة الجديدة تفكّ المجموعة المتنافسة بس وتسيب اللي خرجوا في أماكنهم.
  const maxScore = Math.max(...session.participants.map((p) => p.score));
  const baseOrder = validTiebreakOrder(
    session,
    session.participants.filter((p) => p.score === maxScore)
  );

  // نقاط المتعادلين بتبدأ من الصفر طول الجولة، ونقاطهم الأصلية محفوظة (snapshot).
  const snapshot = {};
  for (const p of session.participants) {
    if (ids.includes(p.id)) snapshot[p.id] = p.score;
  }
  const participants = session.participants.map((p) => (p.id in snapshot ? { ...p, score: 0 } : p));
  const firstIdx = participants.findIndex((p) => p.id === order[0].participantId);

  const newSeen = { ...seen };
  for (const item of picked) {
    newSeen[item.regionId] = [...(newSeen[item.regionId] || []), item.question.id];
  }

  return {
    ...session,
    participants,
    currentTurnIndex: firstIdx >= 0 ? firstIdx : session.currentTurnIndex,
    // مفيش افتتان ولا قبائل في كسر التعادل
    activeCharm: null,
    activeTribalWarfare: null,
    seenQuestionIds: newSeen,
    regionModeAssignment: { ...session.regionModeAssignment, [TIEBREAKER_ID]: "tiebreaker" },
    regionProgress: {
      ...session.regionProgress,
      [TIEBREAKER_ID]: { order, currentIndex: 0, modeMeta: {} },
    },
    tiebreak: {
      active: true,
      round: baseOrder ? (session.tiebreak?.round || 0) + 1 : 1,
      participantIds: ids,
      snapshot,
      baseOrder,
      // مجموع نقاط كل متعادل عبر جولات نفس كسر التعادل (بيتضاف للفايز في الآخر)
      accum: baseOrder ? session.tiebreak?.accum || {} : {},
      usedKeys: [...usedKeys, ...picked.map((i) => i.key)],
      winnerId: null,
    },
  };
}

/** يرجّع نقاط المتعادلين لقيمها قبل الجولة. */
function restoreTiebreakScores(session) {
  const snap = session.tiebreak?.snapshot || {};
  return session.participants.map((p) => (p.id in snap ? { ...p, score: snap[p.id] } : p));
}

function cancelTiebreak(session) {
  if (!session?.tiebreak?.active) return session;
  const regionProgress = { ...session.regionProgress };
  delete regionProgress[TIEBREAKER_ID];
  const regionModeAssignment = { ...session.regionModeAssignment };
  delete regionModeAssignment[TIEBREAKER_ID];
  return {
    ...session,
    participants: restoreTiebreakScores(session),
    regionProgress,
    regionModeAssignment,
    tiebreak: { ...session.tiebreak, active: false, round: Math.max(0, session.tiebreak.round - 1) },
  };
}

function advanceTiebreak(session, progress, isLast) {
  const tb = session.tiebreak;
  if (!tb?.active) return session;

  if (!isLast) {
    const nextIndex = progress.currentIndex + 1;
    const nextEntry = progress.order[nextIndex];
    const turnIdx = session.participants.findIndex((p) => p.id === nextEntry?.participantId);
    return {
      ...session,
      currentTurnIndex: turnIdx >= 0 ? turnIdx : session.currentTurnIndex,
      regionProgress: {
        ...session.regionProgress,
        [TIEBREAKER_ID]: { ...progress, currentIndex: nextIndex },
      },
    };
  }

  // نهاية الجولة: نقاط كل لاعب في الجولة (بدأت من صفر) بترتّبهم من الأعلى للأقل.
  const roundScore = (id) => session.participants.find((p) => p.id === id)?.score ?? 0;
  const accum = { ...(tb.accum || {}) };
  const byScore = new Map();
  for (const id of tb.participantIds) {
    const d = roundScore(id);
    accum[id] = (accum[id] || 0) + d;
    byScore.set(d, [...(byScore.get(d) || []), id]);
  }
  const subgroups = [...byScore.entries()].sort((a, b) => b[0] - a[0]).map(([, ids]) => ids);

  const regionProgress = { ...session.regionProgress };
  delete regionProgress[TIEBREAKER_ID];
  const regionModeAssignment = { ...session.regionModeAssignment };
  delete regionModeAssignment[TIEBREAKER_ID];
  const restored = restoreTiebreakScores(session);

  // في فايز (أول مجموعة فيها لاعب واحد): نقاطه في كسر التعادل بتتضاف لمجموعه
  // الأساسي (على الأقل نقطة، عشان يبان إنه جاب نقاط أكتر)، وباقي المتعادلين
  // بيرجعوا لنقاطهم الأصلية.
  if (subgroups[0].length === 1) {
    const winnerId = subgroups[0][0];
    const bonus = Math.max(1, accum[winnerId] || 0);
    return {
      ...session,
      participants: restored.map((p) => (p.id === winnerId ? { ...p, score: p.score + bonus } : p)),
      regionProgress,
      regionModeAssignment,
      tiebreakOrder: null,
      tiebreak: { ...tb, active: false, accum: {}, winnerId },
    };
  }

  // لسه مفيش فايز: النقاط ترجع زي ما كانت، ونحفظ الترتيب (اللي خسروا بيتحطوا
  // تحت)، والجولة الجاية بتبقى بين اللي فضلوا متعادلين بس.
  const tiebreakOrder = tb.baseOrder ? [...subgroups, ...tb.baseOrder.slice(1)] : subgroups;
  return {
    ...session,
    participants: restored,
    regionProgress,
    regionModeAssignment,
    tiebreakOrder,
    tiebreak: { ...tb, active: false, accum },
  };
}

function sessionReducer(session, action, regionsData) {
  switch (action.type) {
    case "START_SESSION": {
      const participants = action.participants.map((p) => ({
        id: uid("p"),
        name: p.name,
        color: p.color,
        iconId: p.iconId || null,
        score: 0,
      }));
      return {
        participants,
        usedAssists: {},
        currentTurnIndex: 0,
        // دور منفصل تمامًا عن currentTurnIndex — خاص بس باختيار المنطقة
        // التالية على الخريطة (بيتقدّم كل ما نرجع للخريطة من منطقة، مش
        // مرتبط بترتيب الإجابة على الأسئلة إطلاقًا).
        mapTurnIndex: 0,
        completedRegions: [],
        regionModeAssignment: {},
        regionProgress: {},
        statusEffects: {},
        activeCharm: null, // { chooserId, targets: [{ id, turnsLeft }] } | null
        // { regionId, assignments: { participantId: tribeId } } | null — بيتصفّر
        // تلقائيًا بمجرد الرجوع للخريطة (انظر actions.exitToMap / REOPEN_REGION).
        activeTribalWarfare: null,
        pinnedHelpers: {}, // { participantId: { helper, resolved, durationType, turnsLeft } }
        seenQuestionIds: {},
        usedHelperIds: [],
        aram: { active: false, eliminated: [] },
        // أسئلة ظهرت في رونتيرا/أرام (مينفعش تظهر في المناطق العادية، والعكس)
        mixedSeenIds: {},
        settings: normalizeSessionSettings(action.settings),
      };
    }

    case "END_SESSION":
      return null;

    // آخر شاشة كان فيها اللاعبين — بتتحفظ مع الجلسة عشان نكمّل منها لو البرنامج
    // اتقفل فجأة (انظر نافذة "استكمال المباراة" في الشاشة الرئيسية).
    case "SET_LAST_ROUTE":
      if (!session) return session;
      return { ...session, lastRoute: { screen: action.screen, params: action.params || {} } };

    case "ADD_POINTS": {
      if (!session) return session;
      let participants = session.participants.map((p) =>
        p.id === action.participantId ? { ...p, score: p.score + action.delta } : p
      );

      // نزاع القبائل: أي تعديل نقاط لعضو في قبيلة بينعكس تلقائيًا على باقي
      // أعضاء نفس القبيلة (نفس القيمة بالظبط، زيادة أو نقصان).
      const tribeId = session.activeTribalWarfare?.assignments?.[action.participantId];
      if (tribeId) {
        participants = participants.map((p) =>
          p.id !== action.participantId &&
          session.activeTribalWarfare.assignments[p.id] === tribeId
            ? { ...p, score: p.score + action.delta }
            : p
        );
      }

      // «رابط»: علامة بصرية فقط، مفيش مشاركة نقاط.

      return { ...session, participants };
    }

    // أرام ورونتيرا معزولين: أي تأثير برّه بيتركن وقت الدخول ويرجع وقت الخروج، وأي تأثير جوه بيتمسح.
    case "ENTER_ISOLATED": {
      if (!session || session.isolation) return session;
      const { regionId } = action;
      const resumed = session.regionProgress?.[regionId]?.currentIndex > 0;
      return {
        ...session,
        isolation: {
          regionId,
          statusEffects: session.statusEffects,
          activeCharm: session.activeCharm || null,
          activeTribalWarfare: session.activeTribalWarfare || null,
          pinnedHelpers: session.pinnedHelpers || {},
          currentTurnIndex: session.currentTurnIndex,
        },
        statusEffects: {},
        activeCharm: null,
        activeTribalWarfare: null,
        pinnedHelpers: {},
        currentTurnIndex: (resumed ? session.isolatedTurns?.[regionId] : null) ?? session.currentTurnIndex,
        aram:
          regionId === ARAM_ID && session.regionProgress?.[ARAM_ID] && !session.completedRegions.includes(ARAM_ID)
            ? { ...session.aram, active: true }
            : session.aram,
      };
    }

    case "LEAVE_ISOLATED": {
      if (!session?.isolation) return session;
      const { regionId, ...saved } = session.isolation;
      return {
        ...session,
        ...saved,
        isolation: null,
        isolatedTurns: { ...session.isolatedTurns, [regionId]: session.currentTurnIndex },
        aram: { ...session.aram, active: false },
      };
    }

    case "ENTER_REGION": {
      if (!session) return session;
      const { regionId } = action;
      const alreadyAssigned = session.regionModeAssignment[regionId];
      if (alreadyAssigned) {
        return session;
      }

      const settings = effectiveSettings(session, regionId);

      // رونتيرا مش منطقة حقيقية عندها بنك أسئلة خاص بيها — كل سؤال جاي من
      // منطقة عشوائية مختلفة من بنك أسئلتها هي، بنقاطه الأصلية زي ما هي
      // (بدون أي تأثير من أي Mode)، وبتحمل خلفية/شعار منطقتها وقت العرض.
      if (regionId === ARAM_ID) {
        return enterAram(session, regionsData, settings);
      }

      if (regionId === RUNETERRA_ID) {
        const seenByRegion = session.seenQuestionIds || {};
        let candidates = [];
        for (const r of Object.values(regionsData)) {
          // أي سؤال ظهر في الجلسة قبل كده (في أي منطقة أو في أرام) مينفعش يظهر هنا
          const seen = seenByRegion[r.id] || [];
          for (const q of filterBankByDifficulty(r.questionBank, settings.difficulty)) {
            if (!seen.includes(q.id)) candidates.push({ regionId: r.id, question: q });
          }
        }
        candidates = shuffle(candidates);
        const toEntry = (c) => ({
          questionId: c.question.id,
          displayPoints: c.question.points,
          sourceRegionId: c.regionId,
        });
        const wanted = settings.mixedQuestions ?? settings.questionsPerRegion;
        let chosen = candidates.slice(0, wanted);
        let order = chosen.map(toEntry);

        // «تطبيق نظام توزيع نقاط الأسئلة»: دفعات بنفس النقاط لكل اللاعبين
        if (settings.pointsDistribution) {
          const extras = candidates.slice(wanted).map(toEntry);
          order = distributeByPoints(order, session.participants.length, extras);
          const byKey = new Map(candidates.map((c) => [`${c.regionId}:${c.question.id}`, c]));
          candidates = order.map((o) => byKey.get(`${o.sourceRegionId}:${o.questionId}`)).filter(Boolean);
        } else {
          candidates = chosen;
        }

        const newSeenByRegion = { ...seenByRegion };
        const newMixed = { ...(session.mixedSeenIds || {}) };
        for (const c of candidates) {
          newSeenByRegion[c.regionId] = [...(newSeenByRegion[c.regionId] || []), c.question.id];
          newMixed[c.regionId] = [...(newMixed[c.regionId] || []), c.question.id];
        }

        let usedAssists = session.usedAssists;
        for (const p of session.participants) {
          usedAssists = setParticipantAssists(usedAssists, p.id, regionId, emptyAssistFlags());
        }

        return {
          ...session,
          usedAssists,
          regionModeAssignment: { ...session.regionModeAssignment, [regionId]: "runeterra_mixed" },
          regionProgress: {
            ...session.regionProgress,
            [regionId]: { order, currentIndex: 0, modeMeta: {} },
          },
          seenQuestionIds: newSeenByRegion,
          mixedSeenIds: newMixed,
        };
      }

      const region = regionsData[regionId];
      const enabledModes = getEffectiveEnabledModes(region);
      // لو الإعدادات اتعدّلت في الإنترو (قبل أي سؤال) بنحافظ على نفس الـMode المتحدد قبل كده
      const keptModeId = session.keptModes?.[regionId];
      const chosenModeId =
        keptModeId && enabledModes.some((m) => m.modeId === keptModeId)
          ? keptModeId
          : pickRandom(enabledModes)?.modeId || DEFAULT_MODE_ID;
      const modeConfig =
        region.modes.find((m) => m.modeId === chosenModeId)?.config || {};

      const previouslySeen = session.seenQuestionIds?.[regionId] || [];
      // أسئلة ظهرت في رونتيرا/أرام مينفعش تظهر هنا
      const mixedSeen = session.mixedSeenIds?.[regionId] || [];
      const availableBank = region.questionBank.filter((q) => !mixedSeen.includes(q.id));
      const pool = selectRegionQuestionPool(availableBank, settings, previouslySeen);
      let { order, meta } = buildRegionOrder(chosenModeId, pool, modeConfig);
      // «تطبيق نظام توزيع نقاط الأسئلة»: دفعات بنفس النقاط لكل اللاعبين، وأي
      // نقص بيتعوّض من باقي أسئلة المنطقة (بنفس درجة الصعوبة المختارة).
      if (settings.pointsDistribution) {
        const poolIds = new Set(pool.map((q) => q.id));
        const extraQuestions = filterBankByDifficulty(availableBank, settings.difficulty)
          .filter((q) => !poolIds.has(q.id))
          // الأسئلة اللي ماظهرتش قبل كده الأول
          .sort((a, b) => Number(previouslySeen.includes(a.id)) - Number(previouslySeen.includes(b.id)));
        const extras = extraQuestions.map((q) => ({
          questionId: q.id,
          displayPoints: computeSinglePoints(chosenModeId, q, meta),
        }));
        order = distributeByPoints(order, session.participants.length, extras);
      }

      let usedAssists = session.usedAssists;
      for (const p of session.participants) {
        usedAssists = setParticipantAssists(usedAssists, p.id, regionId, emptyAssistFlags());
      }

      const { [regionId]: _usedKept, ...keptModes } = session.keptModes || {};
      return {
        ...session,
        usedAssists,
        keptModes,
        regionModeAssignment: {
          ...session.regionModeAssignment,
          [regionId]: chosenModeId,
        },
        regionProgress: {
          ...session.regionProgress,
          [regionId]: { order, currentIndex: 0, modeMeta: meta },
        },
        seenQuestionIds: {
          ...session.seenQuestionIds,
          [regionId]: [...previouslySeen, ...order.map((o) => o.questionId)],
        },
      };
    }

    case "ADVANCE_QUESTION": {
      if (!session) return session;
      const { regionId, isLast } = action;
      const progress = session.regionProgress[regionId];
      if (!progress) return session;

      // «كسر التعادل»: مفيش تأثيرات حالة ولا مساعدات ولا دور خريطة — الدور بيتحدد
      // من صاحب السؤال التالي في الترتيب، وآخر سؤال بيحسم الجولة.
      if (regionId === TIEBREAKER_ID) {
        return advanceTiebreak(session, progress, isLast);
      }

      let statusEffects = session.statusEffects;
      let activeCharm = session.activeCharm || null;
      let pinnedHelpers = session.pinnedHelpers || {};

      // اللاعب اللي دوره بينتهي دلوقتي: نستهلك درع/كرة ثلج بتاعته، وننقص عدد
      // الأدوار المتبقية لتجميد/صعقة لو مفعّلين عليه (وتتصفّر تمامًا لو
      // وصلت صفر)، ونفكّ تأثير الافتتان لو هو كان "الهدف" (بما إن دوره
      // القادم كده خلص).
      const outgoing = session.participants[session.currentTurnIndex];
      if (outgoing) {
        const outgoingFx = statusEffects[outgoing.id];
        if (outgoingFx) {
          const patch = {};
          let changed = false;
          if (outgoingFx.shieldQuestionsLeft > 0 || outgoingFx.snowballValue != null) {
            patch.shieldQuestionsLeft = Math.max(0, outgoingFx.shieldQuestionsLeft - 1);
            patch.snowballValue = null;
            changed = true;
          }
          if (outgoingFx.freeze) {
            const left = Math.max(0, (outgoingFx.freezeTurnsLeft || 1) - 1);
            patch.freezeTurnsLeft = left;
            patch.freeze = left > 0;
            changed = true;
          }
          if (outgoingFx.stun) {
            const left = Math.max(0, (outgoingFx.stunTurnsLeft || 1) - 1);
            patch.stunTurnsLeft = left;
            patch.stun = left > 0;
            changed = true;
          }
          // حالات المؤقت (زونيا/جوست/إرهاق): بتخلص بعد عدد الأسئلة المحدد
          for (const key of ["zonya", "ghost", "exhaust"]) {
            if (outgoingFx[key]) {
              const left = Math.max(0, (outgoingFx[`${key}TurnsLeft`] || 1) - 1);
              patch[`${key}TurnsLeft`] = left;
              patch[key] = left > 0;
              changed = true;
            }
          }
          if (changed) {
            statusEffects = { ...statusEffects, [outgoing.id]: { ...outgoingFx, ...patch } };
          }
        }
        // «رابط»: مدة كل لاعب مربوط بتنتهي لما دوره هو يخلص (والتأثير عليه هو بس بينتهي)
        if (activeCharm && activeCharm.targets?.some((t) => t.id === outgoing.id)) {
          const targets = activeCharm.targets
            .map((t) => (t.id === outgoing.id ? { ...t, turnsLeft: (t.turnsLeft || 1) - 1 } : t))
            .filter((t) => t.turnsLeft > 0);
          activeCharm = targets.length > 0 ? { ...activeCharm, targets } : null;
        }

        // شخصية مثبتة بمدة "عدد أدوار محدد" لنفس اللاعب اللي دوره بينتهي —
        // ننقص العداد، وتختفي فورًا لما يوصل صفر. مدة "لحد ما نخرج من
        // المنطقة" ما بتتأثرش هنا خالص (بتتصفّر فقط عند الرجوع للخريطة).
        const outgoingPinned = pinnedHelpers[outgoing.id];
        if (outgoingPinned && outgoingPinned.durationType === "turns") {
          const left = Math.max(0, (outgoingPinned.turnsLeft ?? 1) - 1);
          if (left <= 0) {
            pinnedHelpers = { ...pinnedHelpers };
            delete pinnedHelpers[outgoing.id];
          } else {
            pinnedHelpers = {
              ...pinnedHelpers,
              [outgoing.id]: { ...outgoingPinned, turnsLeft: left },
            };
          }
        }
      }

      // الدور التالي — لو اللاعب اللي جاي دوره "نايم"، يتخطى تلقائيًا (وتتصفّر
      // حالة نومه) وينتقل الدور للي بعده، لحد ما نلاقي حد صاحي (أو نلف على
      // كل المشاركين مرة واحدة كحد أقصى أمانًا من أي حلقة لا نهائية).
      // «أرام»: اللي جاوب غلط بيخسر ويخرج، واللاعبين اللي خسروا بيتخطّاهم الدور.
      // ولو معاه قلب (من health pack) بيستهلك قلب بدل ما يخرج فورًا.
      let aram = session.aram || { active: false, eliminated: [] };
      if (regionId === ARAM_ID) {
        const answered = progress.currentIndex + 1; // عدد الأسئلة اللي خلصت (بما فيه ده)
        let lives = { ...(aram.lives || {}) };
        if (action.eliminate && outgoing && !aram.eliminated.includes(outgoing.id)) {
          if ((lives[outgoing.id] || 0) > 0) {
            lives[outgoing.id] -= 1;
          } else {
            aram = {
              ...aram,
              eliminated: [...aram.eliminated, outgoing.id],
              losses: [...(aram.losses || []), { id: outgoing.id, at: answered }],
            };
          }
        }
        // الـhealth pack: +1 قلب لكل اللاعبين اللي لسه صامدين (بعد 30% و60% من الأسئلة)
        if (
          normalizeSessionSettings(session.settings).aramHealthPacks !== false &&
          aramPackPoints(progress.order.length).includes(answered)
        ) {
          for (const p of session.participants) {
            if (!aram.eliminated.includes(p.id)) lives[p.id] = (lives[p.id] || 0) + 1;
          }
        }
        aram = { ...aram, lives };
        if (isLast) aram = { ...aram, active: false };
      }
      const skipEliminated = regionId === ARAM_ID && !isLast;

      let nextTurnIndex = (session.currentTurnIndex + 1) % session.participants.length;
      for (let i = 0; i < session.participants.length; i++) {
        const candidate = session.participants[nextTurnIndex];
        const candidateFx = statusEffects[candidate.id];
        if (skipEliminated && aram.eliminated.includes(candidate.id)) {
          nextTurnIndex = (nextTurnIndex + 1) % session.participants.length;
        } else if (candidateFx?.sleep) {
          const left = Math.max(0, (candidateFx.sleepTurnsLeft ?? 1) - 1);
          statusEffects = {
            ...statusEffects,
            [candidate.id]: { ...candidateFx, sleepTurnsLeft: left, sleep: left > 0 },
          };
          nextTurnIndex = (nextTurnIndex + 1) % session.participants.length;
        } else {
          break;
        }
      }

      let regionProgress = session.regionProgress;
      let completedRegions = session.completedRegions;

      if (isLast) {
        if (!completedRegions.includes(regionId)) {
          completedRegions = [...completedRegions, regionId];
        }
      } else {
        regionProgress = {
          ...regionProgress,
          [regionId]: {
            ...progress,
            currentIndex: progress.currentIndex + 1,
          },
        };
      }

      return {
        ...session,
        currentTurnIndex: nextTurnIndex,
        regionProgress,
        completedRegions,
        statusEffects,
        activeCharm,
        pinnedHelpers,
        aram,
      };
    }

    case "CANCEL_ENTER_REGION":
      return releaseUnplayedRegion(session, action.regionId) || session;

    case "START_TIEBREAK":
      return startTiebreak(session, regionsData);

    case "CANCEL_TIEBREAK":
      return cancelTiebreak(session);

    case "REOPEN_REGION": {
      if (!session) return session;
      const { regionId } = action;

      const completedRegions = session.completedRegions.filter(
        (id) => id !== regionId
      );

      const regionModeAssignment = { ...session.regionModeAssignment };
      delete regionModeAssignment[regionId];

      const regionProgress = { ...session.regionProgress };
      delete regionProgress[regionId];

      const usedAssists = {};
      for (const p of session.participants) {
        const forP = { ...(session.usedAssists[p.id] || {}) };
        delete forP[regionId];
        usedAssists[p.id] = forP;
      }

      return {
        ...session,
        completedRegions,
        regionModeAssignment,
        regionProgress,
        usedAssists,
        aram: regionId === ARAM_ID ? { active: false, eliminated: [] } : session.aram,
      };
    }

    case "START_TRIBAL_WARFARE": {
      if (!session) return session;
      return {
        ...session,
        activeTribalWarfare: { regionId: action.regionId, assignments: {} },
      };
    }

    case "ASSIGN_TRIBE": {
      if (!session || !session.activeTribalWarfare) return session;
      return {
        ...session,
        activeTribalWarfare: {
          ...session.activeTribalWarfare,
          assignments: {
            ...session.activeTribalWarfare.assignments,
            [action.participantId]: action.tribeId,
          },
        },
      };
    }

    case "CLEAR_TRIBAL_WARFARE": {
      if (!session) return session;
      return { ...session, activeTribalWarfare: null };
    }

    case "SET_PINNED_HELPER": {
      if (!session) return session;
      return {
        ...session,
        pinnedHelpers: { ...session.pinnedHelpers, [action.participantId]: action.payload },
      };
    }

    case "UPDATE_PINNED_HELPER_RESOLVED": {
      if (!session) return session;
      const current = session.pinnedHelpers[action.participantId];
      if (!current) return session;
      return {
        ...session,
        pinnedHelpers: {
          ...session.pinnedHelpers,
          [action.participantId]: { ...current, resolved: action.resolved },
        },
      };
    }

    case "CLEAR_PINNED_HELPER": {
      if (!session) return session;
      const pinnedHelpers = { ...session.pinnedHelpers };
      delete pinnedHelpers[action.participantId];
      return { ...session, pinnedHelpers };
    }

    case "CLEAR_REGION_PINNED_HELPERS": {
      // الشخصيات المثبتة لعدد أدوار بتفضل (حتى لو اتنقلنا لمنطقة تانية)، والمثبتة
      // "لحد ما نخرج من المنطقة" بس هي اللي بتتشال.
      if (!session) return session;
      const pinnedHelpers = Object.fromEntries(
        Object.entries(session.pinnedHelpers || {}).filter(([, v]) => v?.durationType === "turns")
      );
      return { ...session, pinnedHelpers };
    }

    case "CLEAR_ALL_PINNED_HELPERS": {
      if (!session) return session;
      return { ...session, pinnedHelpers: {} };
    }

    case "ADVANCE_MAP_TURN": {
      if (!session) return session;
      const n = session.participants.length;
      if (n === 0) return session;
      return { ...session, mapTurnIndex: (session.mapTurnIndex + 1) % n };
    }

    case "USE_ASSIST": {
      if (!session) return session;
      const { regionId, participantId, assistType } = action;
      const current = session.usedAssists?.[participantId]?.[regionId] || emptyAssistFlags();
      const usedAssists = setParticipantAssists(session.usedAssists, participantId, regionId, {
        ...current,
        [assistType]: true,
      });
      return { ...session, usedAssists };
    }

    case "BLOCK_OTHER_ASSISTS": {
      if (!session) return session;
      const { regionId, exceptParticipantId } = action;
      let usedAssists = session.usedAssists;
      for (const p of session.participants) {
        if (p.id === exceptParticipantId) continue;
        usedAssists = setParticipantAssists(usedAssists, p.id, regionId, fullAssistFlags());
      }
      return { ...session, usedAssists };
    }

    case "BLOCK_PARTICIPANT_ASSISTS": {
      if (!session) return session;
      const { regionId, participantId } = action;
      const usedAssists = setParticipantAssists(
        session.usedAssists,
        participantId,
        regionId,
        fullAssistFlags()
      );
      return { ...session, usedAssists };
    }

    case "SWAP_CURRENT_QUESTION": {
      if (!session) return session;
      const { regionId } = action;
      const progress = session.regionProgress[regionId];
      if (!progress) return session;

      const currentEntry = progress.order[progress.currentIndex];
      if (!currentEntry) return session;

      // أسئلة جديدة تمامًا فقط (ماظهرتش في الجلسة دي ولا مجدولة لاحقًا) —
      // لو مفيش، الاستبدال ما بيحصلش (الشاشة بتمنعه قبل ما يتحسب استخدام).
      const candidates = getFreshSwapCandidates(session, regionsData, regionId);
      if (candidates.length === 0) return session;

      const pickedQuestion = weightedHarderPick(candidates.map((c) => c.question));
      const picked = candidates.find((c) => c.question === pickedQuestion) || candidates[0];
      const replacement = picked.question;
      const isRuneterra = regionId === RUNETERRA_ID || regionId === ARAM_ID;

      const modeId = session.regionModeAssignment[regionId];
      const displayPoints = isRuneterra
        ? replacement.points
        : computeSinglePoints(modeId, replacement, progress.modeMeta);

      const newEntry = isRuneterra
        ? { questionId: replacement.id, displayPoints, sourceRegionId: picked.sourceRegionId }
        : { questionId: replacement.id, displayPoints };

      const newOrder = progress.order.map((o, idx) =>
        idx === progress.currentIndex ? newEntry : o
      );

      return {
        ...session,
        regionProgress: {
          ...session.regionProgress,
          [regionId]: { ...progress, order: newOrder },
        },
        seenQuestionIds: {
          ...session.seenQuestionIds,
          [picked.sourceRegionId]: [
            ...(session.seenQuestionIds?.[picked.sourceRegionId] || []),
            replacement.id,
          ],
        },
        mixedSeenIds: isRuneterra
          ? {
              ...(session.mixedSeenIds || {}),
              [picked.sourceRegionId]: [
                ...(session.mixedSeenIds?.[picked.sourceRegionId] || []),
                replacement.id,
              ],
            }
          : session.mixedSeenIds,
      };
    }

    case "UPDATE_SESSION_SETUP": {
      if (!session) return session;
      const oldParticipants = session.participants;
      const participants = action.participants.map((p) => {
        const prev = p.id ? oldParticipants.find((o) => o.id === p.id) : null;
        return prev
          ? { ...prev, name: p.name, color: p.color, iconId: p.iconId || null }
          : {
              id: uid("p"),
              name: p.name,
              color: p.color,
              iconId: p.iconId || null,
              score: 0,
            };
      });
      const kept = new Set(participants.map((p) => p.id));
      const onlyKept = (obj) =>
        Object.fromEntries(Object.entries(obj || {}).filter(([id]) => kept.has(id)));

      // نفس اللاعب يفضل صاحب الدور لو لسه موجود، وإلا نثبّت المؤشر في الحدود.
      const remap = (idx) => {
        const oldId = oldParticipants[idx]?.id;
        const found = participants.findIndex((p) => p.id === oldId);
        return found >= 0 ? found : Math.min(idx || 0, participants.length - 1);
      };

      const charm = session.activeCharm;
      const charmTargets = charm ? (charm.targets || []).filter((t) => kept.has(t.id)) : [];
      const charmOk = charm && kept.has(charm.chooserId) && charmTargets.length > 0;
      const tribal = session.activeTribalWarfare;

      let next = {
        ...session,
        participants,
        currentTurnIndex: remap(session.currentTurnIndex),
        mapTurnIndex: remap(session.mapTurnIndex || 0),
        usedAssists: onlyKept(session.usedAssists),
        statusEffects: onlyKept(session.statusEffects),
        pinnedHelpers: onlyKept(session.pinnedHelpers),
        aram: session.aram
          ? { ...session.aram, eliminated: session.aram.eliminated.filter((id) => kept.has(id)) }
          : session.aram,
        activeCharm: charmOk ? { ...charm, targets: charmTargets } : null,
        activeTribalWarfare: tribal
          ? { ...tribal, assignments: onlyKept(tribal.assignments) }
          : null,
        settings: normalizeSessionSettings({ ...(session.settings || {}), ...(action.settings || {}) }),
      };

      // منطقة لسه ماتلعبش فيها أي سؤال (زي رونتيرا في الإنترو): نلغي ترتيبها
      // المبني بالإعدادات القديمة عشان يتبني من جديد بالإعدادات المحدّثة.
      // إعدادات خاصة بمنطقة واحدة (من زر «تعديل» في إنترو المنطقة)
      if (action.regionOverride) {
        const { regionId: orid, patch } = action.regionOverride;
        const rs = { ...(session.regionSettings || {}) };
        if (patch && Object.keys(patch).length) rs[orid] = patch;
        else delete rs[orid];
        next = { ...next, regionSettings: rs };
      }

      const rid = action.rebuildRegionId;
      const prog = rid ? session.regionProgress[rid] : null;
      if (prog && prog.currentIndex === 0) {
        const released = releaseUnplayedRegion(session, rid);
        if (released) {
          const prevMode = session.regionModeAssignment?.[rid];
          next = {
            ...next,
            keptModes:
              prevMode && rid !== ARAM_ID && rid !== RUNETERRA_ID
                ? { ...(session.keptModes || {}), [rid]: prevMode }
                : session.keptModes,
            seenQuestionIds: released.seenQuestionIds,
            mixedSeenIds: released.mixedSeenIds,
            regionProgress: released.regionProgress,
            regionModeAssignment: released.regionModeAssignment,
          };
        }
      }
      return next;
    }

    case "MARK_HELPER_USED": {
      if (!session) return session;
      if (session.usedHelperIds.includes(action.helperId)) return session;
      return {
        ...session,
        usedHelperIds: [...session.usedHelperIds, action.helperId],
      };
    }

    case "SET_STATUS_EFFECT": {
      if (!session) return session;
      const { participantId, status, value, sourceId } = action;
      const current =
        session.statusEffects[participantId] || emptyStatusEffects();
      // مين اللاعب اللي تسبب في التأثير (بيظهر في تولتيب الأيقونة فوق لوحة النقاط)
      let sources = current.sources;
      if (
        sourceId &&
        ["freeze", "stun", "sleep", "shieldQuestionsLeft", "zonya", "ghost", "exhaust"].includes(status) &&
        value
      ) {
        sources = { ...(current.sources || {}), [status]: sourceId };
      }
      return {
        ...session,
        statusEffects: {
          ...session.statusEffects,
          [participantId]: { ...current, [status]: value, ...(sources ? { sources } : {}) },
        },
      };
    }

    case "MARK_QUESTION_UNSEEN": {
      if (!session) return session;
      const { sourceRegionId, questionId } = action;
      const seen = session.seenQuestionIds?.[sourceRegionId];
      if (!seen || !seen.includes(questionId)) return session;
      const mixed = session.mixedSeenIds?.[sourceRegionId];
      return {
        ...session,
        seenQuestionIds: {
          ...session.seenQuestionIds,
          [sourceRegionId]: seen.filter((id) => id !== questionId),
        },
        mixedSeenIds: mixed
          ? { ...session.mixedSeenIds, [sourceRegionId]: mixed.filter((id) => id !== questionId) }
          : session.mixedSeenIds,
      };
    }

    case "SET_CHARM": {
      if (!session) return session;
      if (!action.chooserId) return { ...session, activeCharm: null };
      // لو نفس صاحب الرابط بيضيف مربوط جديد، بنضيفه على المربوطين الحاليين
      const prev = session.activeCharm;
      const same = prev && prev.chooserId === action.chooserId;
      const kept = same ? (prev.targets || []).filter((t) => t.id !== action.targetId) : [];
      const targets = action.targetId
        ? [...kept, { id: action.targetId, turnsLeft: action.turnsLeft || 1 }]
        : kept;
      return { ...session, activeCharm: { chooserId: action.chooserId, targets } };
    }

    case "CLEAR_ALL_STATUS_EFFECTS": {
      if (!session) return session;
      const statusEffects = { ...session.statusEffects };
      delete statusEffects[action.participantId];
      return { ...session, statusEffects };
    }

    default:
      return session;
  }
}

function weightedHarderPick(candidates) {
  const maxAbs = Math.max(...candidates.map((c) => Math.abs(c.points)), 1);
  const weights = candidates.map(
    (c) => 1 + (Math.abs(c.points) / maxAbs) * 3
  );
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

/* =======================================================================
 * الـReducer الجذري
 * ===================================================================== */
function rootReducer(state, action) {
  if (action.type === "RESET_ALL") {
    return action.freshState;
  }

  if (action.type === "APPLY_SEED") {
    return applySeedState(state, action.seed, action.options);
  }

  if (action.type === "SET_INTRO_TEXT") {
    // عنوان/نص إنترو رونتيرا وأرام (بيتعدّلوا من لوحة التحكم)
    return {
      ...state,
      introTexts: {
        ...(state.introTexts || {}),
        [action.key]: { ...(state.introTexts?.[action.key] || {}), ...action.patch },
      },
    };
  }

  if (action.type === "SET_REGION_ASSET" && (action.regionId === RUNETERRA_ID || action.regionId === ARAM_ID)) {
    const key = modeAssetKey(action.regionId);
    return {
      ...state,
      globalAssets: { ...state.globalAssets, [key]: { ...state.globalAssets?.[key], [action.key]: action.dataUrl } },
    };
  }

  if (action.type === "SET_GLOBAL_ASSET") {
    return {
      ...state,
      globalAssets: { ...state.globalAssets, [action.key]: action.dataUrl },
    };
  }

  if (["ADD_HELPER", "UPDATE_HELPER", "DELETE_HELPER"].includes(action.type)) {
    return { ...state, helpers: helpersReducer(state.helpers, action) };
  }

  if (action.type === "ADD_PLAYER_ICON") {
    return { ...state, playerIcons: [...(state.playerIcons || []), action.icon] };
  }
  if (action.type === "MERGE_IMPORT") {
    return mergeIncoming(state, action.incoming, action.scope || "all").state;
  }
  if (action.type === "ADD_ICON_GROUP") {
    return { ...state, playerIconGroups: [...(state.playerIconGroups || []), action.group] };
  }
  if (action.type === "RENAME_ICON_GROUP") {
    return {
      ...state,
      playerIconGroups: (state.playerIconGroups || []).map((g) =>
        g.id === action.groupId ? { ...g, name: action.name } : g
      ),
    };
  }
  if (action.type === "DELETE_ICON_GROUP") {
    // الأيقونات اللي جواها مابتتحذفش — بترجع "بدون مجموعة".
    return {
      ...state,
      playerIconGroups: (state.playerIconGroups || []).filter((g) => g.id !== action.groupId),
      playerIcons: (state.playerIcons || []).map((i) =>
        i.groupId === action.groupId ? { ...i, groupId: null } : i
      ),
    };
  }
  if (action.type === "MOVE_PLAYER_ICONS") {
    const ids = new Set(action.ids);
    return {
      ...state,
      playerIcons: (state.playerIcons || []).map((i) =>
        ids.has(i.id) ? { ...i, groupId: action.groupId } : i
      ),
    };
  }
  if (action.type === "DELETE_PLAYER_ICONS") {
    const ids = new Set(action.ids);
    return { ...state, playerIcons: (state.playerIcons || []).filter((i) => !ids.has(i.id)) };
  }
  if (action.type === "PLACE_PLAYER_ICON") {
    // نقل أيقونة (بالسحب) لمجموعة معينة وقبل أيقونة معينة (أو في آخر المجموعة)
    const list = state.playerIcons || [];
    const moving = list.find((i) => i.id === action.id);
    if (!moving) return state;
    const rest = list.filter((i) => i.id !== action.id);
    const placed = { ...moving, groupId: action.groupId };
    let idx = action.beforeId ? rest.findIndex((i) => i.id === action.beforeId) : -1;
    if (idx < 0) {
      // آخر أيقونة في نفس المجموعة، وإلا آخر القايمة
      let last = -1;
      rest.forEach((i, n) => {
        if (i.groupId === action.groupId) last = n;
      });
      idx = last >= 0 ? last + 1 : rest.length;
    }
    rest.splice(idx, 0, placed);
    return { ...state, playerIcons: rest };
  }
  if (action.type === "REORDER_PLAYER_ICONS") {
    const byId = new Map((state.playerIcons || []).map((i) => [i.id, i]));
    const ordered = action.orderedIds.map((id) => byId.get(id)).filter(Boolean);
    const rest = (state.playerIcons || []).filter((i) => !action.orderedIds.includes(i.id));
    return { ...state, playerIcons: [...ordered, ...rest] };
  }
  if (action.type === "DELETE_PLAYER_ICON") {
    return {
      ...state,
      playerIcons: (state.playerIcons || []).filter((i) => i.id !== action.iconId),
    };
  }

  const sessionActions = new Set([
    "START_SESSION",
    "UPDATE_SESSION_SETUP",
    "END_SESSION",
    "SET_LAST_ROUTE",
    "ADD_POINTS",
    "ENTER_ISOLATED",
    "LEAVE_ISOLATED",
    "ENTER_REGION",
    "ADVANCE_QUESTION",
    "CANCEL_ENTER_REGION",
    "START_TIEBREAK",
    "CANCEL_TIEBREAK",
    "REOPEN_REGION",
    "START_TRIBAL_WARFARE",
    "ASSIGN_TRIBE",
    "CLEAR_TRIBAL_WARFARE",
    "SET_PINNED_HELPER",
    "UPDATE_PINNED_HELPER_RESOLVED",
    "CLEAR_PINNED_HELPER",
    "CLEAR_ALL_PINNED_HELPERS",
    "CLEAR_REGION_PINNED_HELPERS",
    "ADVANCE_MAP_TURN",
    "MARK_QUESTION_UNSEEN",
    "USE_ASSIST",
    "MARK_HELPER_USED",
    "BLOCK_OTHER_ASSISTS",
    "BLOCK_PARTICIPANT_ASSISTS",
    "SWAP_CURRENT_QUESTION",
    "SET_STATUS_EFFECT",
    "SET_CHARM",
    "CLEAR_ALL_STATUS_EFFECTS",
  ]);

  if (sessionActions.has(action.type)) {
    return {
      ...state,
      session: sessionReducer(state.session, action, state.regionsData),
    };
  }

  return {
    ...state,
    regionsData: regionsReducer(state.regionsData, action),
  };
}

/* =======================================================================
 * Provider
 * ===================================================================== */
export function GameProvider({ children }) {
  const [state, dispatch] = useReducer(rootReducer, undefined, loadState);
  const [imagesReady, setImagesReady] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    (async () => {
      await hydrateImageCache();
      let working = state;

      if (!state.imagesMigrated) {
        const { state: migratedState, migratedCount } = await migrateInlineImagesToStore(state);
        const finalState = { ...migratedState, imagesMigrated: true };
        if (migratedCount > 0) {
          saveState(finalState);
        }
        working = finalState;
        dispatch({ type: "RESET_ALL", freshState: finalState });
      }

      // وقت التشغيل المحلي: صور المتصفح (IndexedDB) بتتنقل لملفات حقيقية جوه المشروع
      if (import.meta.env.DEV) {
        const { state: fileState, count } = await migrateIdbImagesToFiles(working);
        if (count > 0) {
          working = fileState;
          saveState(fileState);
          dispatch({ type: "RESET_ALL", freshState: fileState });
        }
      }

      // صور كانت مقصوصة + أصل (نظام قديم): الأصل بس هو المحفوظ، والقص بيتحول لبيانات
      if (import.meta.env.DEV) {
        const legacy = await migrateLegacyCroppedFiles(working);
        if (legacy.count > 0) {
          working = legacy.state;
          saveState(legacy.state);
          dispatch({ type: "RESET_ALL", freshState: legacy.state });
        }
      }

      // ملف البداية المدمج مع التطبيق (لو موجود وجديد)
      // (على جهازك وقت التشغيل المحلي، بيانات المتصفح هي الأصل: ملف البداية بيتطبّق بس لو
      // المتصفح فاضي — مثلًا بعد ما تنزّل المشروع من GitHub على جهاز جديد)
      const localHasContent =
        (working.helpers || []).length > 0 ||
        Object.values(working.regionsData || {}).some((r) => (r.questionBank || []).length > 0);
      const seed = import.meta.env.DEV && localHasContent ? null : await prepareBundledSeed();
      if (seed) {
        dispatch({ type: "APPLY_SEED", seed: seed.state });
        markSeedApplied(seed.version);
      }

      // البرنامج يفتح فورًا. الصور المقصوصة ما بتتجهّزش هنا (كان ده بينزّل كل الصور قبل
      // ما يفتح): بتتجهّز لما تتطلب، وصور أول أسئلة كل منطقة بتتحمّل مسبقًا في
      // شاشة الإنترو وأثناء اللعب (انظر utils/preload.js).
      setImagesReady(true);
    })();
    // بيتنفّذ مرة واحدة بس عند فتح البرنامج، باستخدام الحالة الابتدائية
    // اللي اتحمّلت من التخزين — مش محتاج يتكرر مع أي تغيير لاحق في state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    saveState(state);
  }, [state]);

  // وضع التطوير (start.bat): بيحدّث ملفات public/content أوتوماتيك بآخر بيانات مفتوحة،
  // فأي حد يحمّل المشروع من GitHub يلاقي نفس البيانات من غير تصدير يدوي.
  useEffect(() => {
    if (!import.meta.env.DEV || !imagesReady) return undefined;
    const t = setTimeout(() => {
      writeSeedToProject(stateRef.current).catch(() => {});
    }, 4000);
    return () => clearTimeout(t);
  }, [state.regionsData, state.helpers, state.playerIcons, state.playerIconGroups, state.globalAssets, state.introTexts, imagesReady]);

  const actions = useMemo(
    () => ({
      addQuestion: (regionId, question) =>
        dispatch({ type: "ADD_QUESTION", regionId, question }),
      updateQuestion: (regionId, questionId, patch) =>
        dispatch({ type: "UPDATE_QUESTION", regionId, questionId, patch }),
      deleteQuestion: (regionId, questionId) =>
        dispatch({ type: "DELETE_QUESTION", regionId, questionId }),

      addHelper: (helper) => dispatch({ type: "ADD_HELPER", helper }),
      updateHelper: (helperId, patch) =>
        dispatch({ type: "UPDATE_HELPER", helperId, patch }),
      deleteHelper: (helperId) => dispatch({ type: "DELETE_HELPER", helperId }),

      toggleMode: (regionId, modeId) =>
        dispatch({ type: "TOGGLE_MODE", regionId, modeId }),
      setModeConfig: (regionId, modeId, patch) =>
        dispatch({ type: "SET_MODE_CONFIG", regionId, modeId, patch }),

      setRegionAsset: (regionId, key, dataUrl) =>
        dispatch({ type: "SET_REGION_ASSET", regionId, key, dataUrl }),
      setRegionWelcomeMessage: (regionId, welcomeMessage) =>
        dispatch({ type: "SET_REGION_WELCOME_MESSAGE", regionId, welcomeMessage }),
      setRegionTimer: (regionId, patch) =>
        dispatch({ type: "SET_REGION_TIMER", regionId, patch }),
      setRegionBettingMessage: (regionId, message) =>
        dispatch({ type: "SET_REGION_BETTING_MESSAGE", regionId, message }),
      setRegionBetting: (regionId, enabled) =>
        dispatch({ type: "SET_REGION_BETTING", regionId, enabled }),
      setLastRoute: (screen, params) =>
        dispatch({ type: "SET_LAST_ROUTE", screen, params }),
      setTribalWarfareEnabled: (regionId, enabled) =>
        dispatch({ type: "SET_TRIBAL_WARFARE_ENABLED", regionId, enabled }),

      setGlobalAsset: (key, dataUrl) =>
        dispatch({ type: "SET_GLOBAL_ASSET", key, dataUrl }),

      // «حذف كل البيانات»: الأسئلة والمساعدين والإعدادات والجلسة بتتمسح من المتصفح ده بس.
      // أيقونات اللاعبين وخلفيات المناطق بتفضل. وملف اللعبة ما بيتطبّقش تاني لوحده لحد ما
      // الزائر يدوس «استعادة عناصر اللعبة».
      deleteAllData: () => {
        const cleared = buildClearedState(stateRef.current);
        saveState(cleared);
        setSeedOptOut(true);
        pruneStoredImages(cleared).catch(() => {});
        dispatch({ type: "RESET_ALL", freshState: cleared });
      },
      // «استعادة عناصر اللعبة»: بترجّع عناصر اللعبة الأصلية من ملفات المشروع (أسئلة، مساعدين، إعدادات).
      // اللي الزائر أضافه بنفسه بيفضل، وخلفياته وأيقوناته ما بتتغيّرش.
      restoreGameContent: async () => {
        const { seed, error } = await loadBundledSeed({ force: true });
        if (!seed) return { ok: false, error: error || "مفيش ملفات لعبة متاحة." };
        dispatch({ type: "APPLY_SEED", seed: seed.state, options: { keepBackgrounds: true } });
        markSeedApplied(seed.version);
        setSeedOptOut(false);
        return { ok: true };
      },
      // استيراد بالدمج: الأسئلة/المساعدين الجديدة بس بتتضاف، والموجودة بنفس الكود بتتبدّل.
      mergeImport: async (rawJsonString, scope = "all") => {
        const parsed = parseBackupJson(rawJsonString);
        if (!parsed?.state) return null;
        const { summary, imageRefs } = mergeIncoming(stateRef.current, parsed.state, scope);
        const needed = {};
        for (const ref of imageRefs) {
          const id = ref.replace("idb://", "");
          if (parsed.images?.[id]) needed[id] = parsed.images[id];
          // الأصل (قبل القص) بيتستورد معاه
          if (parsed.images?.[`${id}~orig`]) needed[`${id}~orig`] = parsed.images[`${id}~orig`];
        }
        await restoreImagesFromBackup(needed);
        restoreCropRects(parsed.cropRects, Object.keys(needed));
        dispatch({ type: "MERGE_IMPORT", incoming: parsed.state, scope });
        return { ...summary, fileScope: parsed.scope || null };
      },
      importBackup: async (rawJsonString) => {
        const parsed = parseBackupJson(rawJsonString);
        if (!parsed) return false;
        await restoreImagesFromBackup(parsed.images);
        restoreCropRects(parsed.cropRects);
        saveState(parsed.state);
        dispatch({ type: "RESET_ALL", freshState: parsed.state });
        return true;
      },

      startSession: (participants, settings) =>
        dispatch({ type: "START_SESSION", participants, settings }),
      updateSessionSetup: (participants, settings, rebuildRegionId = null, regionOverride = null) =>
        dispatch({ type: "UPDATE_SESSION_SETUP", participants, settings, rebuildRegionId, regionOverride }),
      addPlayerIcon: (image, name = "", groupId = null) =>
        dispatch({ type: "ADD_PLAYER_ICON", icon: { id: uid("icon"), image, name, groupId } }),
      addIconGroup: (name) =>
        dispatch({ type: "ADD_ICON_GROUP", group: { id: uid("igroup"), name } }),
      renameIconGroup: (groupId, name) => dispatch({ type: "RENAME_ICON_GROUP", groupId, name }),
      deleteIconGroup: (groupId) => dispatch({ type: "DELETE_ICON_GROUP", groupId }),
      movePlayerIcons: (ids, groupId) => dispatch({ type: "MOVE_PLAYER_ICONS", ids, groupId }),
      deletePlayerIcons: (ids) => dispatch({ type: "DELETE_PLAYER_ICONS", ids }),
      placePlayerIcon: (id, groupId, beforeId = null) =>
        dispatch({ type: "PLACE_PLAYER_ICON", id, groupId, beforeId }),
      reorderPlayerIcons: (orderedIds) =>
        dispatch({ type: "REORDER_PLAYER_ICONS", orderedIds }),
      deletePlayerIcon: (iconId) => dispatch({ type: "DELETE_PLAYER_ICON", iconId }),
      endSession: () => dispatch({ type: "END_SESSION" }),
      addPoints: (participantId, delta) =>
        dispatch({ type: "ADD_POINTS", participantId, delta }),
      enterIsolated: (regionId) => dispatch({ type: "ENTER_ISOLATED", regionId }),
      leaveIsolated: () => dispatch({ type: "LEAVE_ISOLATED" }),
      enterRegion: (regionId) => dispatch({ type: "ENTER_REGION", regionId }),
      advanceQuestion: (regionId, isLast, eliminate = false) =>
        dispatch({ type: "ADVANCE_QUESTION", regionId, isLast, eliminate }),
      cancelEnterRegion: (regionId) => dispatch({ type: "CANCEL_ENTER_REGION", regionId }),
      startTiebreak: () => dispatch({ type: "START_TIEBREAK" }),
      cancelTiebreak: () => dispatch({ type: "CANCEL_TIEBREAK" }),
      reopenRegion: (regionId) =>
        dispatch({ type: "REOPEN_REGION", regionId }),
      startTribalWarfare: (regionId) =>
        dispatch({ type: "START_TRIBAL_WARFARE", regionId }),
      assignTribe: (participantId, tribeId) =>
        dispatch({ type: "ASSIGN_TRIBE", participantId, tribeId }),
      clearTribalWarfare: () => dispatch({ type: "CLEAR_TRIBAL_WARFARE" }),
      setPinnedHelper: (participantId, payload) =>
        dispatch({ type: "SET_PINNED_HELPER", participantId, payload }),
      updatePinnedHelperResolved: (participantId, resolved) =>
        dispatch({ type: "UPDATE_PINNED_HELPER_RESOLVED", participantId, resolved }),
      clearPinnedHelper: (participantId) =>
        dispatch({ type: "CLEAR_PINNED_HELPER", participantId }),
      clearAllPinnedHelpers: () => dispatch({ type: "CLEAR_ALL_PINNED_HELPERS" }),
      replaceAll: (freshState) => dispatch({ type: "RESET_ALL", freshState }),
      clearRegionPinnedHelpers: () => dispatch({ type: "CLEAR_REGION_PINNED_HELPERS" }),
      setIntroText: (key, patch) => dispatch({ type: "SET_INTRO_TEXT", key, patch }),
      advanceMapTurn: () => dispatch({ type: "ADVANCE_MAP_TURN" }),
      markQuestionUnseen: (sourceRegionId, questionId) =>
        dispatch({ type: "MARK_QUESTION_UNSEEN", sourceRegionId, questionId }),
      useAssist: (regionId, participantId, assistType) =>
        dispatch({ type: "USE_ASSIST", regionId, participantId, assistType }),
      markHelperUsed: (helperId) => dispatch({ type: "MARK_HELPER_USED", helperId }),
      blockOtherAssists: (regionId, exceptParticipantId) =>
        dispatch({ type: "BLOCK_OTHER_ASSISTS", regionId, exceptParticipantId }),
      blockParticipantAssists: (regionId, participantId) =>
        dispatch({ type: "BLOCK_PARTICIPANT_ASSISTS", regionId, participantId }),
      swapCurrentQuestion: (regionId) =>
        dispatch({ type: "SWAP_CURRENT_QUESTION", regionId }),
      setStatusEffect: (participantId, status, value, sourceId = null) =>
        dispatch({ type: "SET_STATUS_EFFECT", participantId, status, value, sourceId }),
      clearAllStatusEffects: (participantId) =>
        dispatch({ type: "CLEAR_ALL_STATUS_EFFECTS", participantId }),
      setCharm: (chooserId, targetId, turnsLeft = 1) =>
        dispatch({ type: "SET_CHARM", chooserId, targetId, turnsLeft }),
    }),
    []
  );

  // لما صورة مقصوصة تجهز (بعد ما الواجهة اترسمت)، نعمل تحديث خفيف عشان تظهر
  const [imagesVersion, setImagesVersion] = useState(0);
  useEffect(() => {
    // لو كذا صورة جهزوا في نفس اللحظة، بنجمّعهم في تحديث واحد بدل تحديث لكل صورة
    let raf = 0;
    const bump = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        setImagesVersion((v) => v + 1);
      });
    };
    window.addEventListener("lol-images-updated", bump);
    return () => {
      window.removeEventListener("lol-images-updated", bump);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // أول ما البرنامج يفتح: نحمّل الأساسيات في الخلفية بالترتيب (الخريطة، شعارات المناطق، خلفيات
  // كل المناطق) عشان لما المستخدم يوصل لأي شاشة منهم تكون جاهزة (انظر utils/preload.js)
  useEffect(() => {
    if (!imagesReady) return;
    preloadImages(essentialImageRefs(state), { pin: true });
    // مرة واحدة بس بعد ما البرنامج يجهز
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imagesReady]);

  const value = useMemo(() => ({ state, actions }), [state, actions, imagesVersion]);

  if (!imagesReady) {
    // مفيش شاشة تحميل: البرنامج بيجهز في ثواني قليلة والخلفية الداكنة هي الظاهرة لحد ما يفتح
    return null;
  }

  return (
    <GameStateContext.Provider value={value}>
      {children}
    </GameStateContext.Provider>
  );
}

export function useGame() {
  const ctx = useContext(GameStateContext);
  if (!ctx) throw new Error("useGame لازم يُستخدم جوه GameProvider");
  return ctx;
}

/* =======================================================================
 * Selectors
 * ===================================================================== */

export function selectCurrentQuestion(state, regionId) {
  const session = state.session;
  if (!session) return null;
  const progress = session.regionProgress[regionId];
  if (!progress || progress.order.length === 0) return null;

  const entry = progress.order[progress.currentIndex];
  if (!entry) return null;

  // في وضع رونتيرا (المناطق المختلطة)، كل سؤال جاي من منطقة مصدر مختلفة
  // (entry.sourceRegionId)؛ في أي منطقة عادية، المصدر هو نفس المنطقة.
  const sourceRegionId = entry.sourceRegionId || regionId;
  const sourceRegion = state.regionsData[sourceRegionId];
  if (!sourceRegion) return null;

  const question = getQuestionById(sourceRegion.questionBank, entry.questionId);
  if (!question) return null;

  return {
    question,
    displayPoints: entry.displayPoints,
    index: progress.currentIndex,
    total: progress.order.length,
    isLast: progress.currentIndex === progress.order.length - 1,
    sourceRegionId,
    sourceRegion,
  };
}

/** مصدر صورة أيقونة لاعب (أو null لو مفيش/اتحذفت). */
export function selectPlayerIconImage(state, participant) {
  if (!participant?.iconId) return null;
  return (state.playerIcons || []).find((i) => i.id === participant.iconId)?.image || null;
}

export function selectCurrentParticipant(state) {
  const session = state.session;
  if (!session || session.participants.length === 0) return null;
  return session.participants[session.currentTurnIndex] || null;
}

/** صاحب دور "اختيار المنطقة التالية" على الخريطة — منفصل تمامًا عن دور
 * الإجابة على الأسئلة (currentTurnIndex)، بيتقدّم مرة واحدة بس في كل مرة
 * نرجع للخريطة من منطقة (انظر actions.advanceMapTurn). */
export function selectMapTurnParticipant(state) {
  const session = state.session;
  if (!session || session.participants.length === 0) return null;
  return session.participants[session.mapTurnIndex || 0] || null;
}

export function selectAssistFlags(state, regionId, participantId) {
  const session = state.session;
  if (!session) return emptyAssistFlags();
  return (
    session.usedAssists?.[participantId]?.[regionId] || emptyAssistFlags()
  );
}

/**
 * سلوك المساعدات الفعلي لمنطقة معيّنة، بناءً على سياسة الجلسة العامة
 * (session.settings.assistPolicy) اللي بيختارها صاحب المشروع وقت الإعداد:
 *  - "always_open"  : مفتوحة دايمًا (بدون حد استخدام لكل منطقة)، لكن التحكم
 *    في عدم تكرار نفس المساعدة لنفس السؤال بيتم محليًا في شاشة اللعب.
 *  - "fully_closed" : مقفولة تمامًا لكل المتسابقين.
 *  - "single_use"   : (خيار اتشال من الإعداد، لسه بيشتغل في الجلسات القديمة).
 *  - "auto"         : تلقائي — بيرجع للسلوك المشتق من الـMode العشوائي المختار
 *    لهذه المنطقة تحديدًا (بعض الـModes بتاعت الأدمن نفسها تحدد open/locked).
 */
export function selectAssistBehavior(state, regionId) {
  // «كسر التعادل»: مفيش مساعدات خالص
  if (regionId === TIEBREAKER_ID) return ASSIST_BEHAVIOR.LOCKED;
  const policy = effectiveSettings(state.session, regionId).assistPolicy;

  if (policy === ASSIST_POLICY.ALWAYS_OPEN) return ASSIST_BEHAVIOR.OPEN;
  if (policy === ASSIST_POLICY.FULLY_CLOSED) return ASSIST_BEHAVIOR.LOCKED;
  if (policy === ASSIST_POLICY.SINGLE_USE) return ASSIST_BEHAVIOR.NORMAL; // جلسات قديمة بس

  // "تلقائي" (كان "مغامرة") أو جلسة قديمة من غير الإعداد ده أصلاً
  const modeId = state.session?.regionModeAssignment?.[regionId];
  if (!modeId) return ASSIST_BEHAVIOR.NORMAL;
  return getAssistBehavior(modeId);
}

/**
 * لو المساعدات "مفتوحة" في المنطقة: مين المساعدة المفتوحة؟ "all" (الكل) أو نوع واحد
 * (hint | helper | swap) — بيتحدد من إعدادات Mode «المساعدات المفتوحة» في الأدمن.
 */
export function selectOpenAssistScope(state, regionId) {
  const policy = effectiveSettings(state.session, regionId).assistPolicy;
  if (policy === ASSIST_POLICY.ALWAYS_OPEN) return "all";
  const modeId = state.session?.regionModeAssignment?.[regionId];
  if (modeId !== "open_assists") return "all";
  const cfg = state.regionsData?.[regionId]?.modes?.find((m) => m.modeId === modeId)?.config;
  return cfg?.openAssist || "all";
}

/** في «المساعدات المغلقة»: مين المقفول؟ "all" أو نوع واحد، ولو المود مش متفعّل بيرجع null. */
export function selectLockedAssistScope(state, regionId) {
  if (selectAssistBehavior(state, regionId) !== ASSIST_BEHAVIOR.LOCKED) return null;
  const modeId = state.session?.regionModeAssignment?.[regionId];
  const cfg = state.regionsData?.[regionId]?.modes?.find((m) => m.modeId === modeId)?.config;
  return cfg?.lockedAssist || "all";
}

export function selectWinners(state) {
  const session = state.session;
  if (!session || session.participants.length === 0) return [];
  const topScore = Math.max(...session.participants.map((p) => p.score));
  return session.participants.filter((p) => p.score === topScore);
}

/**
 * ترتيب كل المتسابقين في مراكز حسب النقاط (الأعلى نقاطًا = المركز الأول).
 * المتعادلون بالنقاط بياخدوا نفس المركز (يترصّوا جنب بعض)، والمركز اللي بعده
 * بيقفز بعدد المتعادلين (ترتيب "منافسة" قياسي: 1,1,3,4 مش 1,1,2,3).
 * @returns {{ place: number, participants: object[] }[]}
 */
export function selectRankings(state) {
  return rankParticipants(state.session);
}

export function selectHelpersForRegion(state, regionId) {
  // في رونتيرا (المناطق المختلطة)، أي شخصية مساعدة من أي منطقة مؤهّلة تظهر
  // (حتى لو كانت حصرية لمنطقة بعينها)، مش بس المشتركة (runeterra) عادةً.
  // (التثبيت بمدة "لحد ما نخرج من المنطقة" بيتتجاهل هنا وقت الضغط على الاختيار —
  // انظر handleChoiceClick — لأن مفيش "منطقة واحدة" تخرج منها في الأوضاع المختلطة.)
  if (regionId === RUNETERRA_ID || regionId === ARAM_ID) {
    // خانتي «مناسب لأرام» / «مناسب لرونتيرا» في إعدادات الشخصية
    const flag = regionId === ARAM_ID ? "aramOk" : "runeterraOk";
    return state.helpers.filter((h) => h[flag] !== false);
  }
  return state.helpers.filter(
    (h) => h.regionIds.includes(regionId) || h.regionIds.includes(RUNETERRA_ID)
  );
}

export function selectPinnedHelper(state, participantId) {
  return state.session?.pinnedHelpers?.[participantId] || null;
}

export function selectStatusEffects(state, participantId) {
  const base = state.session?.statusEffects?.[participantId] || {
    freeze: false,
    stun: false,
    sleep: false,
    shieldQuestionsLeft: 0,
    snowballValue: null,
    zonya: false,
    ghost: false,
    exhaust: false,
    timeAdjust: 0,
  };
  const charm = state.session?.activeCharm;
  const isChooser = charm?.chooserId === participantId;
  const isTarget = Boolean(charm?.targets?.some((t) => t.id === participantId));
  let charmOtherName = null;
  if (isChooser || isTarget) {
    const names = (ids) =>
      ids
        .map((id) => state.session?.participants.find((p) => p.id === id)?.name)
        .filter(Boolean)
        .join("، ");
    charmOtherName = isChooser ? names((charm.targets || []).map((t) => t.id)) : names([charm.chooserId]);
  }
  return {
    ...base,
    charmChooser: isChooser,
    charmTarget: isTarget,
    charmOtherName,
    charmChooserId: charm?.chooserId || null,
  };
}

export { SYSTEM_MODES, ASSIST_TYPES, ASSIST_BEHAVIOR, ASSIST_POLICY };
