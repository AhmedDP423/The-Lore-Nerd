import { parseBackupJson } from "./storage.js";
import {
  restoreImagesFromBackup,
  restoreCropRects,
  getAllCropRects,
} from "./imageCache.js";
import { buildContentFiles, contentVersionOf, fetchManifest, fetchContentState } from "./contentFiles.js";

const SEED_KEY = "lol-quiz-seed-version";
// بعد «حذف كل البيانات»: ملف اللعبة ما يتطبّقش تاني لوحده (الزائر اختار يبدأ من الصفر).
// بيرجع يتطبّق بس لما يدوس «استعادة عناصر اللعبة».
const OPT_OUT_KEY = "lol-quiz-seed-opt-out";

export function isSeedOptedOut() {
  try {
    return localStorage.getItem(OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSeedOptOut(value) {
  try {
    if (value) localStorage.setItem(OPT_OUT_KEY, "1");
    else localStorage.removeItem(OPT_OUT_KEY);
  } catch {
    /* تجاهل */
  }
}

/**
 * محتوى اللعبة المدمج مع التطبيق (public/content: manifest + ملفات مقسّمة، انظر contentFiles.js).
 * لو المشروع لسه بالصيغة القديمة (ملف واحد public/seed-data.json) بنقراه زي ما هو.
 * بيتطبّق على الجهاز مرة لكل نسخة جديدة، ويتدمج مع بيانات المستخدم (من غير ما يمسح اللي صنعه بنفسه).
 *
 * force: تطبيق إجباري (زر «استعادة عناصر اللعبة»): من غير ما يهم النسخة اتطبّقت قبل كده ولا لأ.
 * بترجّع { seed: { state, version } | null, error?: نص }. seed = null من غير error يعني مفيش جديد يتطبّق.
 */
export async function loadBundledSeed({ force = false } = {}) {
  if (!force && isSeedOptedOut()) return { seed: null };
  const base = import.meta.env.BASE_URL;

  // 1) الصيغة الجديدة: ملفات مقسّمة
  const manifest = await fetchManifest(base);
  if (manifest) {
    const version = String(manifest.contentVersion);
    if (!force && localStorage.getItem(SEED_KEY) === version) return { seed: null };
    try {
      const { state, cropRects } = await fetchContentState(base, manifest);
      const parsed = parseBackupJson(
        JSON.stringify({ __kind: "lol-quiz-backup", __scope: "seed", version: 1, seedVersion: version, state, images: {}, cropRects })
      );
      if (!parsed?.state) return { seed: null, error: "ملفات اللعبة غير صالحة" };
      restoreCropRects(parsed.cropRects);
      return { seed: { state: parsed.state, version } };
    } catch (err) {
      console.warn("تعذّر تحميل ملفات اللعبة:", err);
      return { seed: null, error: "تعذّر تحميل ملفات اللعبة. اتأكد من الاتصال بالإنترنت وجرّب تاني." };
    }
  }

  // 2) الصيغة القديمة: ملف واحد
  try {
    const res = await fetch(`${base}seed-data.json`, { cache: "no-cache" });
    if (!res.ok) return { seed: null, error: force ? "مفيش ملفات لعبة متاحة." : undefined };
    const text = await res.text();
    let raw;
    try {
      raw = JSON.parse(text);
    } catch {
      return { seed: null, error: force ? "مفيش ملفات لعبة متاحة." : undefined }; // السيرفر رجّع صفحة تانية
    }
    // ملفات البداية القديمة (كانت بتحط الصور base64 جواها) بنتجاهلها — الصور بقت ملفات حقيقية
    if (raw?.images && Object.keys(raw.images).length > 0) return { seed: null };
    const version = String(raw?.seedVersion || text.length);
    if (!force && localStorage.getItem(SEED_KEY) === version) return { seed: null };
    const parsed = parseBackupJson(text);
    if (!parsed?.state) return { seed: null, error: force ? "ملفات اللعبة غير صالحة" : undefined };
    await restoreImagesFromBackup(parsed.images);
    restoreCropRects(parsed.cropRects);
    return { seed: { state: parsed.state, version } };
  } catch {
    return { seed: null, error: force ? "تعذّر تحميل ملفات اللعبة." : undefined };
  }
}

/** بترجّع { state, version } أو null لو مفيش حاجة جديدة تتطبّق. */
export async function prepareBundledSeed() {
  return (await loadBundledSeed()).seed;
}

export function markSeedApplied(version) {
  try {
    localStorage.setItem(SEED_KEY, version);
  } catch {
    /* تجاهل */
  }
}

/** ملف نسخة احتياطية واحد (الصيغة القديمة) من الحالة الحالية — مش بيتستخدم في حفظ المشروع. */
export async function buildSeedBackup(state, rects = null) {
  const cropRects = rects || getAllCropRects();
  return {
    __kind: "lol-quiz-backup",
    __scope: "seed",
    version: 1,
    seedVersion: contentVersionOf(state, cropRects),
    state: { ...state, session: null },
    images: {},
    cropRects,
  };
}

/** بيتشغّل في وضع التطوير بس (start.bat): بيكتب ملفات public/content أوتوماتيك عند أي تغيير. */
export async function writeSeedToProject(state) {
  const hasContent =
    (state.helpers || []).length > 0 ||
    Object.values(state.regionsData || {}).some((r) => (r.questionBank || []).length > 0);
  if (!hasContent) return false; // حماية: متكتبش بيانات فاضية فوق ملفات المشروع الموجودة
  const { files } = buildContentFiles(state, getAllCropRects());
  const res = await fetch("/__save-content", { method: "POST", body: JSON.stringify({ files }) });
  return res.ok;
}
