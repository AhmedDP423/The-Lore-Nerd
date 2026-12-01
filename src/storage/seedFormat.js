/**
 * تنسيق ملف البداية (public/seed-data.json) بشكل مرتب وسهل القراءة (بدل سطر واحد طويل).
 *
 * القواعد:
 *  - مسافتين لكل مستوى.
 *  - المصفوفة أو الكائن اللي كل قيمه بسيطة (نص/رقم/true/null) وقصير بيفضل في سطر واحد
 *    (زي مستطيل القص { "nx": 0.1, "ny": 0.1, ... } أو قائمة أرقام قصيرة).
 *  - لو مصفوفة فيها كذا كائن كبير (زي بنك الأسئلة)، بنسيب سطر فاضي بين كل عنصر والتاني.
 *  - الحروف العربية بتتكتب زي ما هي (مش \uXXXX).
 *
 * الملف الناتج JSON عادي 100%، فالقراءة (JSON.parse) واحدة للملف القديم (السطر الواحد)
 * والجديد، ومفيش أي تغيير في المحتوى — المسافات والأسطر بس.
 */
const MAX_INLINE = 100;

const isPrim = (v) => v === null || typeof v !== "object";

function fmt(v, depth) {
  if (isPrim(v)) return JSON.stringify(v);
  const isArr = Array.isArray(v);
  const entries = isArr ? v : Object.entries(v);
  if (entries.length === 0) return isArr ? "[]" : "{}";

  // كل القيم بسيطة وقصيرة: سطر واحد
  if (isArr ? v.every(isPrim) : Object.values(v).every(isPrim)) {
    const inline = isArr
      ? `[${v.map((x) => JSON.stringify(x)).join(", ")}]`
      : `{ ${Object.entries(v)
          .map(([k, x]) => `${JSON.stringify(k)}: ${JSON.stringify(x)}`)
          .join(", ")} }`;
    if (inline.length + depth * 2 <= MAX_INLINE) return inline;
  }

  const pad = "  ".repeat(depth + 1);
  const end = "  ".repeat(depth);
  const parts = isArr
    ? v.map((x) => pad + fmt(x, depth + 1))
    : Object.entries(v).map(([k, x]) => `${pad}${JSON.stringify(k)}: ${fmt(x, depth + 1)}`);

  // مصفوفة عناصرها كائنات متعددة الأسطر (أسئلة، مساعدين...): سطر فاضي بينهم
  const spaced = isArr && v.length > 1 && v.every((x) => !isPrim(x)) && parts.some((p) => p.includes("\n"));
  return `${isArr ? "[" : "{"}\n${parts.join(spaced ? ",\n\n" : ",\n")}\n${end}${isArr ? "]" : "}"}`;
}

export function formatSeedJson(value) {
  // نطبّع الأول زي JSON.stringify بالظبط (يشيل undefined ويحوّل التواريخ...) عشان الناتج يطابق المحتوى
  const plain = JSON.parse(JSON.stringify(value));
  return fmt(plain, 0) + "\n";
}
