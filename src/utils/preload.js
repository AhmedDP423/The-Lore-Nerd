import { resolveImageSrc, ensureCropped, splitCrop } from "../storage/imageCache.js";
import {
  REGION_DEFINITIONS,
  ARAM_DEF,
  RUNETERRA_DEF,
  getRegionMarker,
  getDefaultRegionBackground,
  getDefaultRuneterraMapImage,
  getDefaultRuneterraMapUnmarkedImage,
} from "../data/regions.js";

/**
 * تحميل وفك ترميز (decode) الصور مقدّمًا عشان تظهر فورًا بدل ما تستنى ثواني.
 *
 * - الأساسيات (الخريطة وشعارات المناطق وخلفياتها): بتتحمّل أول ما البرنامج يفتح (pin)
 *   وبتفضل محفوظة طول الجلسة. انظر essentialImageRefs.
 * - صور الأسئلة والمساعدين: بتتحمّل قدّام اللعب (أول 4 أسئلة في الإنترو، وبعدها أول بأول).
 * - الصور المقصوصة: بنجهّز القص نفسه (وده بينزّل الأصل مرة واحدة) وبعدين نفك ترميز الناتج.
 * - طابور بالترتيب وكام صورة بس في نفس الوقت، والأولوية (priority) بتقدّم الصورة على اللي
 *   مستني في الطابور — زي خلفية المنطقة اللي المستخدم لسه داخلها.
 * - اللي مش مثبّت (pin) ليه حد أقصى: الأقدم بيتشال، عشان الذاكرة ما تكبرش في جلسة طويلة.
 */
const MAX_KEPT = 48;
const kept = new Map(); // صور الأسئلة (محدودة)
const pinned = new Map(); // الأساسيات (دايمة)

function keep(key, img, pin) {
  if (pin) {
    pinned.set(key, img);
    return;
  }
  kept.set(key, img);
  while (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value);
}

const known = (key) => kept.has(key) || pinned.has(key);

// ---- الطابور
const MAX_PARALLEL = 3;
const queue = []; // { key, task }
const queued = new Map(); // key -> entry (لسه ما بدأش)
let active = 0;

function pump() {
  // العاجل (الأولوية) بيبدأ فورًا حتى لو الطابور مليان، عشان الصورة اللي المستخدم محتاجها دلوقتي ما تستناش
  while (queue.length && (active < MAX_PARALLEL || queue[0].urgent)) {
    const entry = queue.shift();
    queued.delete(entry.key);
    active++;
    Promise.resolve()
      .then(entry.task)
      .catch(() => {})
      .finally(() => {
        active--;
        pump();
      });
  }
}

// متطلبة قبل كده ولسه ما بدأتش: نقدّمها لأول الطابور (لو بدأت أو خلصت مفيش حاجة نعملها)
function bump(key) {
  const entry = queued.get(key);
  if (!entry) return;
  queue.splice(queue.indexOf(entry), 1);
  entry.urgent = true;
  queue.unshift(entry);
  pump();
}

function enqueue(key, task, priority) {
  const entry = { key, task, urgent: priority };
  queued.set(key, entry);
  if (priority) queue.unshift(entry);
  else queue.push(entry);
  pump();
}

function warm(src, key, pin) {
  if (!src || typeof src !== "string") return Promise.resolve();
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  keep(key, img, pin);
  return img.decode ? img.decode().catch(() => {}) : Promise.resolve();
}

/**
 * values: مراجع صور (مسار/Data URL/قيمة مقصوصة).
 * options.priority: الصور دي تتقدّم على أي حاجة مستنية في الطابور (بنفس ترتيبها).
 * options.pin: الصور دي تفضل محفوظة طول الجلسة (للأساسيات).
 */
export function preloadImages(values, { priority = false, pin = false } = {}) {
  // مع الأولوية بنحط الأخيرة الأول، عشان الأولى تطلع في أول الطابور
  const list = priority ? [...values].reverse() : values;
  for (const v of list) {
    if (!v || typeof v !== "string") continue;
    if (splitCrop(v).rect) {
      // مقصوصة: القص هو اللي هيتعرض، فنجهّزه ونسخّن الناتج (مش الأصل غير المقصوص)
      if (known(v)) {
        if (priority) bump(v);
        continue;
      }
      keep(v, null, pin);
      enqueue(v, () => ensureCropped(v).then((url) => (url ? warm(url, v, pin) : null)), priority);
      continue;
    }
    const src = resolveImageSrc(v);
    if (!src) continue;
    if (known(src)) {
      if (priority) bump(src);
      continue;
    }
    keep(src, null, pin);
    enqueue(src, () => warm(src, src, pin), priority);
  }
}

/** خلفية منطقة: المخصّصة (من الأدمن) لو موجودة، وإلا الافتراضية الثابتة. */
export function regionBackgroundRef(region) {
  if (!region) return null;
  if (region.id === ARAM_DEF.id) return ARAM_DEF.defaultBackground;
  if (region.id === RUNETERRA_DEF.id) return null;
  return region.assets?.background || getDefaultRegionBackground(region.id);
}

/**
 * الأساسيات بالترتيب اللي المستخدم هيحتاجها بيه:
 *  1) الخريطة (النسخة بدون تحديد اللي بتظهر الأول، وبعدها الكاملة)
 *  2) شعارات المناطق اللي فوق الخريطة
 *  3) خلفيات كل المناطق
 */
export function essentialImageRefs(state) {
  const refs = [getDefaultRuneterraMapUnmarkedImage(), getDefaultRuneterraMapImage()];
  for (const r of REGION_DEFINITIONS) refs.push(getRegionMarker(r.id));
  refs.push(ARAM_DEF.defaultMarker, RUNETERRA_DEF.defaultMarker);
  for (const r of REGION_DEFINITIONS) refs.push(regionBackgroundRef(state?.regionsData?.[r.id] || r));
  refs.push(ARAM_DEF.defaultBackground);
  return refs.filter(Boolean);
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
