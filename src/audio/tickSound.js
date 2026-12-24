// صوت دقات المؤقت بـ Web Audio: الـloop بيلف من غير الفجوة اللي <audio loop> بيعملها مع mp3.
import { effectiveVolume, subscribeAudio } from "./audioSettings.js";
const URL = `${import.meta.env.BASE_URL}assets/sounds/clock-ticking.mp3`;
const LOOP_SECONDS = 8; // النمط بيتكرر كل 8 ثواني بالظبط
const VOLUME = 0.06;
const MAX_VOLUME = 0.3; // مستوى آخر ثانية
const TENSION_SECONDS = 5;
const FADE_SECONDS = 0.5;

let ctx = null;
let buffer = null;
let source = null;
let wanted = false;
let rate = 1;
let volume = VOLUME;
let gain = null;
let userGain = null; // مستوى المستخدم من الإعدادات

// الحد الأقصى بيمنع التشويه لما المستخدم يعلّي الصوت على الآخر
function applyUserVolume() {
  if (userGain) userGain.gain.value = Math.min(effectiveVolume("ticks"), 0.95 / volume);
}
subscribeAudio(applyUserVolume);
let onset = 0.108; // مكان أول دقة أساسية في الملف
let tickAt = 0; // لحظة (performance.now) اللي رقم المؤقت هيتغيّر فيها

// رنين انتهاء المؤقت: بيشتغل مدة الاهتزاز بس
const ALARM_URL = `${import.meta.env.BASE_URL}assets/sounds/timer-alarm.mp3`;
const ALARM_SKIP = 0.116; // السكوت اللي في أول الملف
let alarmBuffer = null;
let alarm = null;

export function playAlarm(seconds) {
  stopAlarm();
  if (!ctx || !alarmBuffer) return;
  const g = ctx.createGain();
  const level = 0.9 * effectiveVolume("effects");
  const now = ctx.currentTime;
  g.gain.setValueAtTime(level, now);
  g.gain.setValueAtTime(level, now + seconds - 0.15);
  g.gain.linearRampToValueAtTime(0, now + seconds);
  alarm = ctx.createBufferSource();
  alarm.buffer = alarmBuffer;
  alarm.connect(g).connect(ctx.destination);
  alarm.start(now, ALARM_SKIP, seconds);
}

export function stopAlarm() {
  alarm?.stop();
  alarm = null;
}

function init() {
  if (ctx) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  ctx = new Ctx();
  userGain = ctx.createGain();
  applyUserVolume();
  userGain.connect(ctx.destination);
  fetch(ALARM_URL)
    .then((r) => r.arrayBuffer())
    .then((data) => new Promise((ok, fail) => ctx.decodeAudioData(data, ok, fail)))
    .then((decoded) => {
      alarmBuffer = decoded;
    })
    .catch((e) => console.warn("alarm sound failed", e));
  fetch(URL)
    .then((r) => r.arrayBuffer())
    .then((data) => new Promise((ok, fail) => ctx.decodeAudioData(data, ok, fail)))
    .then((decoded) => {
      buffer = decoded;
      // فك الـmp3 بيختلف سنّة بين المتصفحات، فبنقيس مكان الدقة من الملف نفسه
      const first = buffer.getChannelData(0).findIndex((x) => Math.abs(x) > 0.05);
      if (first >= 0) onset = first / buffer.sampleRate;
      sync();
    })
    .catch((e) => console.warn("tick sound failed", e));
}

function sync() {
  if (!wanted) {
    source?.stop();
    source = null;
    return;
  }
  if (!buffer) return;
  if (!source) {
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = Math.max(0, onset - 0.04);
    source.loopEnd = source.loopStart + LOOP_SECONDS;
    source.playbackRate.value = rate;
    gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + FADE_SECONDS);
    source.connect(gain).connect(userGain);
    // ثانية المؤقت = ثانية من الملف (السرعتين مربوطين)، فبنبدأ من مكان يخلي الدقة الجاية مع تغيّر الرقم
    const period = 1000 / rate;
    const left = ((((tickAt - performance.now()) % period) + period) % period) / 1000;
    source.start(0, onset + 1 - left * rate);
  }
}

// المتصفحات (وخصوصًا الموبايل) مبتشغلش صوت غير بعد لمسة من المستخدم
if (typeof window !== "undefined") {
  const unlock = () => {
    init();
    if (ctx && ctx.state !== "running") ctx.resume();
  };
  window.addEventListener("pointerdown", unlock, true);
  window.addEventListener("keydown", unlock, true);
}

// آخر 5 ثواني الصوت بيعلى درجة مع كل ثانية
const volumeFor = (remaining) => {
  const step = Math.min(TENSION_SECONDS, Math.max(0, TENSION_SECONDS + 1 - Math.ceil(remaining - 1e-3)));
  return VOLUME + ((MAX_VOLUME - VOLUME) * step) / TENSION_SECONDS;
};

export function setTickLevel(remaining) {
  const next = volumeFor(remaining);
  if (next === volume) return;
  volume = next;
  applyUserVolume();
  if (!source) return;
  const now = ctx.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.08);
}

/** remaining: الوقت الفاضل في المؤقت لحظة النداء (بالثواني). */
export function setTicking(on, speed = 1, remaining = 0) {
  // أي تغيير في السرعة أو التشغيل بيعيد ضبط التزامن
  source?.stop();
  source = null;
  wanted = on;
  rate = speed;
  volume = volumeFor(remaining);
  applyUserVolume();
  const toNext = remaining - Math.ceil(remaining - 1e-3) + 1; // (0, 1]
  tickAt = performance.now() + (toNext / speed) * 1000;
  if (on) init();
  if (ctx) sync();
}
