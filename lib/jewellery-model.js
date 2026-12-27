import * as T from "three";
import { smartOutline, distanceField, buildReliefField, profilePoint } from "./jewellery-profile.js";

// Build a subtle luminance bump & roughness canvas texture so stones gleam sharply
// while brushed metal/matte surfaces catch realistic studio highlights.
function buildDetailMaps(photo) {
  const w = photo.width, h = photo.height;
  const srcCtx = photo.getContext("2d");
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w; bumpCanvas.height = h;
  const bumpCtx = bumpCanvas.getContext("2d");
  const bumpImg = bumpCtx.createImageData(w, h);

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w; roughCanvas.height = h;
  const roughCtx = roughCanvas.getContext("2d");
  const roughImg = roughCtx.createImageData(w, h);

  for (let i = 0; i < w * h; i++) {
    const k = i * 4;
    const lum = Math.round(0.299 * src[k] + 0.587 * src[k + 1] + 0.114 * src[k + 2]);
    // Bright highlights = higher micro-relief & glossier (lower roughness)
    bumpImg.data[k] = bumpImg.data[k + 1] = bumpImg.data[k + 2] = lum;
    bumpImg.data[k + 3] = 255;
    const rough = Math.max(24, Math.min(220, Math.round(170 - lum * 0.56)));
    roughImg.data[k] = roughImg.data[k + 1] = roughImg.data[k + 2] = rough;
    roughImg.data[k + 3] = 255;
  }
  bumpCtx.putImageData(bumpImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  const bumpMap = new T.CanvasTexture(bumpCanvas);
  const roughnessMap = new T.CanvasTexture(roughCanvas);
  return { bumpMap, roughnessMap };
}

async function readView(frame, settings, signal) {
  const image = await createImageBitmap(frame.file);
  try {
    signal.throwIfAborted();
    const canvas = document.createElement("canvas");
    const scale = 320 / Math.max(image.width, image.height);
    const w = canvas.width = Math.max(1, Math.round(image.width * scale));
    const h = canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0, w, h);
    const raw = ctx.getImageData(0, 0, w, h).data;
    const shape = smartOutline(raw, w, h, settings.tolerance);
    const relief = buildReliefField(raw, shape.mask, w, h);

    const photo = document.createElement("canvas");
    const size = Math.min(1, 1024 / Math.max(image.width, image.height));
    photo.width = Math.max(1, Math.round(image.width * size));
    photo.height = Math.max(1, Math.round(image.height * size));
    photo.getContext("2d").drawImage(image, 0, 0, photo.width, photo.height);
    const map = new T.CanvasTexture(photo);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const { bumpMap, roughnessMap } = buildDetailMaps(photo);
    return { shape, relief, map, bumpMap, roughnessMap, w, h };
  } finally { image.close(); }
}

function textured(map, bumpMap, roughnessMap, isBack = false) {
  return new T.MeshPhysicalMaterial({
    map,
    bumpMap,
    bumpScale: 0.018,
    roughnessMap,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: isBack ? 0.34 : 0.48,
    color: isBack ? 0x808080 : 0x9c9c9c,
    roughness: 0.38,
    metalness: 0.32,
    clearcoat: 0.42,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.08
  });
}

// Average only along each contour. Never connect disconnected pieces or
// smooth across the gap between the inside and outside of a band.
function soften(positions, edges, passes = 12) {
  const sums = new Float32Array(positions.length), degree = new Uint8Array(positions.length / 3);
  for (const id of edges) degree[id]++;
  for (let pass = 0; pass < passes; pass++) {
    sums.fill(0);
    for (let k = 0; k < edges.length; k++) {
      const i = edges[k] * 3, j = edges[k ^ 1] * 3;
      for (let c = 0; c < 3; c++) sums[i + c] += positions[j + c];
    }
    for (let i = 0; i < degree.length; i++) if (degree[i]) {
      for (let c = 0; c < 3; c++) {
        const k = i * 3 + c;
        positions[k] += 0.5 * (sums[k] / degree[i] - positions[k]);
      }
    }
  }
}

export async function jewellery(frames, settings, signal) {
  const front = frames.find(f => f.id === settings.face) || frames[0];
  const back = frames.find(f => f.id === settings.rear && f !== front);
  const { shape, relief, w, h, map, bumpMap, roughnessMap } = await readView(front, settings, signal);
  let rear;
  try {
    if (back) rear = await readView(back, settings, signal);
    signal.throwIfAborted();
    const { left, top, width, height, mask } = shape;
    const span = Math.max(width, height), stride = w + 1;
    const distance = distanceField(mask, w, h);
    const reliefStrength = Math.max(0, Math.min(1, (settings.relief ?? 55) / 100));
    const depth = Math.max(0.03, settings.thickness / 100);

    const useMirror = !rear && settings.backMode !== "metal";
    const metal = new T.MeshStandardMaterial({
      color: settings.edgeColor,
      metalness: 0.96,
      roughness: 0.18,
      envMapIntensity: 1.55
    });
    const backMat = rear
      ? textured(rear.map, rear.bumpMap, rear.roughnessMap, true)
      : useMirror
        ? textured(map, bumpMap, roughnessMap, true)
        : new T.MeshPhysicalMaterial({
            color: settings.edgeColor,
            metalness: 0.95,
            roughness: 0.22,
            clearcoat: 0.35,
            clearcoatRoughness: 0.18,
            envMapIntensity: 1.4
          });
    const materials = [textured(map, bumpMap, roughnessMap, false), backMat, metal];

    const positions = [], uv = [], faces = [[], [], []], ids = new Int32Array((w + 1) * (h + 1)).fill(-1);
    function corner(i, j) {
      const k = j * stride + i;
      if (ids[k] >= 0) return ids[k];
      const id = ids[k] = positions.length / 3;
      const x = (i - left) / width, y = (j - top) / height;
      const neighbours = [(j - 1) * w + i - 1, (j - 1) * w + i, j * w + i - 1, j * w + i];
      const radius = neighbours.reduce((m, index) => Math.max(m, distance[index] || 0), 0);
      const d = Math.min(1, radius / (span * (settings.category === "necklace" ? 0.015 : 0.068)));
      const [mid, baseZ] = profilePoint(settings.category, 2 * x - 1, 1 - 2 * y, d, depth, settings.bend / 100);

      // Sculpted volumetric relief from smoothed photo luminance (stones, facets & thick metal pop outward)
      let lum = 0, hits = 0;
      for (const index of neighbours) {
        if (index >= 0 && index < relief.length && mask[index]) { lum += relief[index]; hits++; }
      }
      const sculpt = hits ? (lum / hits - 0.35) * reliefStrength * depth * 0.72 * Math.min(1, d * 2.2) : 0;
      const zFront = Math.max(depth * 0.12, baseZ + sculpt);
      const zBack = rear
        ? Math.max(depth * 0.12, baseZ + sculpt * 0.5)
        : useMirror
          ? Math.max(depth * 0.12, baseZ + sculpt * 0.72)
          : Math.max(depth * 0.08, baseZ * 0.88);

      const px = (2 * x - 1) * width / span, py = (1 - 2 * y) * height / span;
      positions.push(px, py, mid + zFront, px, py, mid - zBack);
      uv.push(i / w, 1 - j / h);
      if (rear) uv.push((rear.shape.left + (1 - x) * rear.shape.width) / rear.w, 1 - (rear.shape.top + y * rear.shape.height) / rear.h);
      else uv.push(i / w, 1 - j / h);
      return id;
    }

    const edges = [];
    function wall(a, b) {
      edges.push(a, b, a + 1, b + 1);
      faces[2].push(a, a + 1, b, b, a + 1, b + 1);
    }
    for (let y = top; y <= shape.bottom; y++) for (let x = left; x <= shape.right; x++) {
      const k = y * w + x;
      if (!mask[k]) continue;
      const a = corner(x, y), b = corner(x + 1, y), c = corner(x + 1, y + 1), d = corner(x, y + 1);
      faces[0].push(a, d, c, a, c, b);
      faces[1].push(a + 1, b + 1, c + 1, a + 1, c + 1, d + 1);
      if (!mask[k - w]) wall(b, a);
      if (!mask[k + w]) wall(d, c);
      if (!x || !mask[k - 1]) wall(a, d);
      if (x === w - 1 || !mask[k + 1]) wall(c, b);
    }

    soften(positions, edges, 12);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(faces.flat());
    let start = 0;
    for (const [index, group] of faces.entries()) {
      geometry.addGroup(start, group.length, index);
      start += group.length;
    }
    geometry.computeVertexNormals();
    soften(geometry.attributes.normal.array, edges, 10);
    geometry.normalizeNormals();

    return {
      mesh: new T.Mesh(geometry, materials),
      update() {},
      dispose() {
        bumpMap.dispose();
        roughnessMap.dispose();
        rear?.bumpMap?.dispose();
        rear?.roughnessMap?.dispose();
      }
    };
  } catch (error) {
    map.dispose(); bumpMap.dispose(); roughnessMap.dispose();
    rear?.map.dispose(); rear?.bumpMap?.dispose(); rear?.roughnessMap?.dispose();
    throw error;
  }
}
