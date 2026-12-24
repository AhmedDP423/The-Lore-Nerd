import React, { useState } from "react";
import { resolveImageSrc } from "../../storage/imageCache.js";

/**
 * تظهر بشكل ثابت على جانب الشاشة وتفضل ظاهرة لحد ما يتغيّر السؤال.
 * مراحل العرض:
 *  - "confirm"  : الشخصية ظاهرة (صورة + اسم) مع سؤال "محتاج مساعدة؟" وزرّي
 *    قبول/رفض — قبل ظهور أي كلام منها. الهدف تخلي اللاعب يفكر في مدى ثقته
 *    بالشخصية قبل ما يسمع كلامها.
 *  - "revealed" : بعد القبول — كلام الشخصية + خيارات الرد الطبيعية.
 *  - "rejected" : بعد الرفض — رسالة ثابتة، بدون خيارات.
 * في الحالتين (قبول أو رفض) المساعدة بتتحسب مستهلكة فورًا وقت الضغط على
 * أيقونة "طلب مساعدة" نفسها (قبل الوصول لمرحلة confirm أصلاً).
 */
export default function HelperBubble(props) {
  // مفتاح بالشخصية: أي شخصية جديدة بتظهر مفتوحة
  return <Bubble key={props.helper?.id || "none"} {...props} />;
}

function Bubble({
  helper,
  exhausted,
  stage,
  resolved,
  onAccept,
  onReject,
  onPickChoice,
  isPinned,
  onClosePinned,
}) {
  const [minimized, setMinimized] = useState(false);
  if (!helper) {
    return (
      <div className="helper-bubble fade-in">
        <div className="helper-info">
          <div className="helper-speech">
            {exhausted
              ? "كل الشخصيات المساعدة ظهرت قبل كده في الجلسة دي — مفيش شخصية جديدة متبقية."
              : "لا يوجد مساعدون مُضافون لهذه المنطقة بعد."}
          </div>
        </div>
      </div>
    );
  }

  if (minimized) {
    return (
      <button className="helper-mini fade-in" onClick={() => setMinimized(false)} aria-label={`فتح ${helper.name || "المساعد"}`}>
        {helper.image ? <img src={resolveImageSrc(helper.image, { pendingAsNull: true })} alt="" /> : "🧑‍🤝‍🧑"}
      </button>
    );
  }

  return (
    <div className="helper-bubble fade-in">
      <button className="helper-min-btn" onClick={() => setMinimized(true)} aria-label="تصغير">
        −
      </button>
      {isPinned && (
        <button className="helper-pin-close" onClick={onClosePinned} title="إلغاء تثبيت هذه الشخصية">
          ✕
        </button>
      )}
      {helper.image && (
        <img className="helper-avatar" src={resolveImageSrc(helper.image, { pendingAsNull: true })} alt={helper.name} decoding="async" />
      )}
      <div className="helper-info">
        <div className="helper-name">{helper.name || "مساعد مجهول"}</div>

        {stage === "confirm" && (
          <div className="stack fade-in" style={{ gap: 10 }}>
            <div className="helper-speech">محتاج مساعدة؟</div>
            <div className="helper-choices">
              <button className="helper-choice-btn helper-accept-btn" onClick={onAccept}>
                <span>قبول المساعدة</span>
              </button>
              <button className="helper-choice-btn helper-reject-btn" onClick={onReject}>
                <span>رفض المساعدة</span>
              </button>
            </div>
          </div>
        )}

        {stage === "rejected" && (
          <div className="helper-speech fade-in">لقد رفضت مساعدة هذه الشخصية.</div>
        )}

        {stage === "revealed" && (
          <>
            <div className="helper-speech fade-in">
              {resolved && resolved.replyText ? resolved.replyText : helper.dialogue}
            </div>

            {!resolved && (
              <div className="helper-choices fade-in">
                {helper.choices.map((choice) => (
                  <button
                    key={choice.id}
                    className="helper-choice-btn"
                    onClick={() => onPickChoice(choice)}
                  >
                    {choice.image && <img src={resolveImageSrc(choice.image, { pendingAsNull: true })} alt="" decoding="async" />}
                    <span>{choice.text || "حسناً"}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
