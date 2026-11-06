/**
 * منطق وهندسة «جسر أرام» (الـmini map + الـhealth packs).
 * إحداثيات الجسر على صورة الـmini map (512×512).
 */
export const BRIDGE = {
  size: 512,
  center: { x: 250, y: 258 },
  // اتجاه الجسر (من أسفل-يسار لأعلى-يمين) والعمودي عليه
  dir: { x: 0.688, y: -0.725 },
  normal: { x: 0.725, y: 0.688 },
  halfLength: 290,
};

/** نقطة على محور الجسر عند نسبة تقدم 0..1 (مع إزاحة عمودية اختيارية). */
export function bridgePoint(fraction, offset = 0) {
  const t = (fraction * 2 - 1) * BRIDGE.halfLength;
  return {
    x: BRIDGE.center.x + BRIDGE.dir.x * t + BRIDGE.normal.x * offset,
    y: BRIDGE.center.y + BRIDGE.dir.y * t + BRIDGE.normal.y * offset,
  };
}

/**
 * أرقام الأسئلة (بعد كام سؤال) اللي بيظهر عندها الـhealth pack:
 * الأولى بعد 30% من الأسئلة والتانية بعد 60%.
 */
export function aramPackPoints(total) {
  const n = Math.max(0, total || 0);
  if (n < 3) return [];
  const first = Math.min(n - 1, Math.max(1, Math.round(n * 0.3)));
  const second = Math.min(n - 1, Math.max(first + 1, Math.round(n * 0.6)));
  return second > first ? [first, second] : [first];
}
