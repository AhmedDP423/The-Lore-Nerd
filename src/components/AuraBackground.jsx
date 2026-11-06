import React from "react";

/**
 * خلفية "Diamond Weave" (Aura Gradient) — 3 طبقات بتتمزج بـ mix-blend-mode.
 *
 * مهم: الطبقات بتتمزج مع اللي وراها، فالحاوية دي شفافة تمامًا ومفيهاش
 * background-color ولا z-index ولا opacity (أي حاجة منهم بتعمل stacking
 * context وتبوّظ المزج). لون الخلفية الأساسي (#100e0b) موجود على الـ
 * wrapper بتاع الشاشة (.start-aura-page) مش هنا.
 * المحتوى الحقيقي للشاشة بيقعد فوق الطبقات بـ z-index:1 (من .app-screen > *).
 */
export default function AuraBackground() {
  return (
    <div className="aura-bg" aria-hidden="true">
      <div className="aura-layer-1" aria-hidden="true" />
      <div className="aura-layer-2" aria-hidden="true" />
      <div className="aura-layer-3" aria-hidden="true" />
    </div>
  );
}
