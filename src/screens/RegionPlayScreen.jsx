import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  useGame,
  selectCurrentQuestion,
  selectCurrentParticipant,
  selectAssistFlags,
  selectAssistBehavior,
  selectHelpersForRegion,
  selectStatusEffects,
  selectPinnedHelper,
  selectOpenAssistScope,
  selectLockedAssistScope,
  getFreshSwapCandidates,
  ASSIST_BEHAVIOR,
} from "../context/GameContext.jsx";
import { QUESTION_TYPES, ASSIST_TYPES, resolveTimerConfig, effectiveSettings } from "../data/constants.js";
import {
  getRegionMarker,
  getDefaultRegionBackground,
  RUNETERRA_ID,
  RUNETERRA_DEF,
  TIEBREAKER_ID,
  TIEBREAKER_DEF,
  ARAM_ID,
  ARAM_DEF,
} from "../data/regions.js";
import { assetsOf } from "../audio/tracks.js";
import { resolveImageSrc } from "../storage/imageCache.js";
import { questionOrdinalLabel } from "../utils/ordinal.js";
import { shuffle, pickRandom } from "../utils/shuffle.js";
import { preloadImages, questionImageRefs } from "../utils/preload.js";

import Scoreboard from "../components/Scoreboard.jsx";
import PointsBadge from "../components/question/PointsBadge.jsx";
import AssistBar from "../components/question/AssistBar.jsx";
import StatusEffectIcons from "../components/question/StatusEffectIcons.jsx";
import McqGrid from "../components/question/McqGrid.jsx";
import OrderingBoard from "../components/question/OrderingBoard.jsx";
import QuestionTimer from "../components/question/QuestionTimer.jsx";
import ImageBlock from "../components/question/ImageBlock.jsx";
import AramMinimap from "../components/question/AramMinimap.jsx";
import HelperBubble from "../components/question/HelperBubble.jsx";
import PlayerPickerModal from "../components/PlayerPickerModal.jsx";

/** أجزاء نص نقاط البونص الاضافية بصيغة سليمة: +1 نقطة / +2 نقطتين / +3 نقاط ... */
function bonusPointsParts(points) {
  const n = Number(points) || 0;
  const abs = Math.abs(n);
  const sign = n > 0 ? "+" : n < 0 ? "-" : "";
  let noun = "نقطة اضافية";
  if (abs === 2) noun = "نقطتين اضافيتين";
  else if (abs >= 3 && abs <= 10) noun = "نقاط اضافية";
  return { num: `${sign}${abs}`, noun };
}

function buildShuffledChoices(choices) {
  const withFlags = (choices || []).map((c, idx) => ({
    text: c.text,
    image: c.image,
    isCorrect: idx === 0,
  }));
  return shuffle(withFlags);
}

/** نص الإجابة: كبير لو سطر واحد، ولو لف لأكتر من سطر بيصغر لحجم ثابت (مش بيفضل يصغر). */
function AnswerText({ text }) {
  const ref = useRef(null);
  const [multi, setMulti] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => {
      el.classList.remove("multi");
      const lh = parseFloat(getComputedStyle(el).lineHeight) || 1;
      setMulti(el.scrollHeight > lh * 1.6);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [text]);
  return (
    <p ref={ref} className={`answer-text ${multi ? "multi" : ""}`}>
      {text}
    </p>
  );
}

export default function RegionPlayScreen({ navigate, regionId }) {
  const { state, actions } = useGame();
  const isAram = regionId === ARAM_ID;
  const isRuneterra = regionId === RUNETERRA_ID || isAram;
  // «كسر التعادل»: بدون مساعدات ولا مؤقت ولا تأثيرات حالة، وكل سؤال بنقطة واحدة.
  const isTiebreak = regionId === TIEBREAKER_ID;
  const region = isAram
    ? ARAM_DEF
    : isRuneterra
    ? RUNETERRA_DEF
    : isTiebreak
    ? TIEBREAKER_DEF
    : state.regionsData[regionId];
  const current = selectCurrentQuestion(state, regionId);
  const participant = selectCurrentParticipant(state);
  const assistBehavior = selectAssistBehavior(state, regionId);
  const lockedScope = selectLockedAssistScope(state, regionId);
  const isLockedType = (type) => lockedScope === "all" || lockedScope === type;
  const assistsLocked = lockedScope === "all"; // الكل مقفول
  const assistsOpen = assistBehavior === ASSIST_BEHAVIOR.OPEN;
  const statusEffects =
    participant && !isTiebreak
      ? selectStatusEffects(state, participant.id)
      : { freeze: false, stun: false };
  const pinnedFx = participant && !isTiebreak ? selectPinnedHelper(state, participant.id) : null;

  const rawAssistFlags = participant
    ? selectAssistFlags(state, regionId, participant.id)
    : { hint: false, helper: false, swap: false };

  // في سياسة "مفتوحة دائماً": المساعدات متاحة دايمًا عبر المنطقة كلها، لكن
  // نفس المساعدة ميتكررش على نفس السؤال — تتبّع محلي بيتصفّر تلقائيًا مع
  // كل سؤال جديد (مش عبر الـreducer العام لأنه تتبّع مؤقت خاص بالسؤال فقط).
  const [usedThisQuestion, setUsedThisQuestion] = useState({
    hint: false,
    helper: false,
    swap: false,
  });
  // المساعدة المفتوحة: الكل أو نوع واحد بس (الباقي بيفضل بحد استخدام واحد للمنطقة)
  const openScope = selectOpenAssistScope(state, regionId);
  const isOpenType = (type) => assistsOpen && (openScope === "all" || openScope === type);
  const assistFlags = {
    hint: isLockedType(ASSIST_TYPES.HINT) || (isOpenType(ASSIST_TYPES.HINT) ? usedThisQuestion.hint : rawAssistFlags.hint),
    helper: isLockedType(ASSIST_TYPES.HELPER) || (isOpenType(ASSIST_TYPES.HELPER) ? usedThisQuestion.helper : rawAssistFlags.helper),
    swap: isLockedType(ASSIST_TYPES.SWAP) || (isOpenType(ASSIST_TYPES.SWAP) ? usedThisQuestion.swap : rawAssistFlags.swap),
  };

  // الـphase بيتربط بالسؤال اللي اتحدد له: لو السؤال اتغيّر (التالي/استبدال) وفضل
  // الـphase بتاع السؤال القديم لحظة، بنعتبره "empty" فورًا بدل ما السؤال الجديد
  // يلمع على الشاشة قبل ما المستخدم يدوس على إظهاره.
  const [phaseState, setPhaseState] = useState({ key: null, value: "empty" });
  const questionKey = current?.question?.id ?? null;
  const phase = phaseState.key === questionKey ? phaseState.value : "empty";
  const setPhase = (next) =>
    setPhaseState((prev) => {
      const base = prev.key === questionKey ? prev.value : "empty";
      return { key: questionKey, value: typeof next === "function" ? next(base) : next };
    });
  const [mcqChoices, setMcqChoices] = useState([]);
  const [mcqSelected, setMcqSelected] = useState(null);
  const [orderingItems, setOrderingItems] = useState([]);
  const [orderingChecked, setOrderingChecked] = useState(null);

  // موبايل: أول ما الإجابة تظهر الشاشة تنزل لها لوحدها
  useEffect(() => {
    if (!["answer", "resolved", "bonus_question", "bonus_answer"].includes(phase) && orderingChecked === null) return undefined;
    if (!window.matchMedia("(max-width: 640px), (max-width: 900px) and (orientation: portrait)").matches) return undefined;
    const t = setTimeout(() => {
      const blocks = document.querySelectorAll(".question-canvas .answer-block.fade-in, .question-canvas .bonus-divider");
      blocks[blocks.length - 1]?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 200);
    return () => clearTimeout(t);
  }, [phase, orderingChecked]);
  const [hintVisible, setHintVisible] = useState(false);
  const [helperState, setHelperState] = useState(null);
  const [expandedSide, setExpandedSide] = useState("local"); // "local" | "pinned"
  const [pendingEffect, setPendingEffect] = useState(null);
  const [notice, setNotice] = useState(null);
  const timerRef = useRef(null);
  const canvasRef = useRef(null);
  const headerZoneRef = useRef(null);
  const footerZoneRef = useRef(null);

  // ---- وضع الرهان: القرار بيتحفظ لكل "رقم سؤال" في المنطقة (فلو السؤال اتبدّل
  // بالاستبدال، قرار الرهان بيفضل زي ما هو).
  const [betState, setBetState] = useState({ key: null, value: null });
  const betKey = `${regionId}:${current?.index}`;
  const bet = betState.key === betKey ? betState.value : null; // null | "accepted" | "rejected"
  const betEnabled = !isRuneterra && region?.id === "bilgewater" && Boolean(region?.betting);

  // تلاعب بالوقت مؤجّل (اتحدد وقت ما كان دور لاعب تاني): يتطبّق مرة واحدة على
  // مؤقت أول سؤال ليه، بعد ما المؤقت اتصفّر لسؤاله.
  useEffect(() => {
    if (!participant || isTiebreak) return;
    const pending = state.session?.statusEffects?.[participant.id]?.timeAdjust || 0;
    if (pending !== 0) {
      timerRef.current?.adjust(pending);
      actions.setStatusEffect(participant.id, "timeAdjust", 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.question?.id, participant?.id]);

  // تحميل مسبق (+decode) لصور السؤال الحالي والأسئلة الجاية عشان تظهر فورًا.
  useEffect(() => {
    const progress = state.session?.regionProgress?.[regionId];
    if (!progress) return;
    const refs = [];
    for (let i = progress.currentIndex; i < Math.min(progress.order.length, progress.currentIndex + 4); i++) {
      const entry = progress.order[i];
      const bank = state.regionsData[entry.sourceRegionId || regionId]?.questionBank || [];
      refs.push(...questionImageRefs(bank.find((q) => q.id === entry.questionId)));
    }
    preloadImages(refs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.index, current?.question?.id]);

  const lastIndexRef = useRef(-1);
  const lastQuestionIdRef = useRef(null);

  // useLayoutEffect: التصفير بيحصل قبل أول رسم للسؤال الجديد (مفيش وميض).
  useLayoutEffect(() => {
    if (!current) return;
    // "استبدال" = نفس رقم السؤال بس سؤال تاني. أي حاجة غير كده (أول فتح للمنطقة،
    // أو سؤال جديد، أو إعادة تشغيل الـeffect في StrictMode) بتبدأ "فاضي".
    const isSwap =
      lastIndexRef.current === current.index &&
      lastQuestionIdRef.current !== null &&
      lastQuestionIdRef.current !== current.question.id;
    const isAdvance = !isSwap;
    lastIndexRef.current = current.index;
    lastQuestionIdRef.current = current.question.id;

    setHintVisible(false);
    setHelperState(null);
    setPendingEffect(null);
    setNotice(null);
    setUsedThisQuestion({ hint: false, helper: false, swap: false });

    const q = current.question;
    if (q.type === QUESTION_TYPES.MCQ) {
      setMcqChoices(buildShuffledChoices(q.choices));
      setMcqSelected(null);
      setPhase(isAdvance ? "empty" : "question");
    } else if (q.type === QUESTION_TYPES.ORDERING) {
      setOrderingItems(shuffle(q.items || []));
      setOrderingChecked(null);
      setPhase(isAdvance ? "empty" : "items");
    } else {
      setPhase(isAdvance ? "empty" : "question");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.question?.id]);

  // توسيط المحتوى على الشاشة نفسها (مش على المساحة اللي بين الرأس والتذييل بس):
  // بنقيس ارتفاع الرأس والتذييل ونعوّض الفرق بينهم كحشو في منطقة المحتوى.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const header = headerZoneRef.current;
    const footer = footerZoneRef.current;
    if (!canvas || !header || !footer) return undefined;
    const apply = () => {
      canvas.style.setProperty("--center-shift", `${header.offsetHeight - footer.offsetHeight}px`);
    };
    apply();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(apply);
    ro.observe(header);
    ro.observe(footer);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(current)]);

  if (!region) return null;

  if (!current) {
    return (
      <div className="question-canvas generated-bg" style={{ "--region-color": region.themeColor }}>
        <div className="panel stack center-col fade-in" style={{ zIndex: 2, marginTop: 40 }}>
          <p className="subtitle">
            {isTiebreak
              ? "لا توجد أسئلة متاحة لجولة كسر التعادل."
              : `لا توجد أسئلة في بنك منطقة ${region.name} بعد. أضِفها من الـAdmin أولاً.`}
          </p>
          <button
            className="btn btn-primary"
            onClick={() => navigate("map", isTiebreak ? { showResults: true } : {})}
          >
            رجوع للخريطة
          </button>
        </div>
        <Scoreboard />
      </div>
    );
  }

  const { question, isLast } = current;
  const displayPoints =
    statusEffects.snowballValue != null ? statusEffects.snowballValue : current.displayPoints;
  const displayRegion = current.sourceRegion;
  // رونتيرا/أرام: لو ليهم خلفية مخصوصة بتغطي على خلفية منطقة السؤال
  const modeBg = regionId === ARAM_ID || regionId === RUNETERRA_ID ? assetsOf(state, regionId).background : null;
  const bgUrl =
    resolveImageSrc(modeBg) ||
    resolveImageSrc(displayRegion.assets?.background) || getDefaultRegionBackground(displayRegion.id);
  // «أرام»: اللاعبين اللي خسروا (جاوبوا غلط) بيخرجوا من اللعبة
  const aramEliminated = state.session?.aram?.eliminated || [];
  const aramAlive = isAram
    ? state.session.participants.filter((p) => !aramEliminated.includes(p.id)).length
    : 0;
  const marker = getRegionMarker(displayRegion.id);

  const goBackToResults = () => {
    navigate("map", { showResults: true });
  };

  // «أرام»: إجابة غلط = إقصاء اللاعب. لو كان آخر لاعب فاضل، اللعبة بتخلص.
  const handleAramWrong = () => {
    // لو معاه قلب، الإجابة الغلط بتستهلك القلب بس ومبيخرجش
    const hasHeart = (state.session?.aram?.lives?.[participant?.id] || 0) > 0;
    const finishing = isLast || (!hasHeart && aramAlive <= 1);
    actions.advanceQuestion(regionId, finishing, true);
    if (finishing) {
      actions.clearRegionPinnedHelpers();
      actions.advanceMapTurn();
      navigate("map", { showAram: true });
    }
  };

  const goNext = () => {
    if (isAram && isLast) {
      // آخر سؤال: اللي لسه صامدين عدّوا الجسر — نتيجة أرام
      actions.advanceQuestion(regionId, true, false);
      actions.clearRegionPinnedHelpers();
      actions.advanceMapTurn();
      navigate("map", { showAram: true });
      return;
    }
    if (isTiebreak) {
      actions.advanceQuestion(regionId, isLast);
      // آخر سؤال: الجولة اتحسمت — نرجع للخريطة وشاشة النتيجة تفتح تلقائيًا
      if (isLast) goBackToResults();
      return;
    }
    // لو اللاعب متجمد وقرر ينتقل للسؤال التالي من غير ما يشوف سؤاله أصلاً
    // (لسه في مرحلة "فاضي")، نعتبر السؤال ده "لم يُستخدم" عشان يفضل متاح
    // يظهر تاني في مرة قادمة بدل ما يتاكل من بنك الأسئلة على الفاضي.
    if (statusEffects.freeze && phase === "empty") {
      actions.markQuestionUnseen(current.sourceRegionId, question.id);
    }
    actions.advanceQuestion(regionId, isLast);
    if (isLast) {
      if (state.session.activeTribalWarfare) actions.clearTribalWarfare();
      actions.clearRegionPinnedHelpers();
      actions.advanceMapTurn();
      navigate("map");
    }
  };

  const goToMap = () => {
    if (isTiebreak) {
      // خروج في نص جولة كسر التعادل = إلغاء الجولة (النقاط بترجع زي ما كانت)
      actions.cancelTiebreak();
      goBackToResults();
      return;
    }
    if (state.session.activeTribalWarfare) actions.clearTribalWarfare();
    actions.clearRegionPinnedHelpers();
    actions.advanceMapTurn();
    navigate("map");
  };

  const advancePrimary = () => {
    if (question.type === QUESTION_TYPES.TEXT) {
      setPhase((p) => {
        if (p === "empty") return "question";
        if (p === "question") return "answer";
        if (p === "answer") return "bonus_question";
        if (p === "bonus_question") return "bonus_answer";
        return p;
      });
    } else if (question.type === QUESTION_TYPES.MCQ) {
      setPhase((p) => (p === "empty" ? "question" : "choices"));
    } else if (question.type === QUESTION_TYPES.ORDERING) {
      setPhase("items");
    }
  };

  const handleMcqSelect = (idx) => {
    if (mcqSelected !== null) return;
    setMcqSelected(idx);
    setPhase("resolved");
  };

  const handleOrderingReorder = (next) => {
    setOrderingItems(next);
    setOrderingChecked(null);
  };

  const handleOrderingCheck = () => {
    const correctOrder = question.items || [];
    setOrderingChecked(orderingItems.map((item, idx) => item === correctOrder[idx]));
  };

  const forceRevealAnswer = () => {
    if (question.type === QUESTION_TYPES.TEXT) {
      setPhase("answer");
    } else if (question.type === QUESTION_TYPES.MCQ) {
      const correctIdx = mcqChoices.findIndex((c) => c.isCorrect);
      setMcqSelected(correctIdx >= 0 ? correctIdx : 0);
      setPhase("resolved");
    } else if (question.type === QUESTION_TYPES.ORDERING) {
      setOrderingItems(question.items || []);
      setOrderingChecked((question.items || []).map(() => true));
      setPhase("items");
    }
  };

  const hasFreshSwap = () =>
    getFreshSwapCandidates(state.session, state.regionsData, regionId).length > 0;

  const showNotice = (text) => {
    setNotice(text);
    setTimeout(() => setNotice((n) => (n === text ? null : n)), 4500);
  };

  const handleAssistUse = (type) => {
    if (!participant || isLockedType(type)) return;

    // مفيش أسئلة جديدة للاستبدال → ما نحسبش المساعدة كمستهلكة.
    if (type === ASSIST_TYPES.SWAP && !hasFreshSwap()) {
      showNotice("مفيش أسئلة جديدة متبقية للاستبدال — كل أسئلة المنطقة ظهرت قبل كده.");
      return;
    }

    if (isOpenType(type)) {
      setUsedThisQuestion((prev) => ({ ...prev, [type]: true }));
    } else {
      actions.useAssist(regionId, participant.id, type);
    }
    if (type === ASSIST_TYPES.HINT) {
      setHintVisible(true);
    } else if (type === ASSIST_TYPES.SWAP) {
      actions.swapCurrentQuestion(regionId);
      if (statusEffects.freeze) {
        actions.setStatusEffect(participant.id, "freeze", false);
      }
    } else if (type === ASSIST_TYPES.HELPER) {
      const pool = selectHelpersForRegion(state, regionId);
      const usedIds = state.session?.usedHelperIds || [];
      // الشخصية اللي ظهرت مرة في الجلسة ما بتظهرش تاني أبدًا حتى لو الباقي خلص.
      const freshPool = pool.filter((h) => !usedIds.includes(h.id));
      const helper = pickRandom(freshPool);
      if (helper) actions.markHelperUsed(helper.id);
      setExpandedSide("local");
      setHelperState({
        helper: helper || null,
        exhausted: !helper && pool.length > 0,
        stage: "confirm",
        resolved: null,
      });
    }
  };

  const handleHelperAccept = () => {
    setHelperState((s) => {
      if (!s) return s;
      return { ...s, stage: "revealed" };
    });
  };

  const handleHelperReject = () => {
    setHelperState((s) => (s ? { ...s, stage: "rejected" } : s));
  };

  // لخيار "الكل" — لو includeSelfInAll مفعّل (الافتراضي) بيشمل صاحب الدور
  // الحالي نفسه، وإلا بيستثنيه ويطبّق على باقي اللاعبين بس.
  const getAllTargets = (effect) => {
    const all = state.session.participants;
    if (effect.includeSelfInAll === false && participant) {
      return all.filter((p) => p.id !== participant.id);
    }
    return all;
  };

  const applyResolvedEffect = (effect, targetId) => {
    // «الدور الحالي يحتسب»: لو مقفول وبيتطبّق على صاحب الدور الحالي، المدة بتبدأ من السؤال التالي
    const bump = (id) => (effect.countCurrent === false && participant && id === participant.id ? 1 : 0);
    switch (effect.kind) {
      case "points": {
        if (isAram) break; // أرام مفيهوش نقاط
        if (effect.scope === "all") {
          for (const p of getAllTargets(effect)) {
            actions.addPoints(p.id, effect.pointsDelta);
          }
        } else if (targetId) {
          actions.addPoints(targetId, effect.pointsDelta);
        }
        break;
      }
      case "freeze":
        if (targetId) {
          actions.setStatusEffect(targetId, "freeze", true, participant?.id);
          actions.setStatusEffect(targetId, "freezeTurnsLeft", (effect.turnsDuration || 1) + bump(targetId));
        }
        break;
      case "stun": {
        const duration = effect.turnsDuration || 1;
        if (effect.scope === "all") {
          for (const p of getAllTargets(effect)) {
            actions.setStatusEffect(p.id, "stun", true, participant?.id);
            actions.setStatusEffect(p.id, "stunTurnsLeft", duration + bump(p.id));
          }
        } else if (targetId) {
          actions.setStatusEffect(targetId, "stun", true, participant?.id);
          actions.setStatusEffect(targetId, "stunTurnsLeft", duration + bump(targetId));
        }
        break;
      }
      case "sleep": {
        const duration = effect.turnsDuration || 1;
        if (targetId) {
          actions.setStatusEffect(targetId, "sleep", true, participant?.id);
          actions.setStatusEffect(targetId, "sleepTurnsLeft", duration + bump(targetId));
        }
        break;
      }
      case "shield": {
        const duration = Math.max(1, effect.shieldQuestions || 1);
        if (effect.scope === "all") {
          for (const p of getAllTargets(effect)) {
            actions.setStatusEffect(p.id, "shieldQuestionsLeft", duration + bump(p.id), participant?.id);
          }
        } else if (targetId) {
          actions.setStatusEffect(targetId, "shieldQuestionsLeft", duration + bump(targetId), participant?.id);
        }
        break;
      }
      case "zonya":
      case "ghost":
      case "exhaust": {
        const duration = Math.max(1, effect.turnsDuration || 1);
        const ids =
          effect.scope === "all"
            ? getAllTargets(effect).map((p) => p.id)
            : effect.scope === "self"
            ? participant
              ? [participant.id]
              : []
            : targetId
            ? [targetId]
            : [];
        for (const id of ids) {
          actions.setStatusEffect(id, effect.kind, true, participant?.id);
          actions.setStatusEffect(id, `${effect.kind}TurnsLeft`, duration + bump(id));
        }
        break;
      }
      case "timeAdjust": {
        // تلاعب بالوقت: لو بيشمل اللاعب الحالي، يتطبّق فورًا على المؤقت الشغّال.
        // أي لاعب تاني بيتخزّن له التعديل ويتطبّق على مؤقت سؤاله القادم.
        const delta = effect.timeDelta || 0;
        const ids =
          effect.scope === "all"
            ? getAllTargets(effect).map((p) => p.id)
            : effect.scope === "self"
            ? participant
              ? [participant.id]
              : []
            : targetId
            ? [targetId]
            : [];
        for (const id of ids) {
          if (participant && id === participant.id) {
            timerRef.current?.adjust(delta);
          } else {
            const prev = state.session.statusEffects?.[id]?.timeAdjust || 0;
            actions.setStatusEffect(id, "timeAdjust", prev + delta);
          }
        }
        break;
      }
      case "snowball": {
        const value = effect.snowballValue ?? 0;
        // "الحالي": يتعدّل مجموع نقاط سؤاله المعروض دلوقتي فورًا.
        // "لاعب آخر": يتعدّل مجموع نقاط سؤاله القادم (لما يجيله دوره).
        // "الكل": يتطبّق فورًا على اللاعب الحالي (لو مشمول)، وعلى أسئلة باقي اللاعبين القادمة.
        if (effect.scope === "all") {
          for (const p of getAllTargets(effect)) {
            actions.setStatusEffect(p.id, "snowballValue", value);
          }
        } else if (effect.scope === "self") {
          if (participant) actions.setStatusEffect(participant.id, "snowballValue", value);
        } else if (targetId) {
          actions.setStatusEffect(targetId, "snowballValue", value);
        }
        break;
      }
      case "charm":
        if (targetId && participant) {
          actions.setCharm(participant.id, targetId, (effect.turnsDuration || 1) + bump(participant.id));
        }
        break;
      case "revealHint":
        setHintVisible(true);
        break;
      case "revealAnswer":
        forceRevealAnswer();
        break;
      case "swapQuestion":
        if (hasFreshSwap()) {
          actions.swapCurrentQuestion(regionId);
        } else {
          showNotice("مفيش أسئلة جديدة متبقية للاستبدال.");
        }
        break;
      default:
        break;
    }
  };

  const handleChoiceClick = (choice, source = "local") => {
    if (source === "pinned" && participant) {
      actions.updatePinnedHelperResolved(participant.id, {
        choiceId: choice.id,
        replyText: choice.replyText,
      });
    } else {
      // «شخصية ثابتة» على مستوى الاختيار: لو الاختيار ده مفعّل فيه التثبيت، الفقاعة
      // بتتحول لفقاعة ثابتة لصاحب الدور الحالي (بالرد الخاص بالاختيار).
      const mixed = regionId === RUNETERRA_ID || regionId === ARAM_ID;
      const untilLeave = choice.pinnedDurationType === "untilLeaveRegion";
      if (choice.pinned && participant && helperState?.helper && !(mixed && untilLeave)) {
        actions.setPinnedHelper(participant.id, {
          helper: helperState.helper,
          resolved: { choiceId: choice.id, replyText: choice.replyText },
          durationType: choice.pinnedDurationType || "turns",
          turnsLeft: untilLeave ? null : choice.pinnedTurns || 1,
        });
        setHelperState(null);
      } else {
        setHelperState((s) => ({
          ...s,
          resolved: { choiceId: choice.id, replyText: choice.replyText },
        }));
      }
    }

    // التأثير الأساسي + أي تأثيرات إضافية للاختيار ده بتتنفّذ بالترتيب
    runEffectChain([choice.effect || { kind: "none" }, ...(choice.extraEffects || [])]);
  };

  // بينفّذ قايمة تأثيرات واحد ورا التاني. لو تأثير محتاج اختيار متسابق، بتفتح نافذة الاختيار
  // وبعد ما تخلص بيكمّل الباقي (rest).
  const runEffectChain = (effects) => {
    const [effect, ...rest] = effects;
    if (!effect) return;
    const needsTarget =
      effect.scope === "target" &&
      ["points", "freeze", "stun", "sleep", "shield", "snowball", "charm", "zonya", "ghost", "exhaust", "timeAdjust"].includes(effect.kind);

    if (needsTarget) {
      const requested = Math.max(1, effect.targetCount || 1);
      // اللاعبين اللي ينفع يتختاروا (كل الباقيين غير صاحب الدور)
      const selectable = state.session.participants.filter((p) => p.id !== participant?.id);
      if (selectable.length <= requested) {
        // عدد اللاعبين أقل من (أو يساوي) المطلوب: نكتفي بالموجودين ونطبّق عليهم على طول
        selectable.forEach((p) => applyResolvedEffect(effect, p.id));
        runEffectChain(rest);
      } else {
        setPendingEffect({ ...effect, totalCount: requested, pickedCount: 0, excludeIds: [], rest });
      }
    } else {
      const targetId = effect.scope === "self" ? participant?.id : null;
      applyResolvedEffect(effect, targetId);
      runEffectChain(rest);
    }
  };

  const handlePickTarget = (pickedId) => {
    if (!pendingEffect) return;
    applyResolvedEffect(pendingEffect, pickedId);
    const pickedCount = pendingEffect.pickedCount + 1;
    if (pickedCount < pendingEffect.totalCount) {
      setPendingEffect({
        ...pendingEffect,
        pickedCount,
        excludeIds: [...pendingEffect.excludeIds, pickedId],
      });
    } else {
      setPendingEffect(null);
      runEffectChain(pendingEffect.rest || []);
    }
  };

  let isFullyRevealed = false;
  let assistVisible = false;
  let primaryLabel = null;

  switch (question.type) {
    case QUESTION_TYPES.TEXT: {
      const hasBonus = Boolean(question.bonus && question.bonus.questionText);
      isFullyRevealed = hasBonus ? phase === "bonus_answer" : phase === "answer";
      assistVisible = (phase === "empty" || phase === "question") && !assistsLocked;
      if (phase === "empty") primaryLabel = "إظهار السؤال";
      else if (phase === "question") primaryLabel = "إظهار الإجابة";
      else if (phase === "answer" && hasBonus) primaryLabel = "إظهار سؤال البونص";
      else if (phase === "bonus_question") primaryLabel = "إظهار إجابة البونص";
      break;
    }
    case QUESTION_TYPES.MCQ:
      isFullyRevealed = phase === "resolved";
      assistVisible = (phase === "empty" || phase === "question" || phase === "choices") && !assistsLocked;
      primaryLabel = phase === "empty" ? "إظهار السؤال" : null;
      break;
    case QUESTION_TYPES.ORDERING:
      isFullyRevealed = orderingChecked !== null;
      assistVisible = (phase === "empty" || phase === "items") && orderingChecked === null && !assistsLocked;
      primaryLabel = phase === "empty" ? "إظهار العناصر" : null;
      break;
    default:
      break;
  }

  // وضع الرهان: لحد ما اللاعب يقبل أو يرفض، مفيش إظهار للسؤال.
  const betPending = betEnabled && bet === null && phase === "empty";
  if (betPending) primaryLabel = null;

  // اللاعب المتجمد أصلاً مش هيقدر يجاوب على سؤاله، فمفيش داعي نجبر الـGame
  // Master إنه يكشف الإجابة كاملة الأول قبل ما يقدر ينتقل للسؤال التالي —
  // زر "السؤال التالي" بيظهر جنب أي زر تاني ظاهر (إظهار السؤال/الإجابة).
  if (statusEffects.freeze) {
    isFullyRevealed = true;
  }

  const showAnswerZone =
    question.type === QUESTION_TYPES.TEXT &&
    (phase === "answer" || phase === "bonus_question" || phase === "bonus_answer");

  const showStatusDock = true;

  // في مرحلة البونص: صورة البونص (لو موجودة) بتحل مكان صور السؤال الأساسي
  // في نفس العمود بدل ما تظهر جنب نص البونص ويبقى فيه صورتين مع بعض.
  const inBonus = phase === "bonus_question" || phase === "bonus_answer";
  const hasBonusQuestion = Boolean(question.bonus && question.bonus.questionText);
  // صور البونص (قبل/بعد الإجابة، وكلاهما اختياري): قبل الإجابة بتظهر صورة
  // "قبل" لو موجودة، وبعد الإجابة صورة "بعد" لو موجودة وإلا "قبل"؛ ولو مفيش
  // أي صورة بونص، صور السؤال الأساسي بتفضل ظاهرة.
  let frameImages = question.images;
  if (phase === "bonus_question" && question.bonus?.image) {
    frameImages = [{ before: question.bonus.image }];
  } else if (phase === "bonus_answer") {
    const img = question.bonus?.imageAfter || question.bonus?.image;
    if (img) frameImages = [{ before: img }];
  }
  // سؤال الاختيار من متعدد: صورة قبل الإجابة، وبعد اختيار الصحيحة، وبعد اختيار
  // أي إجابة خاطئة (لو مفيش صورة "بعد" بتفضل صورة "قبل" ظاهرة).
  const mcqImg = question.type === QUESTION_TYPES.MCQ ? question.mcqImage || {} : null;
  if (mcqImg) {
    let src = mcqImg.before || null;
    if (phase === "resolved" && mcqSelected !== null) {
      const pickedCorrect = Boolean(mcqChoices[mcqSelected]?.isCorrect);
      src = (pickedCorrect ? mcqImg.afterCorrect : mcqImg.afterWrong) || mcqImg.before || null;
    }
    frameImages = src ? [{ before: src }] : [];
  }
  // سؤال الترتيب: صورة قبل الإجابة، وبعد «انتهيت من الترتيب» (لو مفيش "بعد" بتفضل "قبل")
  const ordImg = question.type === QUESTION_TYPES.ORDERING ? question.orderingImage || {} : null;
  if (ordImg) {
    const src = (orderingChecked !== null ? ordImg.after : null) || ordImg.before || null;
    frameImages = src ? [{ before: src }] : [];
  }
  // السؤال "فيه صورة" لو أي صورة (قبل أو بعد الإجابة) موجودة — حتى لو الصورة
  // معمولة "بعد الإجابة" بس — وبتتحسب من أول السؤال عشان عرض النص ما يتغيّرش
  // لما الصورة تظهر.
  const hasImages = mcqImg
    ? Boolean(mcqImg.before || mcqImg.afterCorrect || mcqImg.afterWrong)
    : ordImg
    ? Boolean(ordImg.before || ordImg.after)
    : question.type === QUESTION_TYPES.TEXT &&
      (frameImages || []).some((i) => i?.before || i?.after);
  // توسيط السؤال على الشاشة رأسيًا: للأسئلة النصية اللي مفيهاش بونص، وللاختيار
  // من متعدد (لو في بونص بيفضل المحتوى من فوق عشان يكفي الأسئلة الإضافية).
  const verticallyCentered =
    (question.type === QUESTION_TYPES.TEXT && !hasBonusQuestion) ||
    question.type === QUESTION_TYPES.MCQ;
  // حجز مكان الإجابة (مخفي) قبل ظهورها عشان السؤال مايتحركش لما الإجابة تظهر.
  const reserveAnswerSpace =
    question.type === QUESTION_TYPES.TEXT && !hasBonusQuestion && phase === "question";

  // المؤقت: الإعدادات الفعلية (الجلسة/المنطقة) + سرعته حسب حالات اللاعب الحالي
  // «كسر التعادل» بيستخدم مدة المؤقت بتاعة إعداد الجلسة (من غير تأثير إعدادات المناطق)
  // (أرام: بدون مؤقت خالص)
  const timerCfg = isAram
    ? { enabled: false, seconds: 0, modeActive: false }
    : resolveTimerConfig(effectiveSettings(state.session, regionId), isRuneterra || isTiebreak ? null : region);
  const timerSpeed = (statusEffects.ghost ? 1.5 : 1) * (statusEffects.exhaust ? 0.5 : 1);
  // المؤقت بيشتغل لوحده بعد عرض السؤال بالكامل، ويقف وقت عرض الإجابة
  const timerActive =
    question.type === QUESTION_TYPES.TEXT
      ? phase === "question"
      : question.type === QUESTION_TYPES.MCQ
      ? phase === "question" || phase === "choices"
      : phase === "items" && orderingChecked === null;
  // ويستنى لحد ما صاحب الدور يقبل المساعد ويفعّل الاختيار (أو يرفضه)
  const timerPaused =
    Boolean(
      helperState?.helper &&
        (helperState.stage === "confirm" || (helperState.stage === "revealed" && !helperState.resolved))
    ) || Boolean(pendingEffect);

  return (
    <div
      ref={canvasRef}
      className={`question-canvas ${isAram ? "is-aram" : ""}`}
      style={{
        "--region-color": displayRegion.themeColor,
        backgroundImage: `url(${bgUrl})`,
      }}
    >
      {/* ===== منطقة الرأس (ثابتة الحجم، تدفق عادي) ===== */}
      <div className="question-header-zone" ref={headerZoneRef}>
        <div className="question-top-bar">
          <div className="region-chip" style={{ "--region-color": displayRegion.themeColor }}>
            {marker && <img src={marker} alt="" decoding="async" />}
            <span>{displayRegion.name}</span>
            <span className="question-ordinal-tag">{questionOrdinalLabel(current.index)}</span>
            {isTiebreak && (
              <span className="question-ordinal-tag">
                كسر التعادل · جولة {state.session?.tiebreak?.round || 1}
              </span>
            )}
          </div>
          <button className="btn btn-secondary" style={{ padding: "8px 16px" }} onClick={goToMap}>
            {isTiebreak ? "إلغاء الجولة" : "رجوع للخريطة"}
          </button>
        </div>

        <div className="assist-bar-dock">
          <div className="assist-bar-inner">
            {/* في "المساعدات المغلقة" وفي «كسر التعادل» الأزرار بتفضل ظاهرة بس مقفولة (شكل "مستخدمة") */}
            <AssistBar
              flags={assistsLocked ? { hint: true, helper: true, swap: true } : assistFlags}
              onUse={handleAssistUse}
              forceDisabled={statusEffects.stun || (!assistVisible && !assistsLocked)}
            />
            <div className="points-badge-side">
              {!isAram && <PointsBadge points={displayPoints} size="large" bet={bet === "accepted"} />}
            </div>
          </div>
        </div>

        {/* مؤقت السؤال: جوه منطقة الرأس (على الكمبيوتر مكانه نفس مكانه لأن المنطقة بعرض الشاشة كلها،
            وعلى الموبايل بيتحط في التدفق العادي من غير ما يتداخل) */}
        {timerCfg.enabled && (
          <QuestionTimer
            ref={timerRef}
            seconds={timerCfg.seconds}
            resetKey={`${current.index}:${questionKey}`}
            speed={timerSpeed}
            frozen={Boolean(statusEffects.zonya)}
            active={timerActive}
            paused={timerPaused}
          />
        )}

        {showStatusDock && (
          <div className="status-icons-dock">
            <StatusEffectIcons
              effects={statusEffects}
              participants={state.session.participants}
              onClear={(status, clearValue = false) =>
                actions.setStatusEffect(participant.id, status, clearValue)
              }
            />
          </div>
        )}
      </div>

      {(() => {
        const showBoth = Boolean(helperState && pinnedFx && isOpenType(ASSIST_TYPES.HELPER));
        if (!helperState && !pinnedFx) return null;

        if (!showBoth) {
          const activeIsLocal = Boolean(helperState);
          const active = activeIsLocal ? helperState : pinnedFx;
          return (
            <HelperBubble
              helper={active.helper}
              exhausted={activeIsLocal ? active.exhausted : false}
              stage={activeIsLocal ? active.stage : "revealed"}
              resolved={active.resolved}
              onAccept={activeIsLocal ? handleHelperAccept : undefined}
              onReject={activeIsLocal ? handleHelperReject : undefined}
              onPickChoice={(c) => handleChoiceClick(c, activeIsLocal ? "local" : "pinned")}
              isPinned={!activeIsLocal}
              onClosePinned={() => participant && actions.clearPinnedHelper(participant.id)}
            />
          );
        }

        const expandedFx = expandedSide === "local" ? helperState : pinnedFx;
        const collapsedFx = expandedSide === "local" ? pinnedFx : helperState;
        const collapsedSource = expandedSide === "local" ? "pinned" : "local";

        return (
          <>
            <HelperBubble
              helper={expandedFx.helper}
              exhausted={expandedSide === "local" ? expandedFx.exhausted : false}
              stage={expandedSide === "local" ? expandedFx.stage : "revealed"}
              resolved={expandedFx.resolved}
              onAccept={expandedSide === "local" ? handleHelperAccept : undefined}
              onReject={expandedSide === "local" ? handleHelperReject : undefined}
              onPickChoice={(c) => handleChoiceClick(c, expandedSide)}
              isPinned={expandedSide === "pinned"}
              onClosePinned={() => participant && actions.clearPinnedHelper(participant.id)}
            />
            <button
              className="helper-shortcut-icon fade-in"
              onClick={() => setExpandedSide(collapsedSource)}
              title={`إظهار فقاعة ${collapsedFx.helper?.name || "المساعد الآخر"}`}
            >
              <img src={resolveImageSrc(collapsedFx.helper?.image)} alt="" decoding="async" />
            </button>
          </>
        );
      })()}

      {notice && <div className="swap-notice fade-in">{notice}</div>}

      {pendingEffect && (
        <PlayerPickerModal
          participants={state.session.participants}
          excludeIds={[participant?.id, ...pendingEffect.excludeIds]}
          pickedCount={pendingEffect.pickedCount}
          totalCount={pendingEffect.totalCount}
          onPick={handlePickTarget}
          onClose={() => setPendingEffect(null)}
        />
      )}

      {/* ===== منطقة المحتوى (الوحيدة القابلة للتمدد والتمرير) ===== */}
      <div
        className={`question-content-zone ${hasImages ? "has-image" : ""} ${verticallyCentered ? "v-center" : ""}`}
      >
        <div className="question-panel fade-in">
          {phase !== "empty" && (
            <div className="question-text-block fade-in">
              {question.header && <p className="question-header-text">{question.header}</p>}
              <p className="question-text">{question.questionText}</p>
              {hintVisible && (
                <div className="hint-box fade-in">
                  💡 {question.hint || "لا توجد تلميحة مكتوبة لهذا السؤال."}
                </div>
              )}
            </div>
          )}

          <div className={`question-body-grid ${question.type === QUESTION_TYPES.MCQ ? "mcq-layout" : ""}`}>
            <div className="question-col question-col-hint" />

            <div className="question-col question-col-center">
              {question.type === QUESTION_TYPES.MCQ &&
                (phase === "question" || phase === "choices" || phase === "resolved") && (
                  <McqGrid
                    choices={mcqChoices}
                    selectedIndex={mcqSelected}
                    onSelect={handleMcqSelect}
                    visible
                  />
                )}

              {question.type === QUESTION_TYPES.ORDERING && phase === "items" && (
                <>
                  <OrderingBoard
                    items={orderingItems}
                    correctItems={question.items}
                    onReorder={handleOrderingReorder}
                    checkedPositions={orderingChecked}
                  />
                  {orderingChecked === null && (
                    <button className="btn btn-primary ordering-done-inline" onClick={handleOrderingCheck}>
                      انتهيت من الترتيب
                    </button>
                  )}
                </>
              )}

              {/* توضيح إضافي بعد اختيار الإجابة (اختيار من متعدد) أو بعد انتهاء الترتيب */}
              {((question.type === QUESTION_TYPES.MCQ && phase === "resolved") ||
                (question.type === QUESTION_TYPES.ORDERING && orderingChecked !== null)) &&
                question.explanation && (
                  <div className="answer-block explanation-limited fade-in">
                    <p className="explanation-text">{question.explanation}</p>
                  </div>
                )}

              {reserveAnswerSpace && (
                <div className="answer-block" style={{ visibility: "hidden" }} aria-hidden="true">
                  <AnswerText text={question.answerText} />
                  {question.explanation && <p className="explanation-text">{question.explanation}</p>}
                </div>
              )}

              {showAnswerZone && (
                <div className="answer-block fade-in">
                  <AnswerText text={question.answerText} />
                  {question.explanation && (
                    <p className="explanation-text">{question.explanation}</p>
                  )}
                </div>
              )}

              {(phase === "bonus_question" || phase === "bonus_answer") && (
                <div className="stack fade-in" style={{ width: "100%", alignItems: "center" }}>
                  <div className="bonus-divider">
                    <span>
                      سؤال بونص (بـ <bdi dir="ltr">{bonusPointsParts(question.bonus?.points).num}</bdi>{" "}
                      {bonusPointsParts(question.bonus?.points).noun})
                    </span>
                  </div>
                  <p className="question-text">{question.bonus?.questionText}</p>
                </div>
              )}

              {phase === "bonus_answer" && (
                <div className="answer-block fade-in">
                  <AnswerText text={question.bonus?.answerText} />
                </div>
              )}
            </div>

            <div className="question-col question-col-image">
            </div>
          </div>
        </div>
      </div>

      {/* صورة السؤال: إطار ثابت على يسار الشاشة (خارج تدفق الأعمدة عشان وجودها
          ما يزحزحش أي عنصر تاني)، والصورة جواه دايمًا object-fit: cover. */}
      {(question.type === QUESTION_TYPES.TEXT || question.type === QUESTION_TYPES.MCQ || question.type === QUESTION_TYPES.ORDERING) &&
        phase !== "empty" && (
        <ImageBlock images={frameImages} revealed={question.type === QUESTION_TYPES.TEXT && (phase === "answer" || inBonus)} />
      )}

      {/* سؤال صورته بتظهر بعد الإجابة بس: نحجز مكانها من الأول عشان السؤال مايتحركش */}
      {hasImages && phase !== "empty" &&
        !(frameImages || []).some((i) => i?.before || (question.type === QUESTION_TYPES.TEXT && (phase === "answer" || inBonus) && i?.after)) && (
          <div className="question-images image-reserve" data-count={Math.max(1, (frameImages || []).filter((i) => i?.after).length)} aria-hidden="true" />
        )}

      {/* mini map جسر أرام (تحت نافذة الشخصية المساعدة) */}
      {isAram && (
        <AramMinimap
          total={state.session.regionProgress?.[ARAM_ID]?.order?.length || 0}
          answered={state.session.regionProgress?.[ARAM_ID]?.currentIndex || 0}
          losses={state.session.aram?.losses || []}
          participants={state.session.participants}
          showPacks={state.session.settings?.aramHealthPacks !== false}
        />
      )}

      {/* نافذة الرهان قبل ظهور السؤال */}
      {betPending && (
        <div className="bet-overlay">
        <div className="bet-panel scale-pop">
          <div className="bet-panel-icon">💰</div>
          <p className="bet-panel-text">
            عايز تراهن هتعرف تجاوب السؤال دا ولا لا؟
            <br />
            <span>(المكسب او الخسارة هيبقو الضعف)</span>
          </p>
          <div className="bet-panel-buttons">
            <button
              className="bet-btn bet-accept"
              onClick={() => setBetState({ key: betKey, value: "accepted" })}
            >
              قبول الرهان
            </button>
            <button
              className="bet-btn bet-reject"
              onClick={() => setBetState({ key: betKey, value: "rejected" })}
            >
              رفض الرهان
            </button>
          </div>
        </div>
        </div>
      )}

      {/* ===== منطقة التذييل (ثابتة الحجم، مدفوعة تلقائيًا لأسفل الشاشة
          الفعلية بفضل flex:1 لمنطقة المحتوى) ===== */}
      <div className="question-footer-zone" ref={footerZoneRef}>
        <div className={`question-actions ${statusEffects.freeze ? "frozen-stack" : ""}`}>
          {primaryLabel && (
            <button
              className={`btn ${isAram ? "btn-aram-correct" : "btn-primary"} ${statusEffects.freeze ? "btn-frozen" : ""}`}
              onClick={advancePrimary}
            >
              {primaryLabel}
            </button>
          )}
          {isFullyRevealed && (
            <button
              className={`btn btn-primary ${statusEffects.freeze ? "btn-frozen" : ""}`}
              onClick={goNext}
            >
              {isAram ? "إجابة صحيحة" : isLast ? (isTiebreak ? "إلى النتيجة" : "إلى الخريطة") : "السؤال التالي"}
            </button>
          )}
          {isAram && isFullyRevealed && (
            <button className="btn btn-aram-wrong" onClick={handleAramWrong}>
              إجابة خاطئة💀
            </button>
          )}
          {/* نفس زر «انتهيت من الترتيب» بس في التذييل: بيظهر على الموبايل بدل اللي جوه المحتوى
              (على الكمبيوتر مخفي، والزر اللي جوه المحتوى هو اللي بيظهر) */}
          {question.type === QUESTION_TYPES.ORDERING && phase === "items" && orderingChecked === null && (
            <button className="btn btn-primary ordering-done-footer" onClick={handleOrderingCheck}>
              انتهيت من الترتيب
            </button>
          )}
        </div>
      </div>

      <Scoreboard />
    </div>
  );
}
