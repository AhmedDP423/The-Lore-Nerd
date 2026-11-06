import React, { useEffect, useRef, useState } from "react";

/**
 * عدّاد كمية: زر − ورقم وزر +.
 *  - كل تغيير في القيمة بيعمل "pop" للرقم (scale 1.3 وبيهدى بـ cubic-bezier(0.34,1.56,0.64,1)).
 *  - الزر المضغوط بيغطس بـ scale(0.9) (CSS :active).
 *  - الأرقام tabular-nums فمتتحركش.
 * القيمة متحددة بين min و max. ممكن تدّي onChange (بقيمة جديدة) أو onDecrement / onIncrement.
 */
export default function QuantityStepper({
  value,
  onChange,
  onDecrement,
  onIncrement,
  min = -99,
  max = 99,
  step = 1,
  compact = false,
  decLabel = "تقليل",
  incLabel = "زيادة",
}) {
  const dec = () => (onDecrement ? onDecrement() : onChange?.(Math.max(min, value - step)));
  const inc = () => (onIncrement ? onIncrement() : onChange?.(Math.min(max, value + step)));

  // pop: بنعمل remount للرقم (key) مع كل تغيير عشان الأنيميشن يتشغّل من الأول — ما عدا أول ظهور.
  const prev = useRef(value);
  const [pops, setPops] = useState(0);
  useEffect(() => {
    if (prev.current !== value) {
      prev.current = value;
      setPops((n) => n + 1);
    }
  }, [value]);

  return (
    <div className={`stepper${compact ? " points-stepper" : ""}`}>
      <button type="button" onClick={dec} disabled={value <= min} aria-label={decLabel}>
        −
      </button>
      <span key={pops} className={`count${pops ? " count-pop" : ""}`} aria-live="polite">
        {value}
      </span>
      <button type="button" onClick={inc} disabled={value >= max} aria-label={incLabel}>
        +
      </button>
    </div>
  );
}
