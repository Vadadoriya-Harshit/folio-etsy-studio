import * as T from "three";
import { ringFit, ringFallbackFit } from "./ring-fit.js";

// A specific editable layout for step-cut rings with paired marquise clusters.
// Image coordinates supply the face textures. Depth and hidden surfaces are estimates.
export async function cluster(frames, settings, signal) {
  const fit = ringFit(frames) || ringFallbackFit(frames, settings.face);
  if (!fit) throw Error("profile");
  const f = fit.front;
  const source = await createImageBitmap(frames[f.index].file);
  if (signal.aborted) { source.close(); throw Error("cancelled"); }
  const root = new T.Group();
  const width = fit.width * settings.headSize / 100, length = fit.length * settings.headSize / 100;
  const band = fit.shank * settings.bandSize / 100;
  function texture(dx, dy, w, h, rotation = 0) {
    const canvas = document.createElement("canvas");
    const size = 512;
    canvas.width = size;
    canvas.height = Math.max(1, Math.round(size * h / w));
    const ctx = canvas.getContext("2d");
    const unit = source.width * f.w;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(size / (w * unit), size / (w * unit));
    ctx.rotate(-rotation);
    ctx.drawImage(source, -f.x * source.width - dx * unit, -f.y * source.height - dy * unit);
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }
  const metalColor = settings.edgeColor || "#ffce93";
  const gold = new T.MeshStandardMaterial({ color: metalColor, metalness: 0.94, roughness: 0.19, envMapIntensity: 1.38 });
  function add(parent, geo, mat, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  const hoop = add(root, new T.TorusGeometry(1, band * 0.84, 40, 160), gold);
  hoop.scale.z = 1.29;
  // Successive clipped rectangular contours form the basket, girdle and crown.
  function octagon(w, h, cut) {
    const x = w / 2, z = h / 2, c = cut * w;
    return [[-x + c, -z], [x - c, -z], [x, -z + c], [x, z - c], [x - c, z], [-x + c, z], [-x, z - c], [-x, -z + c]];
  }
  function facets(outline, rows, mat, parent, cap = true) {
    const coords = [], uv = [];
    const push = ([x, z], row) => {
      coords.push(x * row[0], row[1], z * row[0]);
      uv.push(0.5 + x * row[0], 0.5 - z * row[0]);
    };
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i], b = outline[(i + 1) % outline.length];
      for (let j = 1; j < rows.length; j++) {
        const prev = rows[j - 1], next = rows[j];
        push(a, prev); push(a, next); push(b, next);
        push(a, prev); push(b, next); push(b, prev);
      }
      if (cap) {
        push(a, rows.at(-1)); push([0, 0], rows.at(-1)); push(b, rows.at(-1));
        push(a, rows[0]); push(b, rows[0]); push([0, 0], rows[0]);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(coords, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    mat.side = T.DoubleSide;
    return add(parent, geo, mat);
  }
  const head = new T.Group();
  root.add(head);
  head.position.y = 1 + band * 0.45;
  head.scale.set(width, width, length);
  const outline = octagon(1, 1, 0.115);
  facets(outline, [[0.87, -0.065], [0.96, 0.17], [0.99, 0.235], [0.99, 0.265]], gold, head);
  const table = texture(0, 0, 1, f.aspect);
  const gem = new T.MeshPhysicalMaterial({
    map: table, emissiveMap: table, emissive: 0xffffff,
    color: 0x8d9ca0, emissiveIntensity: 0.50, roughness: 0.11, metalness: 0.22,
    clearcoat: 0.65, clearcoatRoughness: 0.08, envMapIntensity: 0.72
  });
  facets(outline, [[0.982, 0.258], [1, 0.30], [0.946, 0.37], [0.81, 0.453], [0.68, 0.49]], gem, head);
  function pin(group, x, y, z, rad, height) {
    const peg = add(group, new T.CylinderGeometry(rad, rad * 0.86, height, 16), gold, x, y - height / 2, z);
    add(group, new T.SphereGeometry(rad, 16, 10), gold, x, y, z);
    return peg;
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 0.455, z = sz * 0.459;
    pin(head, x, 0.39, z, 0.048, 0.4);
    const tip = add(head, new T.ConeGeometry(0.058, 0.19, 24), gold, x - sx * 0.048, 0.425, z - sz * 0.044);
    tip.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(-sx, 0.65, -sz).normalize());
  }

  function accent(x, z, r, elongation, rotation, offsetX, offsetY, shoulder = false) {
    const group = new T.Group();
    root.add(group);
    const arc = Math.asin(Math.min(0.95, Math.abs(x)));
    group.position.set(x, Math.cos(arc) + band * 0.65 + (shoulder ? 0.03 : 0.115), z);
    group.rotation.z = -Math.sign(x) * arc * 0.64;
    const mount = new T.Group();
    group.add(mount);
    mount.rotation.y = -rotation;
    mount.scale.set(2 * r, 2 * r, 2 * r * elongation);
    // Mount the gallery on curved supports spanning the shank and setting.
    if (!shoulder) {
      const a = new T.Vector3(Math.sign(x) * width * 0.424, 1 + band * 0.72, z * 0.98);
      const b = new T.Vector3(x, group.position.y - r * 0.75, z);
      const c = new T.Vector3(x * 0.95, Math.sqrt(1 - x * x) + band * 0.32, z * 0.55);
      const rail = new T.CatmullRomCurve3([a, b, c]);
      add(root, new T.TubeGeometry(rail, 14, 0.04, 10, false), gold);
    }
    const points = [];
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      points.push([0.5 * Math.cos(a) * (elongation > 1 ? 0.78 + 0.22 * Math.abs(Math.cos(a)) : 1), 0.5 * Math.sin(a)]);
    }
    facets(points, [[0.74, -(shoulder ? 0.65 : 0.68)], [1.06, 0.04], [1.09, 0.13]], gold, mount);
    const face = texture(offsetX, offsetY, 2 * r / width, 2 * r * elongation / width, rotation);
    const white = new T.MeshStandardMaterial({
      map: face, emissiveMap: face, emissive: 0xffffff,
      color: 0x9b9c9d, emissiveIntensity: 0.40, metalness: 0.35, roughness: 0.13, envMapIntensity: 0.65
    });
    facets(points, [[1, 0.13], [0.95, 0.19], [0.61, 0.35]], white, mount);
    if (!shoulder) for (let i = 0; i < 3; i++) {
      const a = i * 2 * Math.PI / 3;
      pin(mount, 0.48 * Math.sin(a), 0.23, 0.48 * Math.cos(a), 0.072, 0.46);
    }
  }
  for (const s of [-1, 1]) {
    const side = (x, z, r, e = 1, theta = 0, shoulder = false) => accent(x * width * s, z * width, r * width, e, theta * s, s * x, z, shoulder);
    side(0.765, 0, 0.125);
    for (const t of [-1, 1]) {
      side(0.635, 0.323 * t, 0.121, 1.64, -0.46 * t);
      side(0.572, 0.567 * t, 0.071);
      side(0.819, 0.212 * t, 0.071);
    }
    side(0.962, 0, 0.083, 1, 0, true);
    side(1.095, 0, 0.063, 1, 0, true);
  }
  source.close();
  return { mesh: root, cluster: true, update() {}, dispose() {} };
}
