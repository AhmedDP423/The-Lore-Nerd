import React, { useState } from "react";
import Modal from "../Modal.jsx";
import { ADMIN_PASSWORD } from "../../data/constants.js";

/** تأكيد «تصفير كل البيانات»: رسالة تحذير + الرقم السري بتاع الأدمن. */
export default function ResetDataModal({ onClose, onConfirm }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);

  const submit = () => {
    if (value === ADMIN_PASSWORD) {
      onConfirm();
    } else {
      setError(true);
      setValue("");
    }
  };

  return (
    <Modal title="تصفير كل البيانات" onClose={onClose} width={440}>
      <div className="stack" style={{ gap: 14 }}>
        <p className="subtitle">
          هل أنت متأكد من تصفير كل البيانات (أسئلة / مساعدين / جلسة)؟ العملية دي مش ممكن
          الرجوع فيها.
        </p>
        <span className="field-label">اكتب الرقم السري للتأكيد</span>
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
        {error && <p className="admin-error">الرقم السري خاطئ!</p>}
        <div className="row" style={{ justifyContent: "center" }}>
          <button className="btn" style={{ borderColor: "var(--negative)" }} onClick={submit}>
            تصفير نهائي
          </button>
          <button className="btn btn-secondary" onClick={onClose}>
            إلغاء
          </button>
        </div>
      </div>
    </Modal>
  );
}
