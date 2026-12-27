// Procedural royalty-free studio music synthesizer.
// Pure DSP in renderMusicSamples (Node-testable) + Web Audio AudioBuffer helper for browser preview & MP4/WebM export.

export const musicTracks = [
  { id: "none", label: "Silent", mood: "No audio", bpm: 0, accent: "#8c939b" },
  { id: "luxury", label: "Luxury Atelier", mood: "Warm piano & soft pad", bpm: 84, accent: "#d4a853" },
  { id: "sparkle", label: "Crystal Shimmer", mood: "Airy chimes & glass pad", bpm: 96, accent: "#7db9e8" },
  { id: "modern", label: "Modern Pulse", mood: "Clean boutique beat & chords", bpm: 108, accent: "#47b881" },
  { id: "calm", label: "Velvet Minimal", mood: "Deep ambient editorial swell", bpm: 68, accent: "#9e8ec4" },
  { id: "royal", label: "Rose Gold Elegance", mood: "Romantic harp & strings", bpm: 78, accent: "#e0919c" }
];

export const musicMap = Object.fromEntries(musicTracks.map(t => [t.id, t]));

const midi = n => 440 * Math.pow(2, (n - 69) / 12);

// Curated chord progressions (MIDI note numbers) per mood.
const progressions = {
  luxury: [
    [53, 57, 60, 64, 67], // Fmaj9
    [50, 57, 60, 64, 69], // Dm9
    [48, 55, 59, 62, 67], // Cmaj9
    [46, 53, 57, 62, 65]  // Bbmaj7
  ],
  sparkle: [
    [60, 64, 67, 71, 74], // Cmaj9
    [57, 60, 64, 67, 71], // Am9
    [53, 57, 60, 64, 69], // Fmaj9
    [55, 59, 62, 67, 71]  // Gmaj7
  ],
  modern: [
    [52, 55, 59, 62, 66], // Em9
    [48, 55, 59, 62, 67], // Cmaj9
    [50, 54, 57, 62, 66], // Dadd9
    [47, 54, 57, 62, 66]  // Bm7add11
  ],
  calm: [
    [45, 52, 57, 60, 64], // Am9 open
    [41, 48, 53, 57, 60], // Fmaj7
    [43, 50, 55, 59, 62], // G6
    [48, 55, 60, 64, 67]  // Cadd9
  ],
  royal: [
    [51, 55, 58, 62, 65], // Ebmaj9
    [48, 55, 58, 62, 67], // Cm9
    [44, 51, 55, 60, 63], // Abmaj7
    [46, 53, 58, 62, 65]  // Bbadd9
  ]
};

// Deterministic hash for subtle shimmer / brushed percussion texture.
function noise(i) {
  let x = (i ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 0x80000000 - 1;
}

function softLimit(x) {
  return Math.tanh(x * 1.15) * 0.92;
}

// Pure JS stereo renderer. Deterministic and works identically in Node tests and browsers.
export function renderMusicSamples(trackId, seconds, sampleRate = 48000, volume = 0.65, fade = true) {
  const safeSeconds = Math.max(0.5, Math.min(30, Number(seconds) || 6));
  const rate = Math.max(8000, Math.round(sampleRate));
  const length = Math.round(safeSeconds * rate);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const vol = Math.max(0, Math.min(1, Number(volume) || 0));

  if (!trackId || trackId === "none" || !progressions[trackId] || vol <= 0) {
    return { left, right, sampleRate: rate, duration: safeSeconds };
  }

  const meta = musicMap[trackId];
  const chords = progressions[trackId];
  const beatDur = 60 / meta.bpm;
  const barDur = beatDur * 4;
  const fadeInLen = fade ? Math.min(Math.round(rate * 0.28), Math.floor(length * 0.2)) : Math.round(rate * 0.02);
  const fadeOutLen = fade ? Math.min(Math.round(rate * 0.45), Math.floor(length * 0.25)) : Math.round(rate * 0.03);

  const addTone = (startTime, dur, freq, amp, pan, voice) => {
    const start = Math.max(0, Math.floor(startTime * rate));
    const end = Math.min(length, Math.ceil((startTime + dur) * rate));
    if (start >= end) return;
    const invRate = 1 / rate;
    const gL = Math.cos((pan + 1) * 0.25 * Math.PI) * amp;
    const gR = Math.sin((pan + 1) * 0.25 * Math.PI) * amp;
    const tau = Math.PI * 2 * freq;
    const attack = voice === "pad" ? 0.55 : voice === "harp" ? 0.012 : voice === "bell" ? 0.008 : voice === "bass" ? 0.03 : 0.018;
    const release = voice === "pad" ? 0.7 : 0.08;
    const decay = voice === "bell" ? 2.6 : voice === "harp" ? 3.1 : voice === "piano" ? 2.2 : voice === "bass" ? 2.8 : 0.25;

    for (let i = start; i < end; i++) {
      const t = (i - start) * invRate;
      const rem = dur - t;
      let env;
      if (voice === "pad") {
        const a = Math.min(1, t / attack);
        const r = Math.min(1, rem / release);
        env = a * a * r * r * (0.85 + 0.15 * Math.sin(t * 2.1));
      } else {
        const a = t < attack ? t / attack : 1;
        const r = rem < release ? Math.max(0, rem / release) : 1;
        env = a * Math.exp(-t * decay) * r;
      }
      let s;
      if (voice === "pad") {
        // Warm detuned triad-style sine chorus
        s = 0.55 * Math.sin(tau * t)
          + 0.26 * Math.sin(tau * 1.003 * t)
          + 0.19 * Math.sin(tau * 0.997 * t + 0.8);
      } else if (voice === "bell") {
        s = 0.65 * Math.sin(tau * t)
          + 0.24 * Math.sin(tau * 2 * t) * Math.exp(-t * 4.5)
          + 0.11 * Math.sin(tau * 3 * t) * Math.exp(-t * 7);
      } else if (voice === "harp") {
        s = 0.62 * Math.sin(tau * t)
          + 0.28 * Math.sin(tau * 2 * t) * Math.exp(-t * 2.4)
          + 0.1 * Math.sin(tau * 3 * t) * Math.exp(-t * 5);
      } else if (voice === "bass") {
        s = 0.8 * Math.sin(tau * t) + 0.2 * Math.sin(tau * 2 * t) * Math.exp(-t * 3.5);
      } else {
        // Soft warm Rhodes/piano tone
        s = 0.68 * Math.sin(tau * t)
          + 0.22 * Math.sin(tau * 2 * t) * Math.exp(-t * 3.2)
          + 0.08 * Math.sin(tau * 3 * t) * Math.exp(-t * 6)
          + 0.02 * Math.sin(tau * 4 * t) * Math.exp(-t * 9);
      }
      const val = s * env;
      left[i] += val * gL;
      right[i] += val * gR;
    }
  };

  const addTick = (startTime, amp, pan, tone) => {
    const dur = tone === "kick" ? 0.19 : 0.055;
    const start = Math.max(0, Math.floor(startTime * rate));
    const end = Math.min(length, Math.ceil((startTime + dur) * rate));
    const invRate = 1 / rate;
    const gL = Math.cos((pan + 1) * 0.25 * Math.PI) * amp;
    const gR = Math.sin((pan + 1) * 0.25 * Math.PI) * amp;
    let prev = 0;
    for (let i = start; i < end; i++) {
      const t = (i - start) * invRate;
      let val;
      if (tone === "kick") {
        const f = 52 + 88 * Math.exp(-t * 26);
        val = Math.sin(Math.PI * 2 * f * t) * Math.exp(-t * 17);
      } else {
        const raw = noise(i);
        const hp = raw - prev * 0.72;
        prev = raw;
        val = hp * Math.exp(-t * 65);
      }
      left[i] += val * gL;
      right[i] += val * gR;
    }
  };

  const totalBars = Math.ceil(safeSeconds / barDur);
  for (let bar = 0; bar < totalBars; bar++) {
    const chord = chords[bar % chords.length];
    const barStart = bar * barDur;
    const barLen = Math.min(barDur + 0.55, safeSeconds - barStart + 0.35);

    // 1. Lush harmonic pad foundation
    const padGain = trackId === "calm" ? 0.14 : trackId === "modern" ? 0.075 : 0.1;
    chord.slice(0, 4).forEach((note, idx) => {
      const pan = ((idx / 3) * 2 - 1) * 0.55;
      addTone(barStart, barLen, midi(note), padGain, pan, "pad");
    });

    // 2. Warm sub bass root
    if (trackId !== "sparkle") {
      const bassNote = chord[0] - 12;
      if (trackId === "modern") {
        for (let b = 0; b < 4; b++) {
          const bt = barStart + b * beatDur;
          if (bt < safeSeconds) addTone(bt, beatDur * 0.85, midi(bassNote), 0.16, 0, "bass");
        }
      } else {
        addTone(barStart, barDur * 0.96, midi(bassNote), trackId === "calm" ? 0.14 : 0.12, 0, "bass");
      }
    }

    // 3. Signature melodic arpeggio per mood
    if (trackId === "luxury") {
      const order = [0, 2, 1, 3, 4, 2, 3, 1];
      order.forEach((step, s) => {
        const at = barStart + s * (beatDur * 0.5);
        if (at >= safeSeconds) return;
        const octave = s % 4 === 0 ? 12 : 0;
        addTone(at, beatDur * 2.1, midi(chord[step % chord.length] + octave), 0.115, ((s % 4) - 1.5) * 0.3, "piano");
      });
    } else if (trackId === "sparkle") {
      const order = [0, 3, 2, 4, 1, 3, 4, 2];
      order.forEach((step, s) => {
        const at = barStart + s * (beatDur * 0.5);
        if (at >= safeSeconds) return;
        const octave = s % 2 === 1 ? 24 : 12;
        addTone(at, beatDur * 1.9, midi(chord[step % chord.length] + octave), 0.088, Math.sin(s * 1.7) * 0.65, "bell");
      });
    } else if (trackId === "modern") {
      for (let b = 0; b < 4; b++) {
        const bt = barStart + b * beatDur;
        if (bt >= safeSeconds) continue;
        addTick(bt, b % 2 === 0 ? 0.16 : 0.11, 0, "kick");
        addTick(bt + beatDur * 0.5, 0.052, (b % 2 ? 0.35 : -0.35), "hat");
        // Clean plucked chord stab on off-beats
        if (b === 1 || b === 3) {
          chord.slice(1, 4).forEach((note, idx) => {
            addTone(bt + beatDur * 0.5, beatDur * 0.9, midi(note + 12), 0.068, (idx - 1) * 0.4, "piano");
          });
        }
      }
      addTone(barStart + beatDur * 0.75, beatDur * 1.2, midi(chord[4] + 12), 0.08, 0.35, "bell");
    } else if (trackId === "calm") {
      addTone(barStart + beatDur * 0.5, beatDur * 3.5, midi(chord[3] + 12), 0.085, -0.35, "bell");
      addTone(barStart + beatDur * 2.25, beatDur * 2.8, midi(chord[4] + 12), 0.075, 0.4, "bell");
    } else if (trackId === "royal") {
      const descending = [4, 3, 2, 1, 0, 2, 3, 4];
      descending.forEach((step, s) => {
        const at = barStart + s * (beatDur * 0.5);
        if (at >= safeSeconds) return;
        addTone(at, beatDur * 2.2, midi(chord[step] + 12), 0.105, ((s / 7) * 2 - 1) * 0.55, "harp");
      });
    }
  }

  // Lush stereo ping-pong delay shimmer (adds depth without washing out attacks).
  const delayL = Math.round(rate * (trackId === "modern" ? beatDur * 0.75 : 0.29));
  const delayR = Math.round(rate * (trackId === "modern" ? beatDur * 0.5 : 0.41));
  const wet = trackId === "modern" ? 0.22 : trackId === "calm" ? 0.38 : 0.31;
  const fb = trackId === "calm" ? 0.42 : 0.32;
  const echoL = new Float32Array(length);
  const echoR = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const srcL = i >= delayL ? left[i - delayL] + echoR[i - delayL] * fb : 0;
    const srcR = i >= delayR ? right[i - delayR] + echoL[i - delayR] * fb : 0;
    echoL[i] = srcL;
    echoR[i] = srcR;
  }

  // Master warmth low-pass smoothing + fade envelopes + limiter.
  let lpL = 0, lpR = 0;
  const alpha = trackId === "sparkle" ? 0.45 : trackId === "calm" ? 0.24 : 0.36;
  for (let i = 0; i < length; i++) {
    let f = 1;
    if (fadeInLen > 0 && i < fadeInLen) {
      f = 0.5 - 0.5 * Math.cos((i / fadeInLen) * Math.PI);
    } else if (fadeOutLen > 0 && i >= length - fadeOutLen) {
      const p = (length - 1 - i) / fadeOutLen;
      f = 0.5 - 0.5 * Math.cos(p * Math.PI);
    }
    const rawL = (left[i] + echoL[i] * wet) * vol;
    const rawR = (right[i] + echoR[i] * wet) * vol;
    lpL += (rawL - lpL) * alpha;
    lpR += (rawR - lpR) * alpha;
    left[i] = softLimit(lpL * f);
    right[i] = softLimit(lpR * f);
  }

  return { left, right, sampleRate: rate, duration: safeSeconds };
}

// Browser helper: build a real Web Audio AudioBuffer ready for playback or Mediabunny AudioBufferSource.
export function buildAudioBuffer(trackId, seconds, volume = 0.65, fade = true, sampleRate = 48000) {
  const { left, right } = renderMusicSamples(trackId, seconds, sampleRate, volume, fade);
  const buffer = new AudioBuffer({ length: left.length, numberOfChannels: 2, sampleRate });
  buffer.copyToChannel(left, 0);
  buffer.copyToChannel(right, 1);
  return buffer;
}

// Browser helper: decode & trim a user-uploaded audio file (MP3/WAV/M4A/OGG) to match the video length.
export async function buildCustomAudioBuffer(file, seconds, volume = 0.75, fade = true, sampleRate = 48000) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) throw Error("Web Audio is not supported in this browser.");
  const temp = new Ctx({ sampleRate });
  try {
    const raw = await temp.decodeAudioData(await file.arrayBuffer());
    const length = Math.max(1, Math.round(seconds * raw.sampleRate));
    const out = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: raw.sampleRate });
    const fadeIn = fade ? Math.min(Math.round(raw.sampleRate * 0.25), Math.floor(length * 0.2)) : 0;
    const fadeOut = fade ? Math.min(Math.round(raw.sampleRate * 0.5), Math.floor(length * 0.25)) : 0;
    const vol = Math.max(0, Math.min(1, Number(volume) || 0));
    const ch0 = raw.getChannelData(0);
    const ch1 = raw.numberOfChannels > 1 ? raw.getChannelData(1) : ch0;
    const dstL = out.getChannelData(0);
    const dstR = out.getChannelData(1);
    for (let i = 0; i < length; i++) {
      const idx = i % raw.length;
      let f = 1;
      if (fadeIn > 0 && i < fadeIn) f = 0.5 - 0.5 * Math.cos((i / fadeIn) * Math.PI);
      else if (fadeOut > 0 && i >= length - fadeOut) {
        const p = (length - 1 - i) / fadeOut;
        f = 0.5 - 0.5 * Math.cos(p * Math.PI);
      }
      dstL[i] = Math.max(-0.98, Math.min(0.98, ch0[idx] * vol * f));
      dstR[i] = Math.max(-0.98, Math.min(0.98, ch1[idx] * vol * f));
    }
    return out;
  } finally {
    temp.close().catch(() => {});
  }
}
