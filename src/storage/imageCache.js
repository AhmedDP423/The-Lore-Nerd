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
// صور المستخدم المحفوظة كملفات حقيقية جوه المشروع (public/user-images) — بتتحط تلقائيًا
// وقت التشغيل المحلي (start.bat)، وبتتحمّل لكل الزوار لأنها جزء من ملفات التطبيق.
const FILE_PREFIX = "/user-images/";
const isFileRef = (v) => typeof v === "string" && v.startsWith(FILE_PREFIX);
const rectKey = (ref) => (ref.startsWith(REF_PREFIX) ? ref.slice(REF_PREFIX.length) : ref);
const origPathOf = (path) => path.replace(/(\.[a-z0-9]+)$/i, "__orig$1");
const IS_DEV = Boolean(import.meta.env?.DEV);

async function fileApi(endpoint, body) {
  try {
    const res = await fetch(endpoint, { method: "POST", body: JSON.stringify(body) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/** أي صورة → webp (مع تصغير لو أكبر من maxDim). لو فشل بنرجّع الأصل زي ما هو. */
// الصور الجديدة بتتحفظ بدقة وجودة كافية للعرض (أخف بكتير في التحميل من 2400px/92%)
const MAX_IMAGE_DIM = 1600;
const WEBP_QUALITY = 0.8;

async function toWebpDataUrl(dataUrl, maxDim = 2000) {
  try {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) return dataUrl;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = canvas.toDataURL("image/webp", WEBP_QUALITY);
    return out.startsWith("data:image/webp") ? out : dataUrl;
  } catch {
    return dataUrl;
  }
}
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
/* ---------------------------------------------------------------------------
 * القص كبيانات: قيمة الصورة بتحمل مكان القص في آخرها:  <مسار الأصل>#c=nx,ny,nw,nh
 * (نِسَب من حجم الصورة الأصلية). الملف الوحيد المحفوظ هو الأصل، والقص بيتطبّق وقت
 * العرض (مرة واحدة وبيتكاش في الذاكرة).
 * ------------------------------------------------------------------------- */
const CROP_RE = /#c=([0-9.]+),([0-9.]+),([0-9.]+),([0-9.]+)$/;

export function splitCrop(value) {
  if (typeof value !== "string") return { base: value, rect: null };
  const m = CROP_RE.exec(value);
  if (!m) return { base: value, rect: null };
  return { base: value.slice(0, m.index), rect: { nx: +m[1], ny: +m[2], nw: +m[3], nh: +m[4] } };
}
export function withCrop(base, rect) {
  if (!rect) return base;
  return `${base}#c=${[rect.nx, rect.ny, rect.nw, rect.nh].map((n) => +Number(n).toFixed(4)).join(",")}`;
}

const cropCache = new Map(); // قيمة (مع القص) -> blob URL للصورة المقصوصة
const cropJobs = new Map();
const cropFailed = new Set(); // قيم القص اللي فشل تجهيزها (بنعرض الأصل بدالها)

function resolveBase(base) {
  if (!base) return base;
  if (typeof base === "string" && isFileRef(base)) return encodeURI(base);
  if (typeof base !== "string" || !base.startsWith(REF_PREFIX)) return base;
  const id = base.slice(REF_PREFIX.length);
  return urlCache.get(id) || cache.get(id) || null;
}

/**
 * pendingAsNull: لو الصورة مقصوصة ولسه القص مخلصش، بنرجّع null بدل الأصل غير المقصوص
 * (عشان ما يظهرش وميض لصورة غلط وبعدين تتبدّل) — الصورة بتظهر أول ما تجهز.
 * من غير الخيار ده بنعرض الأصل لحد ما القص يخلص (للمصغّرات وصفحات الأدمن).
 */
export function resolveImageSrc(value, { pendingAsNull = false } = {}) {
  if (!value) return value;
  const { base, rect } = splitCrop(value);
  if (rect) {
    const done = cropCache.get(value);
    if (done) return done;
    if (!cropFailed.has(value)) {
      ensureCropped(value); // لسه متجهزتش: بنجهّزها وبعدها بنبلّغ الواجهة
      if (pendingAsNull) return null;
    }
  }
  return resolveBase(base);
}

/** بتجهّز الصورة المقصوصة (في الذاكرة) لقيمة فيها قص. */
export function ensureCropped(value) {
  const { base, rect } = splitCrop(value);
  if (!rect) return Promise.resolve(null);
  if (cropCache.has(value)) return Promise.resolve(cropCache.get(value));
  if (cropJobs.has(value)) return cropJobs.get(value);
  const job = (async () => {
    let url = null;
    try {
      const src = resolveBase(base);
      if (!src) return null;
      const img = new Image();
      img.src = src;
      await img.decode();
      const sw = rect.nw * img.naturalWidth;
      const sh = rect.nh * img.naturalHeight;
      if (!(sw > 0 && sh > 0)) return null;
      const outW = Math.max(1, Math.min(1600, Math.round(sw)));
      const outH = Math.max(1, Math.round((outW * sh) / sw));
      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      canvas.getContext("2d").drawImage(img, rect.nx * img.naturalWidth, rect.ny * img.naturalHeight, sw, sh, 0, 0, outW, outH);
      const blob = await new Promise((res) => canvas.toBlob(res, "image/webp", 0.92));
      if (!blob) return null;
      url = URL.createObjectURL(blob);
      cropCache.set(value, url);
      return url;
    } catch {
      return null;
    } finally {
      cropJobs.delete(value);
      // لو القص فشل (الصورة ماتحمّلتش مثلًا) بنعرض الأصل بدل ما الصورة تفضل مخفية
      if (!url) cropFailed.add(value);
      if (typeof window !== "undefined") window.dispatchEvent(new Event("lol-images-updated"));
    }
  })();
  cropJobs.set(value, job);
  return job;
}

/** بتجهّز كل الصور المقصوصة اللي في بيانات (كائن أو نص JSON) — وقت بدء التطبيق. */
export async function prepareCrops(data) {
  const json = typeof data === "string" ? data : JSON.stringify(data || {});
  const values = [
    ...new Set(
      json.match(/(?:idb:\/\/[A-Za-z0-9_\-/]+|\/user-images\/[^"\\#]+)#c=[0-9.,]+/g) || []
    ),
  ];
  let next = 0;
  const worker = async () => {
    while (next < values.length) await ensureCropped(values[next++]);
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}

/** بتتخزن صورة جديدة (category = "questions" | "helpers" | "regions" | "map")
 * وبترجع المرجع الخفيف اللي يتخزن هو بس جوه الـstate. */
export async function storeImage(category, dataUrl, { original = null, name = null } = {}) {
  // وقت التشغيل المحلي: الصورة بتتحفظ كملف حقيقي في public/user-images
  if (IS_DEV) {
    const main = category === "icons" ? dataUrl : await toWebpDataUrl(dataUrl, MAX_IMAGE_DIM);
    const saved = await fileApi("/__save-image", { category, name, dataUrl: main });
    if (saved?.path) {
      if (session) session.created.add(saved.path);
      return saved.path;
    }
    // السيرفر مش متاح: نكمل بالتخزين في المتصفح (IndexedDB)
  }
  const id = `${category}/${uid()}`;
  if (category !== "icons") dataUrl = await downscaleDataUrl(dataUrl);
  await idbPut(id, dataUrl);
  cache.set(id, dataUrl);
  await cacheBlobUrl(id, dataUrl);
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

/** مكان القص المتحفوظ في قيمة الصورة (أو null). */
export function getCropRect(value) {
  return splitCrop(value).rect;
}
/** (قديم) القص بقى جزء من قيمة الصورة نفسها — بيتسيب كده للتوافق. */
export function setCropRect() {}
/** مستطيلات القص القديمة (من النظام اللي كان بيحفظ ملف مقصوص) — بتُستخدم للتحويل بس. */
export function getAllCropRects() {
  return readRects();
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
export async function duplicateStoredImage(rawRef) {
  const { base: ref, rect } = splitCrop(rawRef);
  const dup = await duplicateBase(ref);
  return withCrop(dup, rect);
}

async function duplicateBase(ref) {
  // ملفات المشروع بتتشارك بين النسخ (الملف نفسه بيتحفظ مرة واحدة، والعناصر مستقلة عن بعض)
  if (isFileRef(ref)) return ref;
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
  session = { created: new Set(), pending: new Set(), keep: new Set() };
}
/** حذف مؤجّل: الصورة القديمة بتتشال فعليًا بعد الحفظ بس. */
/** الأصل ده لسه مستخدم (مثلًا اتعدّل القص بس): ميتمسحش بعد الحفظ. */
export function keepImage(value) {
  if (session) session.keep.add(splitCrop(value).base);
}
export function deferDeleteImage(ref) {
  if (!ref || typeof ref !== "string" || !(ref.startsWith(REF_PREFIX) || isFileRef(ref))) return;
  if (session) session.pending.add(ref);
  else deleteStoredImage(ref);
}
/** تم الحفظ: نشيل الصور اللي اتستبدلت. */
export async function commitImageSession() {
  const s = session;
  session = null;
  if (!s) return;
  for (const ref of s.pending) {
    if (!s.keep.has(splitCrop(ref).base)) await deleteStoredImage(ref);
  }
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
export async function deleteStoredImage(rawValue) {
  const value = splitCrop(rawValue).base;
  // ملفات المشروع (user-images) ممكن تكون مستخدمة في أكتر من مكان، فمبنمسحهاش من هنا؛
  // الملفات اللي مفيش حاجة بتستخدمها بتتمسح عند «تصدير إلى ملفات التطبيق».
  if (isFileRef(value)) return;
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

/**
 * بتمسح من المتصفح كل الصور المخزّنة اللي مفيش أي حاجة في الحالة دي بتستخدمها
 * (بتتنادى بعد «حذف كل البيانات»: صور الأسئلة والمساعدين بتتمسح، وصور الأيقونات والخلفيات بتفضل).
 */
export async function pruneStoredImages(keepState) {
  const keep = new Set(
    (JSON.stringify(keepState).match(/idb:\/\/[^"\\#]+/g) || []).map((r) => r.slice(REF_PREFIX.length))
  );
  const ids = [...cache.keys()].filter((k) => !k.endsWith(ORIG_SUFFIX) && !keep.has(k));
  for (const id of ids) await deleteStoredImage(`${REF_PREFIX}${id}`);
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
  if (!value.startsWith(REF_PREFIX) && !value.startsWith("data:") && !isFileRef(value)) return value;
  return thumbUrls.get(thumbKey(value, size)) || null;
}

/** بتولّد النسخة المصغّرة (لو مش موجودة) وبترجّع الـURL بتاعها. */
export function ensureThumb(value, size = 160) {
  const ready = getThumbSrc(value, size);
  if (ready || !value || typeof value !== "string") return Promise.resolve(ready);
  const key = thumbKey(value, size);
  if (thumbJobs.has(key)) return thumbJobs.get(key);
  const p = new Promise((resolve) => {
    thumbQueue.push(async () => {
      await ensureCropped(value); // لو فيها قص نجهّز المقصوصة الأول
      const full = resolveImageSrc(value);
      if (!full) {
        resolve(null);
        return;
      }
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


/**
 * ترحيل (وقت التشغيل المحلي): أي صورة لسه متخزّنة في متصفحك (IndexedDB) بتتنقل لملف
 * حقيقي في public/user-images. الصور اللي كان ليها قص قديم (نسخة مقصوصة + أصل) بتتحول:
 * الأصل بس هو اللي بيتحفظ، والقص بيتحط كبيانات في القيمة. بترجع { state, count }.
 */
export async function migrateIdbImagesToFiles(state) {
  if (!IS_DEV) return { state, count: 0 };
  const json = JSON.stringify(state);
  const baseRefs = [...new Set(json.match(/idb:\/\/[A-Za-z0-9_\-/]+/g) || [])];
  if (baseRefs.length === 0) return { state, count: 0 };

  const rects = readRects();
  const plan = new Map(); // idb ref -> { path, legacyFragment }
  let count = 0;
  for (const ref of baseRefs) {
    const id = ref.slice(REF_PREFIX.length);
    const mainData = cache.get(id);
    if (!mainData) continue; // الصورة مش موجودة في المتصفح ده
    const category = id.split("/")[0];
    const origData = cache.get(`${id}${ORIG_SUFFIX}`);
    const rect = rects[id];
    // قص قديم (مقصوصة + أصل): نحفظ الأصل ونحوّل القص لبيانات
    const useOrig = Boolean(origData && rect && category !== "icons");
    const raw = useOrig ? origData : mainData;
    const data = category === "icons" ? raw : await toWebpDataUrl(raw, MAX_IMAGE_DIM);
    const saved = await fileApi("/__save-image", { category, dataUrl: data });
    if (!saved?.path) continue;
    plan.set(ref, { path: saved.path, fragment: useOrig ? withCrop("", rect) : "" });
    count += 1;
  }
  if (count === 0) return { state, count: 0 };
  const next = json.replace(/idb:\/\/[A-Za-z0-9_\-/]+(#c=[0-9.,]+)?/g, (m) => {
    const baseRef = m.split("#")[0];
    const p = plan.get(baseRef);
    if (!p) return m;
    return m.includes("#c=") ? p.path + m.slice(m.indexOf("#")) : p.path + p.fragment;
  });
  return { state: JSON.parse(next), count };
}

/**
 * تحويل صور قديمة كانت ملف مقصوص + ملف أصل (…__orig): بنخلّي القيمة تشاور على الأصل
 * مع القص كبيانات، والملف المقصوص بيبقى غير مستخدم (بيتمسح عند التصدير).
 */
export async function migrateLegacyCroppedFiles(state) {
  if (!IS_DEV) return { state, count: 0 };
  const rects = readRects();
  let json = JSON.stringify(state);
  let count = 0;
  for (const [key, rect] of Object.entries(rects)) {
    if (!key.startsWith(FILE_PREFIX) || !rect || typeof rect.nw !== "number") continue;
    const needle = `"${key}"`;
    if (!json.includes(needle)) continue;
    const origPath = origPathOf(key);
    let ok = false;
    try {
      const res = await fetch(encodeURI(origPath), { method: "HEAD" });
      ok = res.ok && (res.headers.get("content-type") || "").startsWith("image/");
    } catch {
      ok = false;
    }
    if (!ok) continue;
    json = json.split(needle).join(`"${withCrop(origPath, rect)}"`);
    delete rects[key];
    count += 1;
  }
  if (count > 0) writeRects(rects);
  return { state: count > 0 ? JSON.parse(json) : state, count };
}

/** dataUrl الصورة المخزّنة في المتصفح (idb://) أو null. */
export function getStoredDataUrl(ref) {
  if (typeof ref !== "string" || !ref.startsWith(REF_PREFIX)) return null;
  return cache.get(ref.slice(REF_PREFIX.length)) || null;
}
/** dataUrl الأصل (قبل القص) لصورة مخزّنة في المتصفح، أو null. */
export function getStoredOriginalDataUrl(ref) {
  if (typeof ref !== "string" || !ref.startsWith(REF_PREFIX)) return null;
  return cache.get(`${ref.slice(REF_PREFIX.length)}${ORIG_SUFFIX}`) || null;
}
/** استبدال كل مستطيلات القص (بعد نقل الصور لملفات بمسارات جديدة). */
export function replaceCropRects(map) {
  writeRects(map || {});
}
