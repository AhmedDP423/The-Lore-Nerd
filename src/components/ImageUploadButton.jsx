import React, { useRef, useState } from "react";
import {
  storeImage,
  resolveImageSrc,
  getOriginalSrc,
  getCropRect,
  setCropRect,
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

  // خزّن النتيجة: الصورة المقصوصة + الأصل (كامل) + مستطيل القص، وارجع المرجع الجديد
  const saveCropResult = async (result) => {
    const original = await toDataUrl(result.original);
    const ref = await storeImage(category, result.cropped, { original });
    setCropRect(ref, result.rect);
    return ref;
  };

  const handleEdit = async () => {
    // بنفتح الأصل (لو محفوظ)، وإلا الصورة الحالية بتتعامل كأصل
    const src = getOriginalSrc(existing) || resolveImageSrc(existing);
    if (!src) return;
    const result = await askCrop(src, getCropRect(existing));
    if (!result) return;
    onUpload?.(await saveCropResult(result), null);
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
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        if (useCrop) {
          const result = await askCrop(dataUrl);
          if (!result) continue; // إلغاء
          onUpload?.(await saveCropResult(result), file);
          continue;
        }
        const ref = await storeImage(category, dataUrl);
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
