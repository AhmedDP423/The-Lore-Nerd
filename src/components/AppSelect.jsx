import React from "react";
import GlideSelect from "./GlideSelect.jsx";

/**
 * GlideSelect بثيم المشروع — بديل <select className="field-select">.
 * options: [{ value, label }] — value/onChange بقيمة نصية.
 */
export default function AppSelect({ options, value, onChange, ariaLabel, ...rest }) {
  return (
    <GlideSelect
      className="glide-select--block"
      ariaLabel={ariaLabel}
      options={options}
      value={value}
      onChange={(v) => onChange?.(v)}
      size="lg"
      radius={12}
      showTags={false}
      fullWidth
      align="right"
      menuWidth={240}
      surfaceColor="#161920"
      highlightColor="#2c313c"
      textColor="#f5f6f8"
      accentColor="#fafafa"
      {...rest}
    />
  );
}
