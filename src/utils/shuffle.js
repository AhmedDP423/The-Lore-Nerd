/**
 * يرجّع نسخة جديدة من المصفوفة بعد خلط عناصرها عشوائيًا (Fisher-Yates).
 * لا يُعدّل المصفوفة الأصلية.
 */
export function shuffle(array) {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** يرجّع عنصر عشوائي واحد من مصفوفة */
export function pickRandom(array) {
  if (!array || array.length === 0) return undefined;
  return array[Math.floor(Math.random() * array.length)];
}

/**
 * اختيار عشوائي "مرجّح" — يفيد في اختيار سؤال أصعب باحتمالية أعلى عند الاستبدال.
 * weightFn(item) ترجع رقم موجب (كل ما زاد كل ما زادت فرصة الاختيار).
 */
export function pickWeighted(array, weightFn) {
  if (!array || array.length === 0) return undefined;
  const weights = array.map((item) => Math.max(0.0001, weightFn(item)));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < array.length; i++) {
    r -= weights[i];
    if (r <= 0) return array[i];
  }
  return array[array.length - 1];
}
