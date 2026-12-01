import React, { useRef, useState } from "react";
import {
  storeImage,
  resolveImageSrc,
  splitCrop,
  withCrop,
  ensureCropped,
  keepImage,
  toDataUrl,
} from "../storage/imageCache.js";
import ImageCropModal from "./ImageCropModal.jsx";

// نسبة نافذة عرض الصورة حسب نوعها (عرض / ارتفاع)
const ASPECT_BY_CATEGORY = { questions: 1.3, helpers: 1, regions: 16 / 9, icons: 1, map: 1 };

/**
 * زر رفع صورة عام: يفتح منتقي ملفات، يحوّل الصورة المختارة لـ base64 مؤقتًا
 * ثم يخزّنها فعليًا في IndexedDB (فولدر/تصنيف منفصل حسب `category`) بدل ما
 * تتخزن جوه الـstate نفسه (وبالتالي جوه localStorage) — ويرجّع مرجع خفيف
 * فقط عبر onUpload بدل الصورة الكاملة.
 */
export default function ImageUploadButton({
  label = "رفع صورة",
  onUpload,
  className = "btn btn-secondary btn-ghost",
  accept = "image/*",
  category = "misc",
  multiple = false,
  validate, // (file) => رسالة رفض أو null/undefined لو مقبول (بتتنادى قبل التخزين)
  onBatchDone, // (rejected: {name, reason}[]) => void — بعد انتهاء كل الملفات
  aspect, // نسبة عرض/ارتفاع نافذة العرض (الافتراضي حسب category)
  crop = true, // نافذة تحديد الجزء الظاهر (بتتخطى تلقائيًا مع رفع أكتر من ملف)
  existing = null, // مرجع الصورة الحالية: لو موجود بيظهر زر «تعديل» لإعادة تحديد الجزء الظاهر
}) {
  const inputRef = useRef(null);
  const [cropJob, setCropJob] = useState(null); // { src, resolve }
  const cropAspect = aspect || ASPECT_BY_CATEGORY[category] || 1;
  const useCrop = crop && !multiple;

  const askCrop = (src, initialRect = null) =>
    new Promise((resolve) => setCropJob({ src, initialRect, resolve }));
  const finishCrop = (result) => {
    cropJob?.resolve(result);
    setCropJob(null);
  };

  // الأصل بيتحفظ مرة واحدة بس (ولو نفس الصورة محفوظة قبل كده بيتستخدم نفس الملف)،
  // ومكان القص بيتحط كبيانات في آخر القيمة (#c=...).
  const saveCropResult = async (result, name = null, existingBase = null) => {
    let base = existingBase;
    if (!base || result.replaced) {
      base = await storeImage(category, await toDataUrl(result.original), { name });
    } else {
      keepImage(base);
    }
    const value = withCrop(base, result.rect);
    await ensureCropped(value); // نجهّز المقصوصة في الذاكرة قبل ما نعرضها
    return value;
  };

  const handleEdit = async () => {
    const { base, rect } = splitCrop(existing);
    const src = resolveImageSrc(base);
    if (!src) return;
    const result = await askCrop(src, rect);
    if (!result) return;
    // نفس اسم الملف الحالي (من غير الامتداد) لو الصورة اتبدّلت
    const fileBase = decodeURIComponent(String(base).split("/").pop() || "").replace(/\.[^.]+$/, "");
    onUpload?.(await saveCropResult(result, fileBase || null, base), null);
  };

  const handleChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    // لو multiple: كل ملف بيتخزّن وبيتنادى onUpload له واحدة واحدة بالترتيب.
    (async () => {
      const rejected = [];
      for (const file of multiple ? files : files.slice(0, 1)) {
        const reason = validate?.(file);
        if (reason) {
          rejected.push({ name: file.name, reason });
          continue;
        }
        const baseName = file.name.replace(/\.[^.]+$/, ""); // الاسم الأصلي من غير الامتداد
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        if (useCrop) {
          const result = await askCrop(dataUrl);
          if (!result) continue; // إلغاء
          onUpload?.(await saveCropResult(result, baseName), file);
          continue;
        }
        const ref = await storeImage(category, dataUrl, { name: baseName });
        onUpload?.(ref, file);
      }
      onBatchDone?.(rejected);
    })();
    e.target.value = ""; // يسمح برفع نفس الملف تاني لو اتلغى بالغلط
  };

  return (
    <>
      {!(existing && useCrop) && (
        <button type="button" className={className} onClick={() => inputRef.current?.click()}>
          {label}
        </button>
      )}
      {existing && useCrop && (
        <button type="button" className={className} onClick={handleEdit}>
          ✂ تعديل
        </button>
      )}
      {cropJob && (
        <ImageCropModal
          src={cropJob.src}
          aspect={cropAspect}
          initialRect={cropJob.initialRect}
          onConfirm={(result) => finishCrop(result)}
          onCancel={() => finishCrop(null)}
        />
      )}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={handleChange}
        style={{ display: "none" }}
      />
    </>
  );
}
