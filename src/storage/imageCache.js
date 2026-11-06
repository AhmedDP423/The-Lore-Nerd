import { idbPut, idbDelete, idbGetAll, idbClear } from "./imageDb.js";

/**
 * أي صورة بترفع من دلوقتي فصاعدًا بتتخزّن في IndexedDB (مش جوه الـstate
 * المحفوظ في localStorage)، وبيترجعلها مرجع خفيف بالشكل: "idb://<فولدر>/<id>"
 * يتخزن هو بس جوه الـstate. الكاش هنا بيحمّل كل الصور مرة واحدة عند فتح
 * البرنامج عشان أي مكان في الواجهة يقدر "يحلّ" المرجع لصورة فعلية فورًا
 * (بدون انتظار) وقت العرض.
 *
 * أي قيمة مش بادئة بـ"idb://" (يعني مسار static زي /assets/... أو صورة
 * base64 قديمة كانت متخزّنة قبل التحديث ده) بترجع زي ما هي من غير أي تغيير
 * — عشان البيانات القديمة تفضل شغالة عادي بدون أي هجرة إجبارية.
 */

const REF_PREFIX = "idb://";
let cache = new Map(); // id -> dataUrl (للتخزين والتصدير)
let urlCache = new Map(); // id -> blob: URL (للعرض: أسرع بكتير في الفك والرسم من base64 ضخم)
let ready = false;

/** dataUrl → blob URL. الصور الكبيرة كـbase64 جوه src كانت بتتأخر ثواني في أول عرض. */
async function toBlobUrl(dataUrl) {
  try {
    const blob = await (await fetch(dataUrl)).blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

async function cacheBlobUrl(id, dataUrl) {
  const old = urlCache.get(id);
  if (old) URL.revokeObjectURL(old);
  const url = await toBlobUrl(dataUrl);
  if (url) urlCache.set(id, url);
}

/** تصغير الصور الضخمة وقت الرفع (أقصى بُعد 2000px) عشان تتحمّل وتتعرض بسرعة. */
async function downscaleDataUrl(dataUrl, maxDim = 2000) {
  try {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h || Math.max(w, h) <= maxDim) return dataUrl;
    const scale = maxDim / Math.max(w, h);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = canvas.toDataURL("image/webp", 0.92);
    return out.startsWith("data:image/webp") && out.length < dataUrl.length ? out : dataUrl;
  } catch {
    return dataUrl;
  }
}

function uid() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** بتتنادى مرة واحدة بس عند بداية تشغيل البرنامج (انظر GameContext.jsx). */
export async function hydrateImageCache() {
  try {
    cache = await idbGetAll();
  } catch (err) {
    console.error("تعذّر تحميل الصور المخزّنة:", err);
    cache = new Map();
  }
  // تحويل كل الصور لـblob URLs قبل ما البرنامج يبدأ يعرض (عشان الـsrc ما يتغيّرش بعد العرض)
  await Promise.all([...cache.entries()].map(([id, dataUrl]) => cacheBlobUrl(id, dataUrl)));
  ready = true;
}

export function isImageCacheReady() {
  return ready;
}

/** يحوّل أي قيمة صورة مخزّنة في الـstate (مرجع idb://، أو مسار static، أو
 * base64 قديم) لمصدر فعلي صالح لاستخدامه في <img src=...> مباشرة. */
export function resolveImageSrc(value) {
  if (!value) return value;
  if (typeof value !== "string" || !value.startsWith(REF_PREFIX)) return value;
  const id = value.slice(REF_PREFIX.length);
  return urlCache.get(id) || cache.get(id) || null;
}

/** بتتخزن صورة جديدة (category = "questions" | "helpers" | "regions" | "map")
 * وبترجع المرجع الخفيف اللي يتخزن هو بس جوه الـstate. */
export async function storeImage(category, dataUrl, { original = null } = {}) {
  const id = `${category}/${uid()}`;
  if (category !== "icons") dataUrl = await downscaleDataUrl(dataUrl);
  await idbPut(id, dataUrl);
  cache.set(id, dataUrl);
  await cacheBlobUrl(id, dataUrl);
  // الأصل بيتحفظ دايمًا (قبل القص) عشان نقدر نعدّل القص بعدين على الصورة الكاملة
  if (original) {
    const orig = await downscaleDataUrl(original, 2400);
    await idbPut(`${id}${ORIG_SUFFIX}`, orig);
    cache.set(`${id}${ORIG_SUFFIX}`, orig);
  }
  const ref = `${REF_PREFIX}${id}`;
  if (session) session.created.add(ref);
  return ref;
}

const ORIG_SUFFIX = "~orig";
const RECTS_KEY = "lol-quiz-crop-rects";

function readRects() {
  try {
    return JSON.parse(localStorage.getItem(RECTS_KEY) || "{}") || {};
  } catch {
    return {};
  }
}
function writeRects(map) {
  try {
    localStorage.setItem(RECTS_KEY, JSON.stringify(map));
  } catch {
    /* تجاهل */
  }
}

/** الصورة الأصلية (قبل القص) لمرجع صورة، أو null لو مفيش أصل محفوظ. */
export function getOriginalSrc(ref) {
  if (!ref || typeof ref !== "string" || !ref.startsWith(REF_PREFIX)) return null;
  return cache.get(`${ref.slice(REF_PREFIX.length)}${ORIG_SUFFIX}`) || null;
}

/** آخر مستطيل قص (بإحداثيات الصورة الأصلية) متحفوظ لمرجع صورة. */
export function getCropRect(ref) {
  if (!ref || typeof ref !== "string") return null;
  return readRects()[ref.slice(REF_PREFIX.length)] || null;
}
export function setCropRect(ref, rect) {
  if (!ref || !rect) return;
  const map = readRects();
  map[ref.slice(REF_PREFIX.length)] = rect;
  writeRects(map);
}

/** أي قيمة صورة (blob: / data: / مرجع) → dataUrl (علشان نخزّنها كأصل). */
export async function toDataUrl(src) {
  if (!src) return null;
  if (src.startsWith("data:")) return src;
  try {
    const blob = await (await fetch(src)).blob();
    return await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** نسخة مستقلة تمامًا من صورة مخزّنة (بأصلها ومستطيل قصها) — للنسخ من المساعدين مثلًا. */
export async function duplicateStoredImage(ref) {
  if (!ref || typeof ref !== "string" || !ref.startsWith(REF_PREFIX)) return ref;
  const oldId = ref.slice(REF_PREFIX.length);
  const data = cache.get(oldId);
  if (!data) return ref;
  const newId = `${oldId.split("/")[0]}/${uid()}`;
  await idbPut(newId, data);
  cache.set(newId, data);
  await cacheBlobUrl(newId, data);
  const orig = cache.get(`${oldId}${ORIG_SUFFIX}`);
  if (orig) {
    await idbPut(`${newId}${ORIG_SUFFIX}`, orig);
    cache.set(`${newId}${ORIG_SUFFIX}`, orig);
  }
  const rect = readRects()[oldId];
  if (rect) {
    const map = readRects();
    map[newId] = rect;
    writeRects(map);
  }
  return `${REF_PREFIX}${newId}`;
}

/* ---------- جلسة تعديل: حذف الصور القديمة بيتأجّل لحد «حفظ» ---------- */
let session = null; // { created:Set, pending:Set }

export function beginImageSession() {
  session = { created: new Set(), pending: new Set() };
}
/** حذف مؤجّل: الصورة القديمة بتتشال فعليًا بعد الحفظ بس. */
export function deferDeleteImage(ref) {
  if (!ref || typeof ref !== "string" || !ref.startsWith(REF_PREFIX)) return;
  if (session) session.pending.add(ref);
  else deleteStoredImage(ref);
}
/** تم الحفظ: نشيل الصور اللي اتستبدلت. */
export async function commitImageSession() {
  const s = session;
  session = null;
  if (!s) return;
  for (const ref of s.pending) await deleteStoredImage(ref);
}
/** خرجنا من غير حفظ: نشيل الصور اللي اترفعت في الجلسة دي، والقديمة تفضل زي ما هي. */
export async function rollbackImageSession() {
  const s = session;
  session = null;
  if (!s) return;
  for (const ref of s.created) await deleteStoredImage(ref);
}

/** بتحذف صورة (لو المرجع فعلاً idb://؛ غير كده no-op بأمان — زي مسارات
 * static أو قيم null) — بتتنادى كل ما عنصر (سؤال/مساعد/خلفية) يتحذف أو
 * صورته تتستبدل بواحدة تانية، عشان المساحة متمتلئش بصور مالهاش لازمة. */
export async function deleteStoredImage(value) {
  if (!value || typeof value !== "string" || !value.startsWith(REF_PREFIX)) return;
  const id = value.slice(REF_PREFIX.length);
  cache.delete(id);
  const blobUrl = urlCache.get(id);
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  urlCache.delete(id);
  const rects = readRects();
  if (rects[id]) {
    delete rects[id];
    writeRects(rects);
  }
  try {
    await idbDelete(id);
    if (cache.has(`${id}${ORIG_SUFFIX}`)) {
      cache.delete(`${id}${ORIG_SUFFIX}`);
      await idbDelete(`${id}${ORIG_SUFFIX}`);
    }
  } catch (err) {
    console.error("تعذّر حذف صورة مخزّنة:", err);
  }
}

/** بتمسح كل الصور المخزّنة نهائيًا — بتتنادى وقت "تصفير كل البيانات" من
 * الأدمن عشان الفولدرات ما تفضلش فيها صور يتيمة من غير أي عنصر مرتبط بيها. */
export async function clearAllImages() {
  for (const url of urlCache.values()) URL.revokeObjectURL(url);
  urlCache = new Map();
  cache = new Map();
  try {
    await idbClear();
  } catch (err) {
    console.error("تعذّر مسح الصور المخزّنة:", err);
  }
}

/** بترجع كل الصور المخزّنة كـ object عادي (مش Map) عشان تتحط جوه ملف
 * النسخة الاحتياطية JSON مباشرة وقت التصدير. */
export async function getAllImagesForExport() {
  const map = ready ? cache : await idbGetAll();
  return Object.fromEntries(map.entries());
}

/** بتسترجع صور من ملف نسخة احتياطية (id -> dataUrl) وتحطها في IndexedDB
 * والكاش، بتتنادى وقت استيراد نسخة احتياطية. */
export async function restoreImagesFromBackup(imagesObj) {
  if (!imagesObj) return;
  for (const [id, dataUrl] of Object.entries(imagesObj)) {
    await idbPut(id, dataUrl);
    cache.set(id, dataUrl);
    await cacheBlobUrl(id, dataUrl);
  }
}

function isRawDataUrl(value) {
  return typeof value === "string" && value.startsWith("data:");
}

/**
 * ترحيل لمرة واحدة: أي صورة قديمة كانت متخزّنة كـ base64 مضمّن مباشرة جوه
 * الحالة (من قبل نظام IndexedDB) بتتنقل هنا فعليًا لـIndexedDB، ومكانها
 * القديم يستبدل بمرجع خفيف — بالظبط زي أي صورة جديدة بترفع دلوقتي.
 * بترجع { state: الحالة الجديدة (أو نفسها لو مفيش حاجة اتغيّرت), migratedCount }.
 */
export async function migrateInlineImagesToStore(state) {
  let migratedCount = 0;

  async function migrate(value, category) {
    if (!isRawDataUrl(value)) return value;
    migratedCount += 1;
    return storeImage(category, value);
  }

  const regionsData = { ...state.regionsData };
  for (const regionId of Object.keys(regionsData)) {
    const region = { ...regionsData[regionId] };
    let regionChanged = false;

    if (isRawDataUrl(region.assets?.background)) {
      region.assets = { ...region.assets, background: await migrate(region.assets.background, "regions") };
      regionChanged = true;
    }

    const questionBank = [];
    for (const q of region.questionBank) {
      let qChanged = false;
      const newQ = { ...q };

      if (Array.isArray(q.images) && q.images.length > 0) {
        const newImages = [];
        for (const img of q.images) {
          if (!img) {
            newImages.push(img);
            continue;
          }
          const newImg = { ...img };
          if (isRawDataUrl(img.before)) {
            newImg.before = await migrate(img.before, "questions");
            qChanged = true;
          }
          if (isRawDataUrl(img.after)) {
            newImg.after = await migrate(img.after, "questions");
            qChanged = true;
          }
          newImages.push(newImg);
        }
        newQ.images = newImages;
      }

      if (q.bonus?.image && isRawDataUrl(q.bonus.image)) {
        newQ.bonus = { ...q.bonus, image: await migrate(q.bonus.image, "questions") };
        qChanged = true;
      }

      if (Array.isArray(q.choices) && q.choices.some((c) => isRawDataUrl(c?.image))) {
        const newChoices = [];
        for (const c of q.choices) {
          if (c?.image && isRawDataUrl(c.image)) {
            newChoices.push({ ...c, image: await migrate(c.image, "questions") });
            qChanged = true;
          } else {
            newChoices.push(c);
          }
        }
        newQ.choices = newChoices;
      }

      if (Array.isArray(q.items) && q.items.some((it) => isRawDataUrl(it?.image))) {
        const newItems = [];
        for (const it of q.items) {
          if (it?.image && isRawDataUrl(it.image)) {
            newItems.push({ ...it, image: await migrate(it.image, "questions") });
            qChanged = true;
          } else {
            newItems.push(it);
          }
        }
        newQ.items = newItems;
      }

      questionBank.push(qChanged ? newQ : q);
      if (qChanged) regionChanged = true;
    }

    if (regionChanged) {
      region.questionBank = questionBank;
      regionsData[regionId] = region;
    }
  }

  const helpers = [];
  for (const h of state.helpers) {
    let hChanged = false;
    const newH = { ...h };

    if (isRawDataUrl(h.image)) {
      newH.image = await migrate(h.image, "helpers");
      hChanged = true;
    }

    if (Array.isArray(h.choices) && h.choices.some((c) => isRawDataUrl(c?.image))) {
      const newChoices = [];
      for (const c of h.choices) {
        if (c?.image && isRawDataUrl(c.image)) {
          newChoices.push({ ...c, image: await migrate(c.image, "helpers") });
          hChanged = true;
        } else {
          newChoices.push(c);
        }
      }
      newH.choices = newChoices;
    }

    helpers.push(hChanged ? newH : h);
  }

  const globalAssets = { ...state.globalAssets };
  if (isRawDataUrl(globalAssets.mapBackground)) {
    globalAssets.mapBackground = await migrate(globalAssets.mapBackground, "map");
  }
  if (isRawDataUrl(globalAssets.mapBackgroundUnmarked)) {
    globalAssets.mapBackgroundUnmarked = await migrate(globalAssets.mapBackgroundUnmarked, "map");
  }

  if (migratedCount === 0) {
    return { state, migratedCount: 0 };
  }

  return {
    state: { ...state, regionsData, helpers, globalAssets },
    migratedCount,
  };
}

/* ---------------------------------------------------------------------------
 * صور مصغّرة (Thumbnails) للوحة التحكم: القوائم والمعاينات الصغيرة كانت بتحمّل
 * الصورة الأصلية (لحد 2000px) وتفكّها وترسمها في مربع 44px، وده بيقطّع السكرول.
 * هنا بنولّد نسخة صغيرة (webp) مرة واحدة ونكاشيها كـblob URL.
 * ------------------------------------------------------------------------- */
const thumbUrls = new Map(); // key -> blob URL
const thumbJobs = new Map(); // key -> Promise<string|null>
let thumbRunning = 0;
const thumbQueue = [];

function thumbKey(value, size) {
  return `${size}:${value.length > 200 ? `${value.length}:${value.slice(-60)}` : value}`;
}

function pumpThumbQueue() {
  while (thumbRunning < 2 && thumbQueue.length) {
    const job = thumbQueue.shift();
    thumbRunning += 1;
    job().finally(() => {
      thumbRunning -= 1;
      pumpThumbQueue();
    });
  }
}

async function buildThumb(src, size) {
  try {
    const blob = await (await fetch(src)).blob();
    const bmp = await createImageBitmap(blob);
    const scale = Math.min(1, size / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const out = await new Promise((res) => canvas.toBlob(res, "image/webp", 0.85));
    return out ? URL.createObjectURL(out) : null;
  } catch {
    return null;
  }
}

/** نسخة مصغّرة جاهزة من الكاش (أو null لو لسه متولّدتش). مسارات static بترجع زي ما هي. */
export function getThumbSrc(value, size = 160) {
  if (!value || typeof value !== "string") return null;
  if (!value.startsWith(REF_PREFIX) && !value.startsWith("data:")) return value;
  return thumbUrls.get(thumbKey(value, size)) || null;
}

/** بتولّد النسخة المصغّرة (لو مش موجودة) وبترجّع الـURL بتاعها. */
export function ensureThumb(value, size = 160) {
  const ready = getThumbSrc(value, size);
  if (ready || !value || typeof value !== "string") return Promise.resolve(ready);
  const key = thumbKey(value, size);
  if (thumbJobs.has(key)) return thumbJobs.get(key);
  const full = resolveImageSrc(value);
  if (!full) return Promise.resolve(null);
  const p = new Promise((resolve) => {
    thumbQueue.push(async () => {
      const url = (await buildThumb(full, size)) || full;
      thumbUrls.set(key, url);
      resolve(url);
    });
    pumpThumbQueue();
  });
  thumbJobs.set(key, p);
  return p;
}

/** مستطيلات القص المتحفوظة لمجموعة صور (ids) — بتتضاف لملف التصدير. */
export function getCropRectsFor(ids) {
  const all = readRects();
  return Object.fromEntries(ids.filter((id) => all[id]).map((id) => [id, all[id]]));
}

/** بترجّع مستطيلات القص من ملف مستورد (للصور اللي اتستوردت بس). */
export function restoreCropRects(rects, onlyIds = null) {
  if (!rects || typeof rects !== "object") return;
  const map = readRects();
  for (const [id, rect] of Object.entries(rects)) {
    if (onlyIds && !onlyIds.includes(id)) continue;
    if (rect && typeof rect.nw === "number") map[id] = rect;
  }
  writeRects(map);
}
