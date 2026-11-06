/**
 * حفظ ملف نصي (JSON): لو المتصفح بيدعم نافذة «حفظ باسم» (Chrome/Edge) بنسأل المستخدم
 * يحفظه فين، وإلا بيتنزّل في فولدر التنزيلات العادي.
 * بترجّع "saved" | "downloaded" | "cancelled".
 */
export async function saveJsonFile(suggestedName, text) {
  if (typeof window !== "undefined" && typeof window.showSaveFilePicker === "function") {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName,
        types: [{ description: "ملف JSON", accept: { "application/json": [".json"] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(new Blob([text], { type: "application/json" }));
      await writable.close();
      return "saved";
    } catch (err) {
      if (err?.name === "AbortError") return "cancelled";
      // أي خطأ تاني (صلاحيات مثلًا): نرجع للتنزيل العادي
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = suggestedName;
  a.click();
  URL.revokeObjectURL(url);
  return "downloaded";
}
