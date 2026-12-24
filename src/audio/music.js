// مشغّل موسيقى الخلفية: fade عند الدخول والخروج وعند لفة الـloop، وتوطية في آخر ثواني المؤقت.
import { effectiveVolume, subscribeAudio } from "./audioSettings.js";
import { loadAudio } from "../storage/audioStore.js";

const FADE = 1.2; // دخول وخروج
const LOOP_FADE = 1.5; // تداخل آخر الجزء مع أوله
const DUCKED = 0.3;

let ctx = null;
let userGain = null;
let duckGain = null;
let voice = null; // الأغنية الشغالة
let wanted = null;
let ducked = false;

const buffers = new Map(); // src -> Promise<AudioBuffer> (آخر أغنيتين بس علشان الذاكرة)

function load(src) {
  if (!buffers.has(src)) {
    buffers.set(
      src,
      loadAudio(src)
        .then((b) => b.arrayBuffer())
        .then((data) => new Promise((ok, fail) => ctx.decodeAudioData(data, ok, fail)))
    );
    if (buffers.size > 3) buffers.delete(buffers.keys().next().value);
  }
  return buffers.get(src);
}

function applyUserVolume() {
  if (!userGain) return;
  const base = voice ? voice.volume : 0.5;
  userGain.gain.value = Math.min(effectiveVolume("music"), 1 / Math.max(base, 0.01));
}
subscribeAudio(applyUserVolume);

function ramp(param, value, seconds) {
  const now = ctx.currentTime;
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(value, now + seconds);
}

function init() {
  if (ctx) return true;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return false;
  ctx = new Ctx();
  userGain = ctx.createGain();
  duckGain = ctx.createGain();
  duckGain.connect(userGain).connect(ctx.destination);
  return true;
}

function stopVoice() {
  const old = voice;
  if (!old) return;
  voice = null;
  clearTimeout(old.timer);
  ramp(old.gain.gain, 0, FADE);
  old.sources.forEach((s) => s.stop(ctx.currentTime + FADE));
}

function segment(v, buffer, start, length, when) {
  const fade = Math.min(LOOP_FADE, length / 3);
  const source = ctx.createBufferSource();
  const g = ctx.createGain();
  source.buffer = buffer;
  source.connect(g).connect(v.gain);
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(1, when + fade);
  g.gain.setValueAtTime(1, when + length - fade);
  g.gain.linearRampToValueAtTime(0, when + length);
  source.start(when, start, length);
  v.sources.add(source);
  source.onended = () => v.sources.delete(source);

  // اللفة الجاية بتتجهّز قبل معادها بشوية
  const next = when + length - fade;
  const prepare = () => {
    if (voice !== v) return;
    if (next - ctx.currentTime > 1) v.timer = setTimeout(prepare, (next - ctx.currentTime - 0.8) * 1000);
    else segment(v, buffer, start, length, Math.max(next, ctx.currentTime));
  };
  v.timer = setTimeout(prepare, Math.max(0, next - ctx.currentTime - 0.8) * 1000);
}

const keyOf = (t) => (t ? `${t.src}|${t.start}|${t.end}` : "");

/** track = { src, start, end, volume } أو null للسكوت. نفس الأغنية بتكمّل من غير ما تعيد. */
export function playMusic(track) {
  wanted = track;
  if (!track && !ctx) return;
  if (!init()) return;
  if (voice && voice.key === keyOf(track)) {
    voice.volume = track.volume / 100;
    ramp(voice.gain.gain, voice.volume, 0.1);
    applyUserVolume();
    return;
  }
  stopVoice();
  if (!track) return;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(duckGain);
  const v = { key: keyOf(track), gain, volume: track.volume / 100, sources: new Set(), timer: null };
  voice = v;
  applyUserVolume();
  load(track.src)
    .then((buffer) => {
      if (voice !== v || keyOf(wanted) !== v.key) return;
      const start = Math.min(Math.max(0, track.start || 0), Math.max(0, buffer.duration - 1));
      const end = Math.min(track.end || buffer.duration, buffer.duration);
      segment(v, buffer, start, Math.max(1, end - start), ctx.currentTime);
      ramp(v.gain.gain, v.volume, FADE);
    })
    .catch((e) => console.warn("music failed", e));
}

/** بيحمّل الأغنية ويفكها من بدري (من شاشة الإنترو) علشان تبدأ على طول. */
export function preloadMusic(track) {
  if (track && init()) load(track.src).catch(() => buffers.delete(track.src));
}

export function duckMusic(on) {
  if (on === ducked || !ctx) return;
  ducked = on;
  ramp(duckGain.gain, on ? DUCKED : 1, 0.4);
}

// الصوت مبيشتغلش في المتصفح غير بعد لمسة
if (typeof window !== "undefined") {
  const unlock = () => {
    if (init() && ctx.state !== "running") ctx.resume();
  };
  window.addEventListener("pointerdown", unlock, true);
  window.addEventListener("keydown", unlock, true);
}
