import React from "react";
import Modal from "./Modal.jsx";

/** رسالة قبل فتح "اعدادات الادمن" (بدل الرقم السري): بتعرّف الزائر إن تعديلاته بتتحفظ عنده هو بس. */
export default function AdminNoticeModal({ onClose, onContinue }) {
  return (
    <Modal title="اعدادات الادمن" onClose={onClose} width={480}>
      <div className="stack" style={{ gap: 14 }}>
        <p className="subtitle" style={{ margin: 0 }}>
          قبل ما تدخل، خد بالك:
        </p>
        <ul className="admin-notice-list">
          <li>
            أي تعديل أو إضافة بتعملها هنا بتتحفظ <b>في متصفحك إنت بس</b>، وبتظهر ليك إنت فقط ومش
            بتظهر لأي حد تاني.
          </li>
          <li>العناصر الجديدة بتتضاف جنب العناصر الموجودة، ومبتمسحش القديم.</li>
          <li>
            تقدر تمسح كل بياناتك في أي وقت من زر <b>«حذف كل البيانات»</b>، وترجّع عناصر اللعبة
            الأصلية من الزر الأخضر <b>«استعادة عناصر اللعبة»</b>.
          </li>
        </ul>
        <div className="row" style={{ justifyContent: "center" }}>
          <button className="btn btn-primary" autoFocus onClick={onContinue}>
            فهمت، ادخل
          </button>
          <button className="btn btn-secondary" onClick={onClose}>
            إلغاء
          </button>
        </div>
      </div>
    </Modal>
  );
}
