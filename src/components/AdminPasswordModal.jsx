import React, { useState } from "react";
import Modal from "./Modal.jsx";
import { ADMIN_PASSWORD } from "../data/constants.js";

/** نافذة الرقم السري قبل فتح "اعدادات الادمن". */
export default function AdminPasswordModal({ onClose, onSuccess }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);

  const submit = () => {
    if (value === ADMIN_PASSWORD) {
      onSuccess();
    } else {
      setError(true);
      setValue("");
    }
  };

  return (
    <Modal title="اعدادات الادمن" onClose={onClose} width={420}>
      <div className="stack" style={{ gap: 14 }}>
        <span className="field-label">اكتب الرقم السري</span>
        <input
          className="field-input"
          type="password"
          inputMode="numeric"
          autoFocus
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(false);
          }}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="الرقم السري"
          style={{ textAlign: "center", letterSpacing: 4 }}
        />
        {error && (
          <p className="admin-error">{"الرقم السرى خاطئ!\nيريت متحاولش تاني لو مش عارفه"}</p>
        )}
        <div className="row" style={{ justifyContent: "center" }}>
          <button className="btn btn-primary" onClick={submit}>
            دخول
          </button>
          <button className="btn btn-secondary" onClick={onClose}>
            إلغاء
          </button>
        </div>
      </div>
    </Modal>
  );
}
