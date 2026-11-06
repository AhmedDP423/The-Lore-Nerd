import React from "react";
import QuantityStepper from "./QuantityStepper.jsx";

/** عدّاد مصغّر لقيم النقاط والأرقام في الأدمن — بيستخدم QuantityStepper. */
export default function NumberStepper({ value, onChange, min = -99, max = 99, step = 1 }) {
  return <QuantityStepper compact value={value} onChange={onChange} min={min} max={max} step={step} />;
}
