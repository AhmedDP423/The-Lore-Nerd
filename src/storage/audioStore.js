// تخزين ملفات الأغاني: وقت التشغيل المحلي بتتكتب في public/user-audio (علشان تترفع مع المشروع)،
// وعلى الموقع المنشور بتتحفظ في IndexedDB على جهاز المستخدم بس.
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const IDB_PREFIX = "idbaudio://";

function store(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("lore-nerd-audio", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("audio");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("audio", mode);
      const req = run(tx.objectStore("audio"));
      tx.oncomplete = () => {
        db.close();
        resolve(req.result);
      };
      tx.onerror = () => reject(tx.error);
    };
  });
}

export async function saveAudio(file) {
  if (file.size > MAX_AUDIO_BYTES) throw new Error("حجم الملف أكبر من 10 ميجا");
  if (import.meta.env.DEV) {
    const res = await fetch(`/__save-audio?name=${encodeURIComponent(file.name)}`, {
      method: "POST",
      headers: { "Content-Type": file.type || "audio/mpeg" },
      body: file,
    });
    if (!res.ok) throw new Error("فشل حفظ الملف");
    return (await res.json()).path;
  }
  const id = IDB_PREFIX + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  await store("readwrite", (s) => s.put(file, id));
  return id;
}

export async function loadAudio(src) {
  if (src.startsWith(IDB_PREFIX)) {
    const blob = await store("readonly", (s) => s.get(src));
    if (!blob) throw new Error("audio not found");
    return blob;
  }
  const res = await fetch(import.meta.env.BASE_URL + src.replace(/^\//, ""));
  if (!res.ok) throw new Error("audio not found");
  return res.blob();
}

export async function removeAudio(src) {
  if (src.startsWith(IDB_PREFIX)) await store("readwrite", (s) => s.delete(src));
  else if (import.meta.env.DEV && src.startsWith("/user-audio/")) {
    await fetch("/__remove-audio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: src }),
    });
  }
}
