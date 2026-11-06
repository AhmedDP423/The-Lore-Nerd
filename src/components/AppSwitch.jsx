import React from "react";
import SquishSwitch from "./SquishSwitch.jsx";

/** SquishSwitch بثيم المشروع — بديل <button className="toggle-switch"> القديم. */
export default function AppSwitch({ checked, onChange, ariaLabel, disabled, ...rest }) {
  return (
    <SquishSwitch
      className="app-switch"
      checked={Boolean(checked)}
      onChange={onChange}
      ariaLabel={ariaLabel}
      disabled={disabled}
      width={54}
      height={30}
      radius={15}
      trackColor="rgba(255, 255, 255, 0.15)"
      trackOnColor="#2fbf5f"
      thumbColor="#ffffff"
      thumbOnColor="#ffffff"
      {...rest}
    />
  );
}
