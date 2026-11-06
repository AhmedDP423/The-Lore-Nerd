import { resolveImageSrc } from "../storage/imageCache.js";

/**
 * تحميل وفك ترميز (decode) صور الأسئلة القادمة مقدّمًا، عشان تظهر فورًا وقت
 * عرض السؤال بدل ما تستنى ثواني. الصور بتتحط في Map عشان المتصفح مايتخلّصش
 * منها قبل ما تتعرض.
 */
const kept = new Map();

export function preloadImages(values) {
  for (const v of values) {
    const src = resolveImageSrc(v);
    if (!src || typeof src !== "string" || kept.has(src)) continue;
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    kept.set(src, img);
    if (img.decode) img.decode().catch(() => {});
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
