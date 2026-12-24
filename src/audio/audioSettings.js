// إعدادات الصوت: عام + كل نوع لوحده، ومحفوظة في المتصفح.
const KEY = "lore_nerd_audio_v2";

export const CHANNELS = [
  { id: "master", label: "صوت البرنامج" },
  { id: "ticks", label: "دقات المؤقت" },
  { id: "music", label: "موسيقى الخلفية" },
  { id: "effects", label: "المؤثرات الصوتية" },
];

const listeners = new Set();
let settings = Object.fromEntries(CHANNELS.map((c) => [c.id, { volume: 50, muted: false }]));

try {
  const saved = JSON.parse(localStorage.getItem(KEY)) || {};
  for (const { id } of CHANNELS) settings[id] = { ...settings[id], ...saved[id] };
} catch {
  /* مفيش إعدادات محفوظة */
}

export const getAudioSettings = () => settings;

export function setChannel(id, patch) {
  settings = { ...settings, [id]: { ...settings[id], ...patch } };
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* التخزين مش متاح */
  }
  listeners.forEach((fn) => fn());
}

export function subscribeAudio(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** معامل التكبير لنوع صوت: 50% = المستوى الأساسي، و100% = ضعفه (لكل من العام والنوع). */
export function effectiveVolume(id) {
  const { master } = settings;
  const channel = settings[id];
  if (master.muted || channel.muted) return 0;
  return (master.volume / 50) * (channel.volume / 50);
}
