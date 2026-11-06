import React from "react";
import RubberSegment from "./RubberSegment.jsx";

/**
 * RubberSegment بثيم المشروع — بديل أزرار الاختيار القديمة (.type-selector).
 * items: [{ value, label }] — value/onChange بقيمة نصية.
 */
export default function AppSegment({ items, value, onChange, ariaLabel, size = "lg", ...rest }) {
  return (
    <RubberSegment
      className="app-segment"
      aria-label={ariaLabel}
      items={items}
      value={value}
      onChange={(v) => onChange?.(v)}
      size={size}
      radius={12}
      inset={4}
      trackColor="rgba(255, 255, 255, 0.07)"
      thumbColor="#fafafa"
      textColor="#f5f6f8"
      activeTextColor="#18181b"
      {...rest}
    />
  );
}
