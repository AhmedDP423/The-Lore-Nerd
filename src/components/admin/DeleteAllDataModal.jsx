import React from "react";
import Modal from "../Modal.jsx";

/** تأكيد «حذف كل البيانات» (من غير رقم سري): رسالة توضح اللي هيتحذف واللي هيفضل وإزاي يرجّعه. */
export default function DeleteAllDataModal({ onClose, onConfirm }) {
  return (
    <Modal title="حذف كل البيانات" onClose={onClose} width={480}>
      <div className="stack" style={{ gap: 14 }}>
        <p className="subtitle" style={{ margin: 0 }}>
          هتتحذف <b>كل بياناتك من المتصفح ده</b>: الأسئلة والمساعدين وإعدادات المناطق (الـModes،
          الإنترو، المؤقت، الرهان...) والجلسة الحالية.
        </p>
        <ul className="admin-notice-list">
          <li>أيقونات اللاعبين وخلفيات المناطق مش هتتأثر.</li>
          <li>
            تقدر ترجّع عناصر اللعبة الأصلية في أي وقت من الزر الأخضر{" "}
            <b>«استعادة عناصر اللعبة»</b>.
          </li>
        </ul>
        <div className="row" style={{ justifyContent: "center" }}>
          <button className="btn" style={{ borderColor: "var(--negative)" }} onClick={onConfirm}>
            حذف كل البيانات
          </button>
          <button className="btn btn-secondary" autoFocus onClick={onClose}>
            إلغاء
          </button>
        </div>
      </div>
    </Modal>
  );
}
