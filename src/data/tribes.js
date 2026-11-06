/**
 * وضع "نزاع القبائل" — حصري لمنطقة الفريليورد فقط. اتفعّل/اتلغى من صفحة
 * الـModes الخاصة بالفريليورد (region.tribalWarfareEnabled)، لكنه مش جزء من
 * نظام اختيار الـMode العشوائي العادي — بيظهر كخيار إضافي في شاشة إنترو
 * المنطقة (مع خيار "تخطي" يرجّع اللعب للوضع العادي الفردي).
 */
export const TRIBES = [
  { id: "avarosan", name: "قبيلة الأفاروسانز", icon: "/assets/tribes/avarosan.png", color: "#22d3ee" },
  { id: "winters_claw", name: "قبيلة الوينترز كلاو", icon: "/assets/tribes/winters_claw.png", color: "#3b82f6" },
  { id: "frostguard", name: "قبيلة الفروستجارد", icon: "/assets/tribes/frostguard.png", color: "#a855f7" },
];

export function getTribeById(id) {
  return TRIBES.find((t) => t.id === id);
}
