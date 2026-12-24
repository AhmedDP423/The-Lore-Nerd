import React, { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { setTicking, setTickLevel, playAlarm, stopAlarm } from "../../audio/tickSound.js";
import { duckMusic } from "../../audio/music.js";

const WHITE = [255, 255, 255];
const RED = [239, 68, 68];
const GOLD = [255, 200, 60];
const LIGHT_BLUE = [140, 214, 255];
const LIGHT_PURPLE = [196, 168, 255];

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = (c) => `rgb(${c[0]}, ${c[1]}, ${c[2]})`;

function formatTime(sec) {
  if (sec < 60) return String(sec);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

const SHAKE_MS = 1000; // نفس مدة أنيميشن الاهتزاز

/**
 * مؤقت السؤال — مجرد عدّاد (مفيش أي تأثير لما يوصل 0).
 *  - بيتصفّر لما resetKey يتغيّر (سؤال جديد أو استبدال سؤال).
 *  - speed: 1 عادي | 1.5 جوست (أسرع) | 0.5 إرهاق (أبطأ) — الأرقام المعروضة صحيحة دايمًا.
 *  - frozen: زونيا — العد واقف تمامًا (لون ذهبي).
 *  - آخر 5 ثواني اللون بيتحوّل تدريجيًا للأحمر لحد ما يوصل 0 أحمر.
 *  - adjust(delta): تلاعب بالوقت (زيادة/نقص ثواني) سواء العد شغّال أو لا.
 */
const QuestionTimer = forwardRef(function QuestionTimer(
  { seconds, resetKey, speed = 1, frozen = false, active = false, paused = false },
  ref
) {
  const [remaining, setRemaining] = useState(seconds);
  const [running, setRunning] = useState(false);
  const [shaking, setShaking] = useState(false);
  const remRef = useRef(seconds);
  const speedRef = useRef(speed);
  const frozenRef = useRef(frozen);
  const pausedRef = useRef(paused);
  speedRef.current = speed;
  frozenRef.current = frozen;
  pausedRef.current = paused;

  // إعادة الضبط قبل الرسم عشان مفيش وميض بالوقت القديم.
  useLayoutEffect(() => {
    remRef.current = seconds;
    setRemaining(seconds);
    setRunning(false);
    setShaking(false);
  }, [resetKey, seconds]);

  // تشغيل/إيقاف تلقائي: يشتغل لما السؤال يتعرض بالكامل، ويقف وقت عرض الإجابة.
  // (الأزرار اليدوية لسه شغالة وتتغلّب لحد التغيير التالي في active)
  useEffect(() => {
    if (active) {
      if (remRef.current > 0) setRunning(true);
    } else {
      setRunning(false);
    }
  }, [active, resetKey, seconds]);

  useEffect(() => {
    if (!shaking) return undefined;
    playAlarm(SHAKE_MS / 1000);
    const t = setTimeout(() => setShaking(false), SHAKE_MS);
    return () => {
      clearTimeout(t);
      stopAlarm();
    };
  }, [shaking]);

  useEffect(() => {
    if (!running) return undefined;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      if (frozenRef.current || pausedRef.current) return;
      remRef.current = Math.max(0, remRef.current - dt * speedRef.current);
      setRemaining(remRef.current);
      if (remRef.current <= 0) {
        setRunning(false);
        setShaking(true); // اهتزاز بسيط لمدة ثانية لما العداد يوصل 0
      }
    }, 30); // خطوة صغيرة علشان الرقم يتغيّر مع الدقة
    return () => clearInterval(id);
  }, [running]);

  // دقات الساعة طول ما العد شغال فعلًا، وسرعتها مع سرعة المؤقت
  const ticking = running && !frozen && !paused && remaining > 0;
  useEffect(() => {
    setTicking(ticking, speed, remRef.current);
  }, [ticking, speed]);
  useEffect(() => () => setTicking(false), []);
  const secondsLeft = Math.ceil(remaining - 1e-3);
  useEffect(() => {
    setTickLevel(secondsLeft);
  }, [secondsLeft]);

  // الموسيقى توطى في آخر 5 ثواني
  const tense = (ticking && remaining <= 5) || shaking;
  useEffect(() => {
    duckMusic(tense);
  }, [tense]);
  useEffect(() => () => duckMusic(false), []);

  useImperativeHandle(ref, () => ({
    adjust(delta) {
      remRef.current = Math.max(0, remRef.current + delta);
      setRemaining(remRef.current);
    },
  }));

  const shown = Math.max(0, Math.ceil(remaining - 1e-6));
  const base = frozen ? GOLD : speed > 1 ? LIGHT_BLUE : speed < 1 ? LIGHT_PURPLE : WHITE;
  const redT = !frozen && remaining <= 5 ? Math.min(1, Math.max(0, (5 - remaining) / 5)) : 0;
  const color = rgb(mix(base, RED, redT));

  const reset = () => {
    remRef.current = seconds;
    setRemaining(seconds);
    setRunning(false);
    setShaking(false);
  };

  return (
    <div
      className={`question-timer ${shaking ? "shake" : ""}`}
      style={{ color, borderColor: color }}
    >
      {frozen ? (
        <span className="timer-corner" title="زونيا: المؤقت متوقف">⏳</span>
      ) : speed > 1 ? (
        <span className="timer-corner" title="المؤقت أسرع">↑</span>
      ) : speed < 1 ? (
        <span className="timer-corner" title="المؤقت أبطأ">↓</span>
      ) : null}
      <div className="timer-number">{formatTime(shown)}</div>
      <div className="timer-buttons">
        <button
          type="button"
          className="timer-btn"
          title={running ? "إيقاف" : "بدء"}
          aria-label={running ? "إيقاف" : "بدء"}
          disabled={!running && remaining <= 0}
          onClick={() => setRunning((r) => !r)}
        >
          <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
            {running ? <path d="M3 2h4v12H3zM9 2h4v12H9z" /> : <path d="M13 2v12L3 8z" />}
          </svg>
        </button>
        <button
          type="button"
          className="timer-btn"
          title="إعادة ضبط"
          aria-label="إعادة ضبط"
          onClick={reset}
        >
          <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
            <path d="M3 3h10v10H3z" />
          </svg>
        </button>
      </div>
    </div>
  );
});

export default QuestionTimer;
