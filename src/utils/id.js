/**
 * يولّد معرّف فريد قصير، يُستخدم لكل الكيانات (أسئلة، مساعدين، مشاركين... إلخ).
 */
export function uid(prefix = "id") {
  const rand =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}
