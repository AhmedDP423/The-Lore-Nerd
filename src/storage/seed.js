import { parseBackupJson } from "./storage.js";
import { formatSeedJson } from "./seedFormat.js";
import {
  restoreImagesFromBackup,
  restoreCropRects,
  getAllCropRects,
} from "./imageCache.js";

const SEED_KEY = "lol-quiz-seed-version";

/**
 * ملف البداية المدمج مع التطبيق: public/seed-data.json (بيتصدّر من لوحة التحكم
 * بزر «ملف البداية»). لو موجود ولسه مطبّقش نسخته الحالية على الجهاز ده، بيتحمّل
 * ويتدمج مع بيانات المستخدم (من غير ما يمسح اللي صنعه بنفسه).
 * بترجّع { state, version } أو null لو مفيش حاجة جديدة تتطبّق.
 */
export async function prepareBundledSeed() {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}seed-data.json`, { cache: "no-cache" });
    if (!res.ok) return null;
    const text = await res.text();
    let raw;
    try {
      raw = JSON.parse(text);
    } catch {
      return null; // السيرفر رجّع صفحة تانية (مفيش ملف بداية)
    }
    // ملفات البداية القديمة (كانت بتحط الصور base64 جواها) بنتجاهلها — الصور بقت ملفات حقيقية
    if (raw?.images && Object.keys(raw.images).length > 0) return null;
    const version = String(raw?.seedVersion || text.length);
    if (localStorage.getItem(SEED_KEY) === version) return null;
    const parsed = parseBackupJson(text);
    if (!parsed?.state) return null;
    await restoreImagesFromBackup(parsed.images);
    restoreCropRects(parsed.cropRects);
    return { state: parsed.state, version };
  } catch {
    return null;
  }
}

export function markSeedApplied(version) {
  try {
    localStorage.setItem(SEED_KEY, version);
  } catch {
    /* تجاهل */
  }
}

function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** ملف البداية الكامل من الحالة الحالية. النسخة (seedVersion) بتتحسب من المحتوى، فلو مفيش تغيير الملف بيطلع زي ما هو. */
export async function buildSeedBackup(state, rects = null) {
  // الصور نفسها ملفات حقيقية في public/user-images، فمش بتتحط هنا (ملف البداية بيحتوي البيانات بس)
  const cropRects = rects || getAllCropRects();
  const content = JSON.stringify({
    r: state.regionsData,
    h: state.helpers,
    p: state.playerIcons,
    pg: state.playerIconGroups, // مجموعات الأيقونات (تغيير فيها لازم يغيّر نسخة الملف عشان يتطبّق عند الباقي)
    g: state.globalAssets,
    i: state.introTexts,
    c: cropRects,
  });
  return {
    __kind: "lol-quiz-backup",
    __scope: "seed",
    version: 1,
    seedVersion: fnv1a(content),
    state: { ...state, session: null },
    images: {},
    cropRects,
  };
}

/** بيتشغّل في وضع التطوير بس (start.bat): بيكتب public/seed-data.json أوتوماتيك عند أي تغيير. */
export async function writeSeedToProject(state) {
  const hasContent =
    (state.helpers || []).length > 0 ||
    Object.values(state.regionsData || {}).some((r) => (r.questionBank || []).length > 0);
  if (!hasContent) return false; // حماية: متكتبش ملف فاضي فوق ملف البداية الموجود
  const backup = await buildSeedBackup(state);
  const res = await fetch("/__save-seed", { method: "POST", body: formatSeedJson(backup) });
  return res.ok;
}
