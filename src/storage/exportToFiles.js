import {
  getStoredDataUrl,
  getStoredOriginalDataUrl,
  getAllCropRects,
  withCrop,
  migrateLegacyCroppedFiles,
} from "./imageCache.js";
import { buildContentFiles } from "./contentFiles.js";

// أي إشارة لصورة جوه البيانات: مخزّنة في المتصفح، base64 مضمّن، أو ملف في المشروع
const WHOLE_REF_RE =
  /^(?:idb:\/\/[A-Za-z0-9_\-/]+|data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+|\/user-images\/[^"\\#]+)(?:#c=[0-9.,]+)?$/;
const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg" };
const IMG_FILE_RE = /\.(png|jpe?g|webp|gif|svg)$/i;
const origPathOf = (p) => p.replace(/(\.[a-z0-9]+)$/i, "__orig$1");

// أي إشارة لصورة: (مخزّنة في المتصفح | base64 | ملف) + قص اختياري (#c=...)
const TOKEN_RE =
  /(?:idb:\/\/[A-Za-z0-9_\-/]+|data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+|\/user-images\/[^"\\#]+)(?:#c=[0-9.,]+)?/g;
const splitToken = (t) => {
  const i = t.indexOf("#c=");
  return i === -1 ? [t] : [t.slice(0, i), t.slice(i)];
};
const fragmentOf = (r) => withCrop("", r);

const dataUrlToBlob = async (u) => (await fetch(u)).blob();

async function hashBlob(blob) {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return [...new Uint8Array(digest)]
    .slice(0, 10)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function fetchImage(url) {
  try {
    const res = await fetch(encodeURI(url), { cache: "no-store" });
    const type = res.headers.get("content-type") || "";
    return res.ok && type.startsWith("image/") ? await res.blob() : null;
  } catch {
    return null;
  }
}

async function loadBaseBlob(base) {
  if (base.startsWith("idb://")) {
    const d = getStoredDataUrl(base);
    return d ? dataUrlToBlob(d) : null;
  }
  if (base.startsWith("data:")) return dataUrlToBlob(base);
  return fetchImage(base);
}

/** مكان الصورة الناقصة بالعربي (عشان تعرف تعيد رفعها). */
function walkRefs(node, path, found) {
  if (typeof node === "string") {
    if (WHOLE_REF_RE.test(node)) {
      if (!found.has(node)) found.set(node, path);
    }
  } else if (Array.isArray(node)) {
    node.forEach((v, i) => walkRefs(v, [...path, i], found));
  } else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) walkRefs(v, [...path, k], found);
  }
}
function labelFor(state, path) {
  const [root, a, b, c] = path;
  if (root === "regionsData") {
    const region = state.regionsData?.[a];
    if (b === "questionBank") {
      const q = region?.questionBank?.[c];
      return `${region?.name || a} — سؤال: ${(q?.questionText || "").slice(0, 40)}`;
    }
    return `${region?.name || a} — صورة المنطقة`;
  }
  if (root === "helpers") return `مساعد: ${state.helpers?.[a]?.name || a}`;
  if (root === "playerIcons") {
    const ic = state.playerIcons?.[a];
    return `أيقونة لاعب: ${ic?.name || ic?.id || a}`;
  }
  if (root === "globalAssets") return `الخريطة: ${a}`;
  return path.join(".");
}

/**
 * بيجمع كل الصور المستخدمة في البيانات (من المتصفح أو ملفات المشروع) ويكتبها في
 * public/user-images. الصور المتطابقة (نفس المحتوى) بتتدمج في ملف واحد، والصور اللي كان
 * ليها قص قديم (ملف مقصوص + أصل) بتتحول: الأصل بس هو اللي بيتحفظ والقص بيبقى بيانات
 * (#c=…) في القيمة. وبعدين بيكتب ملفات المحتوى (public/content) ويمسح أي ملفات صور مش مستخدمة.
 * writer = { list(), write(path, blob), remove(path), writeSeed(text) }
 */
export async function exportToAppFiles(inputState, writer, onProgress) {
  // قص قديم على ملفات المشروع → أصل + بيانات
  const legacy = await migrateLegacyCroppedFiles(inputState);
  const state = legacy.state;

  const json = JSON.stringify(state);
  const tokens = [...new Set(json.match(TOKEN_RE) || [])];
  const labels = new Map();
  walkRefs(state, [], labels);

  const rectsIn = getAllCropRects();
  const existing = new Set(await writer.list());
  const keep = new Set();
  const missing = [];
  let written = 0;

  // 1) نقرأ الصورة الفعلية لكل قيمة ونحسب بصمة محتواها
  const infos = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    onProgress?.(`فحص الصور… ${i + 1}/${tokens.length}`);
    const [base, frag = ""] = splitToken(token);
    let blob = null;
    let fragment = frag;
    if (base.startsWith("idb://")) {
      const id = base.slice(6);
      const orig = getStoredOriginalDataUrl(base);
      if (!frag && orig && rectsIn[id]) {
        // قص قديم محفوظ كنسخة مقصوصة + أصل: نحتفظ بالأصل والقص بيانات
        blob = await dataUrlToBlob(orig);
        fragment = fragmentOf(rectsIn[id]);
      } else {
        blob = await loadBaseBlob(base);
      }
    } else {
      blob = await loadBaseBlob(base);
    }
    if (!blob) {
      missing.push({ ref: token, where: labelFor(state, labels.get(token) || labels.get(base) || []) });
      if (base.startsWith("/user-images/")) keep.add(base); // متمسحوش لو بس فشل تحميلها
      continue;
    }
    const category = base.startsWith("idb://")
      ? base.slice(6).split("/")[0]
      : base.startsWith("/user-images/")
      ? base.split("/")[2] || "misc"
      : "misc";
    infos.push({ token, base, fragment, blob, hash: await hashBlob(blob), ext: EXT[blob.type] || "png", category });
  }

  // 2) الصور المتطابقة بتتدمج في ملف واحد: بنفضّل ملف موجود بالفعل باسمه الأصلي، وإلا بنكتب ملف جديد
  const groups = new Map();
  for (const info of infos) {
    if (!groups.has(info.hash)) groups.set(info.hash, []);
    groups.get(info.hash).push(info);
  }
  const mapping = new Map();
  for (const members of groups.values()) {
    const files = members
      .filter((m) => m.base.startsWith("/user-images/"))
      .sort((a, b) => a.base.length - b.base.length || a.base.localeCompare(b.base));
    const first = members[0];
    const target = files[0]
      ? files[0].base
      : `/user-images/${first.category}/${first.category}-${first.hash.slice(0, 8)}.${first.ext}`;
    keep.add(target);
    if (!files[0] && !existing.has(target)) {
      await writer.write(target, first.blob);
      written += 1;
    }
    for (const m of members) mapping.set(m.token, target + m.fragment);
  }

  const newState = JSON.parse(json.replace(TOKEN_RE, (m) => mapping.get(m) ?? m));

  // القص القديم اتحوّل لبيانات جوه القيم، فمش محتاجينه تاني
  const rectsOut = {};
  for (const [k, v] of Object.entries(rectsIn)) {
    if (!mapping.has(k) && !mapping.has(`idb://${k}`)) rectsOut[k] = v;
  }

  onProgress?.("كتابة ملف البيانات…");
  // ملفات مقسّمة ومرتبة (أسئلة كل منطقة، مساعدين، إعدادات، أيقونات...)، والقراءة بتدعم الملف القديم كمان
  const { files: contentFiles, chars: contentChars } = buildContentFiles(newState, rectsOut);
  await writer.writeContent(contentFiles);

  // مسح ملفات الصور اللي مفيش أي عنصر مستخدمها (النسخ المقصوصة القديمة، المتكررة، اليتيمة)
  let removed = 0;
  for (const p of existing) {
    if (IMG_FILE_RE.test(p) && !keep.has(p)) {
      await writer.remove(p);
      removed += 1;
    }
  }

  const uniqueFiles = new Set([...mapping.values()].map((v) => v.split("#")[0])).size;
  return {
    newState,
    rectsOut,
    movedIdbRefs: [...new Set(infos.filter((i) => i.base.startsWith("idb://")).map((i) => i.base))],
    report: {
      found: tokens.length,
      files: uniqueFiles,
      duplicatesMerged: Math.max(0, new Set(infos.map((i) => i.base)).size - uniqueFiles),
      written,
      removedOrphans: removed,
      missing,
      legacyConverted: legacy.count,
      seedKB: Math.round(contentChars / 1024),
    },
  };
}

/* ------------------------------- الكتّاب (writers) ------------------------------- */

const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });

/** كاتب عن طريق سيرفر التطوير (start.bat): من غير أي نوافذ. بيرجّع null لو السيرفر مش موجود. */
export async function createDevWriter() {
  let files;
  try {
    const res = await fetch("/__list-images");
    if (!res.ok) return null;
    files = (await res.json()).files;
    if (!Array.isArray(files)) return null;
  } catch {
    return null;
  }
  const post = async (url, body) => {
    const res = await fetch(url, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });
    if (!res.ok) throw new Error(`فشل الطلب ${url}`);
  };
  return {
    kind: "dev",
    list: async () => files,
    write: async (p, blob) => post("/__write-file", { path: p, dataUrl: await blobToDataUrl(blob) }),
    remove: (p) => post("/__remove-file", { path: p }),
    writeContent: (files) => post("/__save-content", { files }),
  };
}

/** كاتب عن طريق اختيار فولدر المشروع من الجهاز (Chrome/Edge) — بيشتغل حتى من غير سيرفر التطوير. */
export async function createFolderWriter() {
  if (typeof window === "undefined" || !window.showDirectoryPicker) {
    throw new Error("المتصفح ده مش بيدعم اختيار فولدر. استخدم Chrome أو Edge، أو شغّل التطبيق من start.bat.");
  }
  const root = await window.showDirectoryPicker({ mode: "readwrite" });
  let pub = root;
  if (root.name !== "public") {
    try {
      pub = await root.getDirectoryHandle("public");
    } catch {
      throw new Error("اختار فولدر المشروع (lol-quiz) أو فولدر public جواه.");
    }
  }
  const parts = (p) => p.split("/").filter(Boolean);
  const dirOf = async (segs, create) => {
    let d = pub;
    for (const s of segs) d = await d.getDirectoryHandle(s, { create });
    return d;
  };
  const listDir = async (dir, prefix, out) => {
    for await (const [name, handle] of dir.entries()) {
      if (handle.kind === "directory") await listDir(handle, `${prefix}/${name}`, out);
      else out.push(`${prefix}/${name}`);
    }
  };
  return {
    kind: "folder",
    list: async () => {
      const out = [];
      try {
        await listDir(await dirOf(["user-images"], false), "/user-images", out);
      } catch {
        /* مفيش فولدر صور لسه */
      }
      return out;
    },
    write: async (p, blob) => {
      const segs = parts(p);
      const file = segs.pop();
      const dir = await dirOf(segs, true);
      const fh = await dir.getFileHandle(file, { create: true });
      const w = await fh.createWritable();
      await w.write(blob);
      await w.close();
    },
    remove: async (p) => {
      const segs = parts(p);
      const file = segs.pop();
      try {
        await (await dirOf(segs, false)).removeEntry(file);
      } catch {
        /* اتمسحت قبل كده */
      }
    },
    writeContent: async (files) => {
      for (const [p, text] of Object.entries(files)) {
        const segs = parts(p);
        const file = segs.pop();
        const dir = await dirOf(segs, true);
        const fh = await dir.getFileHandle(file, { create: true });
        const w = await fh.createWritable();
        await w.write(text);
        await w.close();
      }
    },
  };
}
