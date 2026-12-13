import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useGame, selectStatusEffects, selectPlayerIconImage } from "../context/GameContext.jsx";
import { STATUS_EFFECTS_META } from "../data/constants.js";
import { getTribeById } from "../data/tribes.js";
import { resolveImageSrc } from "../storage/imageCache.js";
import { buildEffectItems, FxTooltip } from "./FxTooltip.jsx";

/** أيقونات التأثيرات فوق صندوق اللاعب + تولتيب احترافي بيوضّح مين تسبب فيها. */
function FxBadges({ fx, participants }) {
  const items = buildEffectItems(fx, participants);
  if (items.length === 0) return null;
  return (
    <span className="score-box-badges">
      {items.map(({ key, meta, source, extra }) => (
        <span key={key} className="fx-badge" tabIndex={0}>
          <span className={`fx-badge-icon fx-${key}`}>{meta.icon}</span>
          <FxTooltip meta={meta} source={source} extra={extra} />
        </span>
      ))}
    </span>
  );
}

const NAME_MAX_FONT = 16; // px
const NAME_MIN_FONT = 13; // px — أصغر حجم قبل ما الاسم يكمّل في سطر تاني

/**
 * اسم اللاعب: حجم اللوحة والأيقونة ثابتين مهما كان الاسم.
 * - لو الاسم طويل، الخط بيصغر (لحد NAME_MIN_FONT) لحد ما يتساع في سطر واحد.
 * - لو لسه طويل عند أصغر حجم، بيكمّل في سطر تاني تحته (بحد أقصى سطرين).
 */
function FitName({ name, hasTribe }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    const fit = () => {
      el.style.display = "block";
      el.style.whiteSpace = "nowrap";
      el.style.webkitLineClamp = "";
      let size = NAME_MAX_FONT;
      el.style.fontSize = `${size}px`;
      while (el.scrollWidth > el.clientWidth + 0.5 && size > NAME_MIN_FONT) {
        size = Math.max(NAME_MIN_FONT, size - 0.5);
        el.style.fontSize = `${size}px`;
      }
      if (el.scrollWidth > el.clientWidth + 0.5) {
        // لسه مش متساع: سطرين بأصغر حجم
        el.style.display = "-webkit-box";
        el.style.whiteSpace = "normal";
        el.style.webkitLineClamp = "2";
      }
    };

    fit();
    // الخط ممكن يتحمّل بعد أول قياس (Google Fonts) فبنعيد الحساب
    let cancelled = false;
    document.fonts?.ready?.then(() => {
      if (!cancelled) fit();
    });
    return () => {
      cancelled = true;
    };
  }, [name, hasTribe]);

  return (
    <span ref={ref} className="name-text" dir="auto">
      {name}
    </span>
  );
}

const WINDOW_SIZE = 5; // أقصى عدد صناديق ظاهرة في نفس اللحظة (على الكمبيوتر)
const SLOT_WIDTH = 118; // px — المسافة بين مركز كل صندوق والي بعده

// عرض اللوحة الطبيعي (بدون تصغير) لعدد صناديق ظاهرة k: المسافات + صندوق + السهمين
const naturalWidth = (k) => (k - 1) * SLOT_WIDTH + 104 + 84; // 84 = سهمين 34px + مسافاتهم

/**
 * على الموبايل بنقلل عدد الصناديق الظاهرة ونصغّر اللوحة (zoom) عشان تتساع في الشاشة
 * من غير ما تغطي باقي العناصر. على الكمبيوتر والتابلت الكبير مفيش أي تغيير (5 صناديق، zoom = 1).
 * الارتفاع الطبيعي (naturalH) تقريبي: بيشمل الصندوق صاحب الدور المكبّر + التاج/الأيقونات فوقه.
 */
function computeLayout(vw, vh, n) {
  const portraitTablet = vw <= 900 && vh > vw; // تابلت طولي بياخد نفس معاملة الموبايل الطولي
  const compact = vw <= 700 || vh <= 520 || portraitTablet;
  if (!compact) return { k: Math.min(n, WINDOW_SIZE), zoom: 1, compact: false, bandW: 0, bandH: 0 };
  const landscape = vw > vh;
  // الارتفاع الطبيعي للصندوق صاحب الدور (مكبّر) + التاج/الأيقونات فوقه، وأيقونة اللاعب بقت شارة صغيرة
  // على ركن الصندوق (مش مربع فوقه) عشان نوفر ارتفاع. بعد الحافة السفلية (بيتظبط في mobile.css).
  const naturalH = 196;
  const edge = landscape ? 8 : 12;
  const maxH = vh * (landscape ? 0.32 : 0.27);
  const heightZoom = Math.min(1, maxH / naturalH);
  const minK = Math.min(n, 3);
  for (let k = Math.min(n, WINDOW_SIZE); k >= minK; k--) {
    const z = Math.min(heightZoom, (vw - 12) / naturalWidth(k));
    // نختار أكبر عدد صناديق يقدر يتعرض بتصغير مقبول (مش أصغر من 78% أو من حد الارتفاع)
    if (z >= Math.min(0.78, heightZoom) - 0.001 || k === minK) {
      const zoom = Math.max(0.45, Math.round(z * 100) / 100);
      return {
        k,
        zoom,
        compact: true,
        bandW: Math.ceil(naturalWidth(k) * zoom) + 4, // العرض اللي بتاخده اللوحة من الشمال
        bandH: Math.ceil((naturalH + edge) * zoom), // الارتفاع اللي بتاخده من تحت (مع بعد الحافة)
      };
    }
  }
  return { k: minK, zoom: 0.6, compact: true, bandW: Math.ceil(naturalWidth(minK) * 0.6), bandH: Math.ceil((naturalH + edge) * 0.6) };
}

function useViewportSize() {
  const [size, setSize] = useState(() => ({
    w: typeof window === "undefined" ? 1366 : window.innerWidth,
    h: typeof window === "undefined" ? 768 : window.innerHeight,
  }));
  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);
  return size;
}

/**
 * لوحة النقاط: تظهر دائمًا أسفل يسار الشاشة (قسم 9 من الـSpec).
 * - كل صندوق: اسم + نقاط + زرّي +/- (كل ضغطة = نقطة واحدة بالظبط، يدوي بالكامل).
 * - الصندوق صاحب الدور الحالي يكبر تلقائيًا، وبيفضل هو المتوسط الهندسي
 *   الحقيقي دايمًا — سواء كان عدد اللاعبين الظاهرين 3 أو 4 أو 5، مش بس
 *   لما يكون العدد الكلي 5 بالظبط (centerSlot بيتحسب ديناميكيًا من عدد
 *   الصناديق الظاهرة فعليًا، مش رقم ثابت).
 * - مواضع الصناديق محسوبة بإحداثيات مطلقة (زي النسخة الأصلية) عشان الحركة
 *   الانسيابية (sliding) تفضل سلسة زي ما كانت لما يتغيّر الدور.
 * - سهمين يمين/شمال للتنقل اليدوي بين باقي المتسابقين (لو أكتر من 5) عشان
 *   تقدر تعدّل نقاط حد مش ظاهر قدامك دلوقتي، وبيرجعوا يتصفّروا تلقائيًا مع
 *   كل دور جديد (بيرجع يتمركز حوالين صاحب الدور الجديد).
 */
export default function Scoreboard() {
  const { state, actions } = useGame();
  const session = state.session;
  const [manualOffset, setManualOffset] = useState(0);
  const viewport = useViewportSize();

  // أثناء جولة «كسر التعادل» بنعرض المتعادلين بس (باقي اللاعبين مش حاضرين).
  const tbIds = session?.tiebreak?.active ? session.tiebreak.participantIds : null;
  const participants = !session
    ? []
    : tbIds
    ? session.participants.filter((p) => tbIds.includes(p.id))
    : session.participants;
  const turnId = session?.participants[session.currentTurnIndex]?.id;
  const currentTurnIndex = Math.max(0, participants.findIndex((p) => p.id === turnId));
  useEffect(() => {
    setManualOffset(0);
  }, [currentTurnIndex]);

  // على الموبايل: عدد الصناديق الظاهرة والتصغير حسب الشاشة (الكمبيوتر بيفضل زي ما هو)
  const layout = computeLayout(viewport.w, viewport.h, participants.length);
  const hasBoard = Boolean(session) && participants.length > 0;
  const { compact, bandW, bandH } = layout;

  // بنعلن حجم اللوحة (للموبايل بس) كمتغيرات CSS، عشان الشاشات التانية (الأسئلة والخريطة...)
  // تسيب مكان لها وما تتداخلش معاها (انظر styles/mobile.css).
  useEffect(() => {
    if (!hasBoard || !compact) return undefined;
    const root = document.documentElement;
    root.style.setProperty("--sb-w", `${bandW}px`);
    root.style.setProperty("--sb-h", `${bandH}px`);
    return () => {
      root.style.removeProperty("--sb-w");
      root.style.removeProperty("--sb-h");
    };
  }, [hasBoard, compact, bandW, bandH]);

  if (!hasBoard) return null;

  const n = participants.length;
  const canScroll = n > layout.k;
  const centerIndex = (currentTurnIndex + manualOffset + n * 100) % n;

  // عدد الصناديق الظاهرة فعليًا (أقل من WINDOW_SIZE لو عدد المتسابقين أقل)،
  // ومنتصفها الهندسي الحقيقي — ده اللي بيضمن إن صاحب الدور يفضل في النص
  // بالظبط أيًا كان عدد اللاعبين (3، 4، 5، 7...)، مش بس لما يكونوا 5 بالظبط.
  const scores = participants.map((p) => p.score);
  const maxScore = Math.max(...scores);
  const minScore = Math.min(...scores);
  // 💩 بس لو في لاعب واحد هو الأقل (لو أكتر من واحد متعادلين على الأقل، مفيش 💩)
  const lastCount = scores.filter((s) => s === minScore).length;
  const visibleCount = Math.min(n, layout.k);
  const centerSlot = Math.floor((visibleCount - 1) / 2);

  return (
    <div className="scoreboard-wrap" style={compact ? { zoom: layout.zoom } : undefined}>
      {/* السهمين مكانهم محجوز دايمًا (حتى لو مخفيين) عشان ألواح النقاط تفضل
          في نفس المكان سواء العدد 5 أو أقل أو أكتر. */}
      <button
        className={`scoreboard-arrow ${canScroll ? "" : "scoreboard-arrow--placeholder"}`}
        onClick={() => setManualOffset((o) => o + 1)}
        aria-label="المتسابق التالي"
        aria-hidden={!canScroll}
        disabled={!canScroll}
        tabIndex={canScroll ? 0 : -1}
      >
        ‹
      </button>

      <div
        className="scoreboard"
        // العرض = المسافة بين الصناديق + عرض صندوق واحد، فالسهمين على الجنبين بنفس القرب
        style={{ width: (visibleCount - 1) * SLOT_WIDTH + 104 }}
      >
        {participants.map((p, i) => {
          const slot = (i - (centerIndex - centerSlot) + n * 100) % n;
          const visible = slot < visibleCount;
          const isActive = i === currentTurnIndex;
          // «أرام»: اللي جاوب غلط وخرج من اللعبة
          const isOut = Boolean(session.aram?.active && session.aram.eliminated.includes(p.id));
          const fx = selectStatusEffects(state, p.id);
          const tribeId = session.activeTribalWarfare?.assignments?.[p.id];
          const tribe = tribeId ? getTribeById(tribeId) : null;

          const iconSrc = resolveImageSrc(selectPlayerIconImage(state, p));
          // 👑 لصاحب أعلى نقاط، 💩 لصاحب أقل نقاط (بينتقلوا تلقائيًا مع الترتيب).
          // لو كل النقاط متساوية مفيش علامات؛ التاج للمتعادلين على الأعلى، و💩 للأقل لو واحد بس.
          const rankMark =
            maxScore > minScore ? (p.score === maxScore ? "👑" : p.score === minScore && lastCount === 1 ? "💩" : null) : null;

          return (
            <div
              key={p.id}
              className={`score-slot ${isActive ? "active-turn" : ""} ${isOut ? "aram-out" : ""}`}
              style={{
                "--box-color": tribe ? tribe.color : p.color,
                position: "absolute",
                bottom: 0,
                right: slot * SLOT_WIDTH,
                opacity: visible ? (isActive ? 1 : 0.85) : 0,
                pointerEvents: visible ? "auto" : "none",
                transition:
                  "right 380ms var(--ease-standard), opacity 300ms var(--ease-standard), transform 300ms var(--ease-standard)",
              }}
            >
              {/* مربع أيقونة اللاعب: منفصل عن صندوق النقاط (فيه مسافة بينهم)
                  وبنفس عرضه بالظبط. */}
              {rankMark && (
                <span className={`rank-mark ${rankMark === "👑" ? "crown" : "poop"}`} aria-hidden="true">
                  {rankMark}
                </span>
              )}
              <div className="player-icon-box">
                {iconSrc && <img src={iconSrc} alt="" decoding="async" />}
                {/* «أرام»: قلوب الـhealth packs (القلب التاني تحت الأول) */}
                {session.aram?.active && !isOut && (session.aram.lives?.[p.id] || 0) > 0 && (
                  <span className="aram-hearts" aria-label="قلوب">
                    {Array.from({ length: Math.min(2, session.aram.lives[p.id]) }).map((_, h) => (
                      <svg key={h} className="aram-heart" viewBox="0 0 24 22" aria-hidden="true">
                        <path
                          d="M12 21 C5 15 1.5 11.5 1.5 7.2 C1.5 4 4 1.6 7 1.6 C9.2 1.6 11 2.8 12 4.6 C13 2.8 14.8 1.6 17 1.6 C20 1.6 22.5 4 22.5 7.2 C22.5 11.5 19 15 12 21 Z"
                          fill="#e11d2e"
                          stroke="#fff"
                          strokeWidth="1.6"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ))}
                  </span>
                )}
              </div>

            <div
              className={`score-box ${isActive ? "active-turn" : ""}`}
              tabIndex={visible ? 0 : -1}
            >
              <FxBadges fx={fx} participants={state.session.participants} />
              <span className="name" title={tribe ? `${p.name} — ${tribe.name}` : p.name}>
                {/* أيقونة القبيلة لازم تفضل في أقصى اليمين من الصندوق دايمًا، بغض
                    النظر عن لغة/اتجاه اسم اللاعب — عشان كده الـdir="auto" بيتطبّق
                    بس على نص الاسم نفسه، مش على الحاوية دي كلها (اللي لازم تفضل
                    rtl ثابتة عشان ترتيب الأيقونة والنص جوها ميتقلبش). */}
                {tribe && <img className="tribe-icon" src={tribe.icon} alt="" />}
                <FitName name={p.name} hasTribe={Boolean(tribe)} />
              </span>
              <span className="value">{p.score}</span>
              <span className="controls">
                <button
                  className="minus"
                  onClick={() => actions.addPoints(p.id, -1)}
                  aria-label={`خصم نقطة من ${p.name}`}
                >
                  −
                </button>
                <button
                  className="plus"
                  onClick={() => actions.addPoints(p.id, 1)}
                  aria-label={`إضافة نقطة لـ${p.name}`}
                >
                  +
                </button>
              </span>
            </div>
            </div>
          );
        })}
      </div>

      <button
        className={`scoreboard-arrow ${canScroll ? "" : "scoreboard-arrow--placeholder"}`}
        onClick={() => setManualOffset((o) => o - 1)}
        aria-label="المتسابق السابق"
        aria-hidden={!canScroll}
        disabled={!canScroll}
        tabIndex={canScroll ? 0 : -1}
      >
        ›
      </button>
    </div>
  );
}
