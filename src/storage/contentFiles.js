import { formatSeedJson } from "./seedFormat.js";
import { STORAGE_SCHEMA_VERSION } from "../data/defaultData.js";

/**
 * بيانات اللعبة المحفوظة في ملفات المشروع (public/content)، مقسّمة بدل ملف واحد طويل:
 *
 *   public/content/
 *     manifest.json              نسخة المحتوى + قايمة الملفات (اللي بيتحمّل الأول)
 *     shared/                    حاجات مش مرتبطة بلغة
 *       player-icons.json          أيقونات اللاعبين ومجموعاتها
 *       global-assets.json         أصول عامة
 *       crop-rects.json            مستطيلات قص الصور
 *     AR_EGY/                    حاجات النصوص (لكل لغة فولدر خاص بيها)
 *       regions.json               إعدادات المناطق (الإنترو، الـModes، المؤقت، الرهان...)
 *       helpers.json               مكتبة المساعدين
 *       intro-texts.json           نصوص إنترو رونتيرا وأرام
 *       questions/<المنطقة>.json   بنك أسئلة كل منطقة في ملف لوحده
 *
 * AR_EGY (العربية المصرية) هي اللغة الأصلية. أي لغة تانية هتتضاف بعدين كفولدر جنبها.
 */
export const CONTENT_LANGUAGE = "AR_EGY";
export const CONTENT_DIR = "content";
const SHARED = "shared";
const MANIFEST_FORMAT = 1;

function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** نسخة المحتوى: بتتحسب من المحتوى نفسه، فلو مفيش تغيير بتفضل زي ما هي. */
export function contentVersionOf(state, rects) {
  return fnv1a(
    JSON.stringify({
      r: state.regionsData,
      h: state.helpers,
      p: state.playerIcons,
      pg: state.playerIconGroups, // مجموعات الأيقونات (تغيير فيها لازم يغيّر النسخة عشان يتطبّق عند الباقي)
      g: state.globalAssets,
      i: state.introTexts,
      c: rects,
    })
  );
}

/**
 * بيقسّم الحالة لملفات: { "content/..." : نص JSON مرتّب }.
 * المسارات نسبة لفولدر public.
 */
export function buildContentFiles(state, rects = {}, language = CONTENT_LANGUAGE) {
  const regions = {};
  const questions = {};
  for (const [id, region] of Object.entries(state.regionsData || {})) {
    const { questionBank, ...settings } = region;
    regions[id] = settings;
    questions[id] = questionBank || [];
  }

  const rel = {}; // مسار نسبة لـ content/ -> نص
  rel[`${SHARED}/player-icons.json`] = formatSeedJson({
    groups: state.playerIconGroups || [],
    icons: state.playerIcons || [],
  });
  rel[`${SHARED}/global-assets.json`] = formatSeedJson(state.globalAssets || {});
  rel[`${SHARED}/crop-rects.json`] = formatSeedJson(rects || {});
  rel[`${language}/regions.json`] = formatSeedJson(regions);
  rel[`${language}/helpers.json`] = formatSeedJson(state.helpers || []);
  rel[`${language}/intro-texts.json`] = formatSeedJson(state.introTexts || {});
  for (const [id, list] of Object.entries(questions)) {
    rel[`${language}/questions/${id}.json`] = formatSeedJson(list);
  }

  const version = contentVersionOf(state, rects);
  const manifest = {
    format: MANIFEST_FORMAT,
    contentVersion: version,
    defaultLanguage: language,
    languages: [language],
    files: {
      [SHARED]: Object.keys(rel).filter((p) => p.startsWith(`${SHARED}/`)),
      [language]: Object.keys(rel).filter((p) => p.startsWith(`${language}/`)),
    },
  };

  const files = { [`${CONTENT_DIR}/manifest.json`]: formatSeedJson(manifest) };
  for (const [p, text] of Object.entries(rel)) files[`${CONTENT_DIR}/${p}`] = text;
  return { files, version, chars: Object.values(files).reduce((n, t) => n + t.length, 0) };
}

/** manifest.json لو موجود وصالح، وإلا null (يعني المشروع لسه بالصيغة القديمة: ملف واحد). */
export async function fetchManifest(baseUrl) {
  try {
    const res = await fetch(`${baseUrl}${CONTENT_DIR}/manifest.json`, { cache: "no-cache" });
    if (!res.ok) return null;
    const manifest = JSON.parse(await res.text());
    if (!manifest || manifest.format !== MANIFEST_FORMAT || !manifest.contentVersion) return null;
    return manifest;
  } catch {
    return null; // مفيش ملف، أو السيرفر رجّع صفحة تانية
  }
}

/** بيحمّل كل ملفات المحتوى (بالتوازي) ويجمّعها في حالة جاهزة. بيرمي خطأ لو أي ملف ناقص. */
export async function fetchContentState(baseUrl, manifest) {
  const language = manifest.defaultLanguage || CONTENT_LANGUAGE;
  const list = [...(manifest.files?.[SHARED] || []), ...(manifest.files?.[language] || [])];
  const entries = await Promise.all(
    list.map(async (rel) => {
      const res = await fetch(`${baseUrl}${CONTENT_DIR}/${rel}`, { cache: "no-cache" });
      if (!res.ok) throw new Error(`ملف ناقص: ${rel}`);
      return [rel, JSON.parse(await res.text())];
    })
  );
  const part = Object.fromEntries(entries);

  const regionsData = {};
  for (const [id, settings] of Object.entries(part[`${language}/regions.json`] || {})) {
    regionsData[id] = { ...settings, questionBank: part[`${language}/questions/${id}.json`] || [] };
  }
  const icons = part[`${SHARED}/player-icons.json`] || {};
  return {
    state: {
      version: STORAGE_SCHEMA_VERSION,
      regionsData,
      helpers: part[`${language}/helpers.json`] || [],
      playerIcons: icons.icons || [],
      playerIconGroups: icons.groups || [],
      globalAssets: part[`${SHARED}/global-assets.json`] || {},
      introTexts: part[`${language}/intro-texts.json`] || {},
      session: null,
      imagesMigrated: true,
    },
    cropRects: part[`${SHARED}/crop-rects.json`] || {},
  };
}
