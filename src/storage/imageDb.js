/**
 * تخزين الصور في IndexedDB بدل localStorage.
 *
 * ليه؟ localStorage محدود عادة بحوالي 5-10 ميجا لكل الموقع، وبنك أسئلة فيه
 * صور كتير (before/after لكل سؤال، صور اختيارات، صور مساعدين، خلفيات
 * مناطق، خلفية الخريطة...) كمخزّن كـbase64 جوه نفس الـstate ممكن يوصل
 * للحد ده بسرعة ويوقف الحفظ فجأة. IndexedDB سقفه أكبر بكتير (عادة مئات
 * الميجا لحد كام جيجا حسب المساحة الفاضية على الجهاز)، وأنسب لتخزين ملفات
 * كبيرة زي الصور.
 *
 * ده لسه "تخزين متصفح" (مش فولدر ظاهر على الجهاز) — نفس مبدأ localStorage
 * بس بسعة أكبر بكتير وهيكلة مناسبة للملفات الكبيرة. المتصفح مش بيسمح لصفحة
 * ويب عادية إنها تكتب لفولدر على الجهاز من غير إذن المستخدم في كل مرة
 * (قيد أمان في كل المتصفحات)، فده أقرب حل فعليًا يحقق نفس الهدف (سعة أكبر،
 * تنظيم حسب النوع، حذف تلقائي) من غير أي تعقيد إضافي على المستخدم.
 */

const DB_NAME = "lol-quiz-images";
const DB_VERSION = 1;
const STORE_NAME = "images";

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("المتصفح ده مش بيدعم IndexedDB"));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

export async function idbPut(id, dataUrl) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put({ id, dataUrl });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbDelete(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbClear() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** بيرجع Map<id, dataUrl> لكل الصور المتخزّنة — بيتنادى مرة واحدة بس عند
 * فتح البرنامج عشان نجهّز الكاش في الذاكرة (انظر imageCache.js). */
export async function idbGetAll() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const map = new Map();
      for (const row of req.result || []) map.set(row.id, row.dataUrl);
      resolve(map);
    };
    req.onerror = () => reject(req.error);
  });
}
