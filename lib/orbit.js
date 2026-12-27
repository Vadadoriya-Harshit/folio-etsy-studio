// Smooth periodic camera track with optional cinematic motion presets.
// The default ("classic") preset preserves the original trajectory exactly.

export const motionPresets = [
  { id: "classic", label: "Classic 360°", tip: "Balanced turntable orbit with gentle close-up." },
  { id: "hero", label: "Hero Reveal", tip: "Dramatic low-to-hero sweep that highlights the front face." },
  { id: "tilt", label: "Luxury Tilt", tip: "Graceful vertical arc showcasing crown, sides and depth." },
  { id: "macro", label: "Macro Glint", tip: "Close inspection pass that pulls back to the full piece." },
  { id: "float", label: "Gentle Float", tip: "Weightless showcase hover with calm continuous spin." }
];

export function track(phase, settings) {
  const theta = phase * 2 * Math.PI;
  const strength = settings.cinematic ? settings.travel / 100 : 0;
  const preset = settings.preset || "classic";
  const rise = (1 - Math.cos(theta * 2)) * 0.5;
  const close = (1 - Math.cos(theta)) * 0.5;
  const swell = (1 - Math.cos(theta * 3)) * 0.5;

  if (preset === "hero") {
    return {
      angle: theta - 0.44 * strength * Math.sin(theta),
      pitch: (settings.elevation + strength * (-4 + rise * 18)) * Math.PI / 180,
      distance: 4.65 - strength * (0.55 + close * 0.85),
      focus: strength * (settings.focus * 0.01) * close,
      zoom: 1 + strength * 0.3 * close,
      bob: 0
    };
  }
  if (preset === "tilt") {
    return {
      angle: theta - 0.25 * strength * Math.sin(theta),
      pitch: (settings.elevation + strength * Math.sin(theta) * 20) * Math.PI / 180,
      distance: 4.5 - strength * (0.28 + rise * 0.52),
      focus: strength * (settings.focus * 0.01) * rise,
      zoom: 1 + strength * 0.18 * rise,
      bob: 0
    };
  }
  if (preset === "macro") {
    return {
      angle: theta - 0.42 * strength * Math.sin(theta),
      pitch: (settings.elevation + strength * (close * 10 - 2)) * Math.PI / 180,
      distance: 4.5 - strength * (0.3 + close * 1.15),
      focus: strength * (settings.focus * 0.01 + 0.06) * close,
      zoom: 1 + strength * 0.38 * close,
      bob: 0
    };
  }
  if (preset === "float") {
    return {
      angle: theta,
      pitch: (settings.elevation + strength * Math.sin(theta) * 6) * Math.PI / 180,
      distance: 4.45 - strength * 0.22 * close,
      focus: strength * settings.focus * 0.008 * close,
      zoom: 1 + strength * 0.1 * swell,
      bob: strength * 0.055 * Math.sin(theta * 2)
    };
  }

  // Default "classic" trajectory (preserved verbatim for continuity & tests).
  return {
    angle: theta - 0.38 * strength * Math.sin(theta),
    pitch: (settings.elevation + strength * (rise * 12 - 3)) * Math.PI / 180,
    distance: 4.55 - strength * (0.45 + close * 0.71),
    focus: strength * settings.focus * 0.01 * close,
    zoom: 1 + strength * 0.24 * close
  };
}
