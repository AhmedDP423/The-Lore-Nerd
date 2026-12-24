import React, { useEffect, useRef, useState } from "react";
import { useGame } from "../../context/GameContext.jsx";
import { trackOf, libraryOf, allAudioIds } from "../../audio/tracks.js";
import { saveAudio, loadAudio, removeAudio } from "../../storage/audioStore.js";
import { RUNETERRA_ID } from "../../data/regions.js";

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** خانة موسيقى الخلفية: رفع، تشغيل، مستوى الصوت، وتحديد الجزء اللي هيتكرر. */
export default function RegionMusic({ region }) {
  const { state, actions } = useGame();
  const track = trackOf(state, region.id);
  const [url, setUrl] = useState(null);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const audio = useRef(null);

  useEffect(() => {
    let objectUrl = null;
    let cancelled = false;
    setUrl(null);
    setDuration(0);
    if (track) {
      loadAudio(track.src)
        .then((blob) => {
          if (cancelled) return;
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        })
        .catch(() => !cancelled && setError("ملف الأغنية مش موجود"));
    }
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [track?.src]);

  useEffect(() => {
    if (audio.current && track) audio.current.volume = track.volume / 100;
  }, [track?.volume, url]);

  const set = (music) => actions.setRegionAsset(region.id, "music", music);
  const patch = (p) => set({ ...track, ...p });
  const end = track?.end ?? duration;

  // الملف بيتمسح بس لو مفيش منطقة تانية بتستخدمه
  const release = (src) => {
    const used = allAudioIds(state).some((id) => id !== region.id && trackOf(state, id)?.src === src);
    if (!used) removeAudio(src);
  };

  const replace = (music) => {
    if (track && track.src !== music?.src) release(track.src);
    setError("");
    set(music);
  };

  const upload = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const src = await saveAudio(file);
      replace({ src, name: file.name.replace(/\.[^.]+$/, ""), start: 0, end: null, volume: 50 });
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  // المعاينة بتلف على الجزء المحدد بس
  const onTime = () => {
    const a = audio.current;
    if (!a.paused && (a.currentTime >= end || a.currentTime < (track.start || 0) - 0.3)) a.currentTime = track.start || 0;
  };

  const library = libraryOf(state).filter((t) => t.src !== track?.src);

  return (
    <div className="panel stack" style={{ padding: 18 }}>
      <span className="field-label">موسيقى الخلفية</span>
      {region.id === RUNETERRA_ID && <span className="field-hint">دي نفسها موسيقى الخريطة، وأي تغيير هنا بيغيّرها.</span>}

      <div className="row" style={{ flexWrap: "wrap" }}>
        <label className="btn btn-secondary">
          {busy ? "جاري الرفع..." : track ? "🎵 تغيير الأغنية" : "🎵 إضافة أغنية الخلفية"}
          <input type="file" accept="audio/*" hidden disabled={busy} onChange={upload} />
        </label>
        {library.length > 0 && (
          <select
            className="field-input"
            style={{ width: "auto", maxWidth: "100%" }}
            value=""
            onChange={(e) => {
              const picked = library.find((t) => t.src === e.target.value);
              if (picked) replace({ ...picked, start: 0, end: null, volume: 50 });
            }}
          >
            <option value="">أو اختار أغنية مرفوعة...</option>
            {library.map((t) => (
              <option key={t.src} value={t.src}>
                {t.name}
              </option>
            ))}
          </select>
        )}
        {track && (
          <button className="btn btn-danger" onClick={() => replace(null)}>
            🗑 حذف
          </button>
        )}
      </div>
      <span className="field-hint">أقصى حجم 10 ميجا.</span>
      {error && <span style={{ color: "var(--negative)" }}>{error}</span>}

      {track && url && (
        <div className="stack">
          <strong dir="auto">{track.name}</strong>
          <audio
            ref={audio}
            src={url}
            controls
            style={{ width: "100%" }}
            onLoadedMetadata={(e) => setDuration(e.target.duration)}
            onTimeUpdate={onTime}
          />
          <label className="field-label">مستوى الصوت: {track.volume}%</label>
          <input style={{ accentColor: "var(--accent-gold)" }} type="range" min="0" max="100" value={track.volume} onChange={(e) => patch({ volume: Number(e.target.value) })} />

          {[
            ["start", "بداية الجزء", track.start || 0, (v) => patch({ start: Math.max(0, Math.min(v, end - 2)) })],
            ["end", "نهاية الجزء", end, (v) => patch({ end: Math.min(duration, Math.max(v, (track.start || 0) + 2)) })],
          ].map(([key, label, value, change]) => (
            <div key={key} className="stack" style={{ gap: 4 }}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="field-label">
                  {label}: {clock(value)}
                </span>
                <button className="btn btn-secondary" onClick={() => change(Math.floor(audio.current.currentTime))}>
                  من موضع التشغيل
                </button>
              </div>
              <input dir="ltr" style={{ direction: "ltr", accentColor: "var(--accent-gold)" }} type="range" min="0" max={Math.floor(duration)} value={Math.floor(value)} onChange={(e) => change(Number(e.target.value))} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
