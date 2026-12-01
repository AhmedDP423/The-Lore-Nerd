import { resolveImageSrc, ensureCropped, splitCrop } from "../storage/imageCache.js";

/**
 * تحميل وفك ترميز (decode) صور الأسئلة القادمة مقدّمًا، عشان تظهر فورًا وقت
 * عرض السؤال بدل ما تستنى ثواني. الصور بتتحط في Map عشان المتصفح مايتخلّصش
 * منها قبل ما تتعرض.
 *
 * - الصور المقصوصة: بنجهّز القص نفسه (وده بينزّل الأصل مرة واحدة) وبعدين نفك ترميز الناتج.
 * - الـMap ليها حد أقصى: الأقدم بيتشال، عشان الذاكرة ما تكبرش على مدار جلسة طويلة.
 */
const MAX_KEPT = 48;
const kept = new Map();

function keep(key, img) {
  kept.set(key, img);
  while (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value);
}

/**
 * طابور بالترتيب: كام صورة بس في نفس الوقت (الأولوية للأقدم في الطلب = السؤال الحالي
 * قبل الأسئلة الجاية)، عشان على النت البطيء صور السؤال الحالي ما تتزاحمش مع اللي بعدها.
 */
const MAX_PARALLEL = 3;
const queue = [];
let active = 0;

function pump() {
  while (active < MAX_PARALLEL && queue.length) {
    const task = queue.shift();
    active++;
    Promise.resolve()
      .then(task)
      .catch(() => {})
      .finally(() => {
        active--;
        pump();
      });
  }
}

function enqueue(task) {
  queue.push(task);
  pump();
}

function warm(src, key = src) {
  if (!src || typeof src !== "string") return Promise.resolve();
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  keep(key, img);
  return img.decode ? img.decode().catch(() => {}) : Promise.resolve();
}

export function preloadImages(values) {
  for (const v of values) {
    if (!v || typeof v !== "string") continue;
    if (splitCrop(v).rect) {
      // مقصوصة: القص هو اللي هيتعرض، فنجهّزه ونسخّن الناتج (مش الأصل غير المقصوص)
      if (kept.has(v)) continue;
      keep(v, null);
      enqueue(() => ensureCropped(v).then((url) => (url ? warm(url, v) : null)));
      continue;
    }
    const src = resolveImageSrc(v);
    if (!src || kept.has(src)) continue;
    keep(src, null);
    enqueue(() => warm(src));
  }
}

/** كل مراجع الصور داخل سؤال (قبل/بعد، بونص، اختيارات، عناصر ترتيب). */
export function questionImageRefs(q) {
  if (!q) return [];
  const refs = [];
  for (const img of q.images || []) {
    if (img?.before) refs.push(img.before);
    if (img?.after) refs.push(img.after);
  }
  if (q.mcqImage) {
    if (q.mcqImage.before) refs.push(q.mcqImage.before);
    if (q.mcqImage.afterCorrect) refs.push(q.mcqImage.afterCorrect);
    if (q.mcqImage.afterWrong) refs.push(q.mcqImage.afterWrong);
  }
  if (q.orderingImage?.before) refs.push(q.orderingImage.before);
  if (q.orderingImage?.after) refs.push(q.orderingImage.after);
  if (q.bonus?.image) refs.push(q.bonus.image);
  if (q.bonus?.imageAfter) refs.push(q.bonus.imageAfter);
  for (const c of q.choices || []) if (c && typeof c === "object" && c.image) refs.push(c.image);
  for (const it of q.items || []) if (it && typeof it === "object" && it.image) refs.push(it.image);
  return refs;
}

/** صور شخصية مساعدة (الصورة + صور اختياراتها). */
export function helperImageRefs(h) {
  if (!h) return [];
  const refs = [];
  if (h.image) refs.push(h.image);
  for (const c of h.choices || []) if (c?.image) refs.push(c.image);
  return refs;
}
