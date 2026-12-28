// Photo check for the 3D / 360 video maker. Pure function on RGBA pixels, so it runs
// in the browser and in tests. It scores how well one photo can drive an "estimated 3D"
// model and says, in plain words, what the seller can do to make it more accurate.
// It never changes the photo.

function median(values) {
  const a = Array.from(values).sort((x, y) => x - y);
  return a[a.length >> 1] ?? 0;
}

// data: RGBA pixels (w*h*4). shape: result of outline() (mask,left,right,top,bottom,coverage) or null.
// size: {width,height} of the original image.
export function assess(data, w, h, shape, size = { width: w, height: h }) {
  const tips = [];
  let score = 100;
  const cut = (points, tip) => { score -= points; if (tip) tips.push(tip); };

  // 1. Resolution of the original photo.
  const small = Math.min(size.width, size.height);
  if (small < 600) cut(25, "The photo is small (" + small + "px). Use the original photo, at least 1200px on the short side.");
  else if (small < 1000) cut(10, "A larger photo (1200px or more) gives sharper stones and edges.");

  // 2. Background: how flat and plain is the border?
  const border = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x > 1 && y > 1 && x < w - 2 && y < h - 2) continue;
    border.push(0.299 * data[4 * (y * w + x)] + 0.587 * data[4 * (y * w + x) + 1] + 0.114 * data[4 * (y * w + x) + 2]);
  }
  const mid = median(border);
  const spread = median(border.map((v) => Math.abs(v - mid)));
  const maxSpread = Math.max(...border.map((v) => Math.abs(v - mid)));
  const busy = spread > 10;
  if (spread > 10 || maxSpread > 70) cut(25, "The background is not plain. Shoot the piece on plain white or light grey, without folds, shadows or props.");
  else if (spread > 4 || maxSpread > 35) cut(10, "The background has soft shading. A plain white background cuts the outline more cleanly.");

  if (!shape) {
    cut(40, "The outline could not be found. Use a front photo on a plain background, or raise the background tolerance.");
    return finish(score, tips, { busy });
  }

  // 3. Size of the piece inside the frame.
  const cover = shape.coverage;
  if (cover < 0.06) cut(15, "The piece is very small in the frame. Move closer so it fills about half of the photo.");
  if (cover > 0.72) cut(10, "The piece fills the whole frame. Leave some space around it so nothing is cut off.");

  // 4. Cropped edges.
  const touches = shape.left <= 1 || shape.top <= 1 || shape.right >= w - 2 || shape.bottom >= h - 2;
  if (touches) cut(20, "Part of the piece touches the photo edge, so it is cropped. Retake with space on every side.");

  // 5. Contrast between piece and background (pale silver on white is the hard case).
  let inside = 0, count = 0;
  for (let i = 0; i < shape.mask.length; i += 3) {
    if (!shape.mask[i]) continue;
    inside += 0.299 * data[4 * i] + 0.587 * data[4 * i + 1] + 0.114 * data[4 * i + 2];
    count++;
  }
  const contrast = count ? Math.abs(inside / count - mid) : 0;
  if (contrast < 18) cut(12, "The piece is close in colour to the background. A slightly darker or lighter backdrop gives a clean outline.");

  // 6. Left/right symmetry. Strongly lopsided outlines usually mean a tilted photo.
  const width = shape.right - shape.left + 1, centre = (shape.left + shape.right) / 2;
  let both = 0, either = 0;
  for (let y = shape.top; y <= shape.bottom; y++) for (let dx = 1; dx <= width / 2; dx++) {
    const a = shape.mask[y * w + Math.round(centre - dx)], b = shape.mask[y * w + Math.round(centre + dx)];
    if (a && b) both++;
    if (a || b) either++;
  }
  const symmetry = either ? both / either : 0;
  if (["ring", "pendant", "necklace"].includes(shape.category) && symmetry < 0.5) cut(8, "The piece looks tilted or off-centre. Photograph it straight on, level with the camera.");

  return finish(score, tips, { busy, symmetry: +symmetry.toFixed(2), coverage: +cover.toFixed(2) });
}

function finish(score, tips, facts) {
  score = Math.max(0, Math.min(100, Math.round(score)));
  const level = score >= 80 ? "good" : score >= 55 ? "fair" : "poor";
  return { score, level, tips, facts };
}

// What the finished video really shows, in plain words, from the photos supplied.
export function accuracy({ photos = 1, hasBack = false, fullTurn = false } = {}) {
  if (fullTurn) return { front: "Photographed", sides: "Photographed", back: "Photographed", note: "Every angle comes from your photos." };
  return {
    front: "Photographed",
    sides: photos > 1 ? "Partly photographed, partly estimated" : "Estimated from the outline",
    back: hasBack ? "Photographed" : "Estimated, plain metal",
    note: hasBack ? "Add side photos for a more exact result." : "Add a photo of the back, or 8 or more photos around the piece, for a more exact result."
  };
}
