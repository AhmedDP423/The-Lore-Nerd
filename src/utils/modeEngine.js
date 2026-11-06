import { shuffle } from "./shuffle";
import { isAuto } from "../data/constants";

/**
 * يبني ترتيب الأسئلة النهائي + النقاط المعروضة لكل سؤال بناءً على الـMode المُختار.
 * لا يُعدّل بنك الأسئلة الأصلي إطلاقًا (displayPoints منفصلة عن points الحقيقية
 * المخزّنة وقت الإعداد في الـAdمن).
 *
 * @param {object} modeConfig إعدادات خاصة بالـMode نفسه (مثلاً harmonyPoints
 *   لمود "الانسجام")، بتُقرأ من region.modes[].config في الأدمن.
 * @returns {{ order: {questionId:string, displayPoints:number}[], meta: object }}
 */
export function buildRegionOrder(modeId, questions, modeConfig = {}) {
  if (!questions || questions.length === 0) {
    return { order: [], meta: {} };
  }

  switch (modeId) {
    case "all_negative": {
      const sorted = [...questions].sort(
        (a, b) => Math.abs(a.points) - Math.abs(b.points)
      );
      return {
        order: sorted.map((q) => ({
          questionId: q.id,
          displayPoints: -Math.abs(q.points),
        })),
        meta: {},
      };
    }

    case "harmony": {
      // القيمة بقت تُكتب يدويًا من الأدمن (region.modes[].config.harmonyPoints)
      // بدل ما تُحسب تلقائيًا كمتوسط نقاط أسئلة المنطقة.
      const harmonyValue = Math.max(1, Math.round(modeConfig.harmonyPoints ?? 5));
      const shuffled = shuffle(questions);
      return {
        order: shuffled.map((q) => ({
          questionId: q.id,
          displayPoints: harmonyValue,
        })),
        meta: { harmonyValue },
      };
    }

    case "default":
    default: {
      const sorted = [...questions].sort((a, b) => a.points - b.points);
      return {
        order: sorted.map((q) => ({
          questionId: q.id,
          displayPoints: q.points,
        })),
        meta: {},
      };
    }
  }
}

/**
 * يحسب النقاط المعروضة لسؤال واحد بمعزل عن باقي البنك — يُستخدم عند
 * "استبدال السؤال" (نحتاج نحسب displayPoints للسؤال الجديد بنفس منطق الـMode
 * الحالي للمنطقة، باستخدام meta المحفوظة وقت أول بناء للترتيب).
 */
export function computeSinglePoints(modeId, question, meta = {}) {
  switch (modeId) {
    case "all_negative":
      return -Math.abs(question.points);
    case "harmony":
      return meta.harmonyValue ?? question.points;
    case "default":
    default:
      return question.points;
  }
}

export function getQuestionById(questionBank, questionId) {
  return questionBank.find((q) => q.id === questionId);
}

/**
 * أسئلة منطقة بعد تطبيق «درجة صعوبة الأسئلة» في إعدادات الجلسة:
 *  - تلقائي: كل الأسئلة (الصعوبات الثلاثة مع بعض).
 *  - سهلة/متوسطة/صعبة: أسئلة الدرجة دي بس.
 * استثناء أمان وحيد: لو المنطقة مفيهاش ولا سؤال بالدرجة دي، بنرجّع بنكها كامل
 * عشان المنطقة ماتفضلش فاضية (والإعداد بيحذّر صاحب المشروع من ده).
 */
export function filterBankByDifficulty(questionBank, difficulty) {
  const bank = questionBank || [];
  if (!difficulty || isAuto(difficulty)) return bank;
  const filtered = bank.filter((q) => (q.difficulty || "medium") === difficulty);
  return filtered.length > 0 ? filtered : bank;
}

/** هل المنطقة فعلاً فيها أسئلة بالصعوبة دي (يعني الفلترة هتتطبق من غير الاستثناء)؟ */
export function regionHasDifficulty(questionBank, difficulty) {
  if (!difficulty || isAuto(difficulty)) return true;
  return (questionBank || []).some((q) => (q.difficulty || "medium") === difficulty);
}

/**
 * يجهّز "الحوض" الفعلي من أسئلة المنطقة اللي هيتبنى منه ترتيب الجلسة،
 * بتطبيق إعدادات الجلسة العامة (session.settings):
 *  - difficulty: ظهور أسئلة الدرجة المختارة فقط (أو تلقائي = كل الدرجات).
 *  - questionsPerRegion: عدد الأسئلة المطلوب لكل منطقة، باختيار عشوائي
 *    من الأسئلة المؤهّلة بعد الفلترة.
 *
 * @param {string[]} excludeIds أرقام أسئلة اتشافت قبل كده في نفس المنطقة
 *   خلال هذه الجلسة (عشان لو المتسابق دخل نفس المنطقة تاني بعد ما خلّصها،
 *   يحصل على أسئلة جديدة بقدر الإمكان). لو الأسئلة "الجديدة" المتاحة أقل من
 *   العدد المطلوب، بيرجع لاستخدام الحوض كامل (بما فيه المُعاد) بدل ما يبخّس
 *   عدد الأسئلة عن المطلوب.
 */
export function selectRegionQuestionPool(questionBank, settings = {}, excludeIds = []) {
  const { difficulty, questionsPerRegion } = settings;
  const pool = filterBankByDifficulty(questionBank, difficulty);

  const count = questionsPerRegion || pool.length;

  const freshPool = pool.filter((q) => !excludeIds.includes(q.id));
  const finalPool = freshPool.length >= count ? freshPool : pool;

  return shuffle(finalPool).slice(0, Math.min(count, finalPool.length));
}

/**
 * «تطبيق نظام توزيع نقاط الأسئلة»: يرتّب الأسئلة في «دفعات» بحجم عدد اللاعبين،
 * وكل دفعة كل أسئلتها بنفس النقاط — فكل لاعب بياخد سؤال بنفس النقاط زي باقي
 * اللاعبين (لأن الأدوار بتلف على اللاعبين بالترتيب).
 *  - نقاط الدفعة بتتحدد من أول سؤال متبقي في الترتيب الأصلي (يعني بيتبع ترتيب
 *    الـMode: مثلاً أول سؤال +2 → الدفعة كلها +2، والسؤال الرابع لو +1 → الدفعة
 *    اللي بعدها +1، وهكذا).
 *  - لو الأسئلة اللي بنفس النقاط مش كفاية لإكمال الدفعة: بنجيب سؤال أقل منه
 *    بنقطة واحدة (من الأسئلة المتبقية أو من `extras` = أسئلة المنطقة اللي ماتختارتش
 *    في الحوض). ولو مفيش، أقرب أقل، ولو النقاط أصلاً 1 (أو مفيش أقل) بنجيب الأعلى
 *    منه (بنقطة أو أكتر) طالما متاح.
 *  - المقارنة بالقيمة المطلقة للنقاط المعروضة (عشان مود "كله سالب" يشتغل صح).
 *
 * @param {{displayPoints:number}[]} entries الأسئلة بترتيبها الأصلي
 * @param {number} n عدد اللاعبين (حجم الدفعة)
 * @param {{displayPoints:number}[]} extras أسئلة احتياطية (نفس شكل entries)
 * @returns نفس entries بترتيب جديد وبنفس الطول
 */
export function distributeByPoints(entries, n, extras = []) {
  const total = entries.length;
  if (n <= 1 || total <= 1) return entries;

  const mag = (e) => Math.abs(e.displayPoints);
  const remaining = [...entries];
  const spare = [...extras];
  const out = [];

  // يسحب سؤال بقيمة مطلقة محددة (يفضّل من المتبقي، وبعدين من الاحتياطي)
  const takeWithMagnitude = (m) => {
    let i = remaining.findIndex((e) => mag(e) === m);
    if (i >= 0) return remaining.splice(i, 1)[0];
    i = spare.findIndex((e) => mag(e) === m);
    if (i >= 0) return spare.splice(i, 1)[0];
    return null;
  };

  while (remaining.length > 0 && out.length < total) {
    const head = remaining.shift();
    const v = mag(head);
    const block = [head];

    // أسئلة بنفس النقاط
    while (block.length < n && out.length + block.length < total) {
      const same = takeWithMagnitude(v);
      if (!same) break;
      block.push(same);
    }

    // استثناء: الأسئلة مش كفاية → أقل بنقطة، وبعدها أقرب أقل، وبعدها الأعلى
    while (block.length < n && out.length + block.length < total) {
      const available = [...remaining, ...spare].map(mag);
      if (available.length === 0) break;
      const lower = available.filter((m) => m < v).sort((a, b) => b - a);
      const higher = available.filter((m) => m > v).sort((a, b) => a - b);
      const target = lower.length > 0 && v > 1 ? lower[0] : higher.length > 0 ? higher[0] : lower[0];
      if (target === undefined) break;
      block.push(takeWithMagnitude(target));
    }

    out.push(...block);
  }

  // لو لسه فاضل أسئلة (لما بنستخدم احتياطي) مش هنزوّد على العدد الأصلي
  return out.slice(0, total);
}
