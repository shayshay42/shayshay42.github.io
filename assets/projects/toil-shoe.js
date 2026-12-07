import * as THREE from '../vendor/three.module.js';

// Heel to toe: longitudinal position, half-width, sole bottom, sole seam, upper height.
const sections = [
  [-1.99, 0, -.09, -.09, 0], [-1.95, .24, -.30, .03, .28],
  [-1.78, .40, -.53, .035, .71], [-1.57, .46, -.64, .025, .90],
  [-1.32, .46, -.70, -.015, .85], [-1.08, .45, -.73, -.06, .75],
  [-.84, .42, -.71, -.09, .71], [-.60, .415, -.69, -.13, .83],
  [-.36, .44, -.70, -.16, .96], [-.11, .49, -.71, -.18, .90],
  [.16, .54, -.72, -.20, .76], [.42, .58, -.73, -.22, .63],
  [.70, .60, -.70, -.235, .51], [.98, .59, -.65, -.22, .41],
  [1.26, .55, -.57, -.19, .33], [1.52, .48, -.44, -.13, .25],
  [1.76, .35, -.27, -.06, .18], [1.90, .18, -.14, .005, .095],
  [1.95, 0, .02, .02, 0],
];

function surface(parent, name, material, rows, cols, point) {
  const positions = [], uv = [], indices = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= cols; j++) {
      const u = i / rows, v = j / cols;
      point(u, v).toArray(positions, positions.length);
      uv.push(u, v);
      if (i < rows && j < cols) {
        const a = i * (cols + 1) + j, b = a + cols + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function knitTexture() {
  const tile = document.createElement('canvas');
  tile.width = 64; tile.height = 64;
  const ctx = tile.getContext('2d');
  ctx.fillStyle = '#eceef2'; ctx.fillRect(0, 0, 64, 64);
  // Paired angled loops, staggered by half a stitch on alternate rows.
  for (let y = -1; y < 5; y++) {
    for (let x = -1; x < 5; x++) {
      const px = x * 16 + (y % 2 ? 8 : 0), py = y * 16;
      ctx.fillStyle = '#aab0bb';
      ctx.beginPath(); ctx.ellipse(px + 6, py + 7, 2.3, 4.7, -.28, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = '#fdfdfc'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(px + 11, py + 1); ctx.quadraticCurveTo(px + 14, py + 10, px + 7, py + 15); ctx.stroke();
    }
  }
  const map = new THREE.CanvasTexture(tile);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(22, 7);
  map.anisotropy = 4;
  return map;
}

export function createToilExchange() {
  const group = new THREE.Group();
  group.name = 'Toil Exchange — Adizero-inspired racing flat';
  const shoe = new THREE.Group();
  group.add(shoe);
  shoe.rotation.order = 'ZXY';
  shoe.rotation.set(.52, -.14, -.46);
  shoe.scale.setScalar(.93);
  shoe.position.set(0, -.085, 0);

  const material = (color, roughness = .78) =>
    new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
  const fabric = material('#eeeff5');
  fabric.map = knitTexture();
  const binding = material('#ecebf0'), eyestay = material('#c4c6d0', .62);
  const tongueMesh = material('#e7e6eb');
  tongueMesh.map = fabric.map.clone();
  tongueMesh.map.repeat.set(11, 3);
  const lace = material('#ffffff'), dark = material('#121317', .76);
  const lining = material('#a3a4af'), insole = material('#777b87');
  const foam = material('#f4ecd9'), rubber = material('#969499');
  const mix = THREE.MathUtils.lerp;
  const vec = (x, y, z) => new THREE.Vector3(x, y, z);
  const profile = new THREE.CatmullRomCurve3(sections.map(([x, w, b]) => vec(x, w, b)), false, 'catmullrom', .45);
  const vamp = new THREE.CatmullRomCurve3(sections.map(([x, , , seam, h]) => vec(x, seam, h)), false, 'catmullrom', .45);

  function upper(u, angle, side, lift = 0) {
    const { x, y: w } = profile.getPoint(u);
    const { y: seam, z: h } = vamp.getPoint(u);
    return vec(x, seam + h * Math.sin(angle) ** .86 + lift * Math.sin(angle),
      side * (w + lift) * Math.cos(angle));
  }
  // The two knitted quarters stop at the edge of an actual open collar.
  const openingCenter = .275, openingRadius = .128;
  const openingWidth = u => .71 * Math.sqrt(Math.max(0, 1 - ((u - openingCenter) / openingRadius) ** 2));
  function rim(a) {
    const u = openingCenter + openingRadius * Math.cos(a);
    return upper(u, Math.acos(openingWidth(u)), Math.sin(a) >= 0 ? 1 : -1);
  }
  function piping(name, points, radius, mat, closed = false) {
    const path = new THREE.CatmullRomCurve3(points, closed);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(path, Math.max(12, points.length * 2), radius, 8, closed), mat);
    tube.name = name;
    shoe.add(tube);
  }
  const liningBase = vec(profile.getPoint(openingCenter).x, .02, 0);
  const bottomRim = a => {
    const edge = rim(a);
    return vec(mix(liningBase.x, edge.x, .78), liningBase.y + .04 * Math.cos(a), edge.z * .77);
  };
  surface(shoe, 'Recessed heel lining', lining, 72, 6, (s, v) => rim(s * Math.PI * 2).lerp(bottomRim(s * Math.PI * 2), v));
  surface(shoe, 'Footbed inside collar', insole, 72, 4, (s, v) => bottomRim(s * Math.PI * 2).lerp(liningBase, v));
  piping('Cushioned collar binding', Array.from({ length: 80 }, (_, i) => rim(i * Math.PI / 40)), .037, binding, true);

  // The broad heel flares past the upper. Both edges taper into a thin toe rocker.
  const crossSection = [[0, 1], [.90, 1], [1.02, .96], [1.07, .86], [1.13, .46],
    [1.17, .20], [1.14, .07], [1.02, 0], [0, 0], [-1.02, 0], [-1.14, .07],
    [-1.17, .20], [-1.13, .46], [-1.07, .86], [-1.02, .96], [-.90, 1], [0, 1]];
  function sole(u, width, height) {
    const { x, y: w, z: bottom } = profile.getPoint(u);
    return vec(x, mix(bottom, vamp.getPoint(u).y, height), w * width);
  }
  surface(shoe, 'Ivory racing foam', foam, 108, crossSection.length - 1, (u, v) =>
    sole(u, ...crossSection[Math.round(v * (crossSection.length - 1))]));
  surface(shoe, 'Thin rubber under the toes', rubber, 38, 12, (s, v) => {
    const u = mix(.77, 1, s), z = v * 2 - 1;
    const atTip = THREE.MathUtils.smoothstep(u, .88, 1);
    const p = sole(u, z * (1 + atTip * .08), .19 * atTip + .03 * z * z);
    p.y -= .012;
    return p;
  });

  const heelTape = material('#e0e0e6', .64);
  for (const side of [1, -1]) {
    surface(shoe, 'Woven mesh upper', fabric, 128, 30, (u, v) =>
      upper(u, (side === 1 ? v : 1 - v) * Math.acos(openingWidth(u)), side));
    surface(shoe, 'Tonal heel overlay', heelTape, 20, 12, (s, v) => {
      const u = mix(.014, .107 + .046 * v, s);
      return upper(u, mix(.03, 1.16, v), side, .003);
    });
    surface(shoe, 'Rubber wrapping the toe tip', rubber, 16, 14, (s, v) => {
      const u = mix(1 - .046 * (1 - v) ** .72, 1, s);
      return upper(u, v * .90, side, .005);
    });
    // Each band climbs from the seam towards the toe and wraps around the instep.
    for (const [start, end, width] of [[.146, .425, .123], [.320, .579, .105], [.499, .745, .132]]) {
      surface(shoe, 'Black bonded side stripe', dark, 12, 20, (across, up) => {
        const base = start + (across - .5) * width;
        const tip = end + (across - .5) * width;
        const along = mix(base, tip, up);
        // Straight-cut tape lies against the curved upper. Its two ends follow
        // the sole seam and the line below the laces respectively.
        const bottom = vamp.getPoint(base).y + .008;
        const top = upper(tip, 1.04, side).y;
        const {y: seam, z: height} = vamp.getPoint(along);
        const elevation = THREE.MathUtils.clamp((mix(bottom, top, up) - seam) / height, .003, .95);
        const angle = Math.asin(elevation ** (1 / .86));
        return upper(along, angle, side, .007);
      });
    }
  }

  // Use the upper's coordinates for the tongue, its facings, and crossing flat laces.
  const crown = (u, width, lift) => upper(u, Math.acos(Math.abs(width)), width >= 0 ? 1 : -1, lift);
  const tongueSurface = (s, v) => {
    const lateral = 2 * v - 1;
    const u = mix(.376 + .023 * lateral ** 2, .733 - .013 * lateral ** 2, s);
    return crown(u, lateral * mix(.53, .29, s), .026 + .032 * (1 - s));
  };
  surface(shoe, 'Thin knitted racing tongue', tongueMesh, 48, 14, tongueSurface);
  piping('Rolled tongue end', Array.from({length: 17}, (_, i) => tongueSurface(0, i / 16)), .016, binding);
  for (const side of [1, -1]) {
    surface(shoe, 'Bonded lace facing', eyestay, 38, 4, (s, v) => {
      const u = mix(.429 + .009 * v, .753 - .019 * v, s);
      return crown(u, side * (mix(.53, .34, s) + (v - .5) * .13), .026);
    });
  }
  const eyeRow = [.425, .475, .526, .633, .688, .731];
  const span = u => mix(.53, .34, (u - .429) / (.753 - .429));
  for (const side of [1, -1]) {
    for (const u of eyeRow) {
      const socket = new THREE.Mesh(new THREE.SphereGeometry(.039, 12, 8), lining);
      socket.position.copy(crown(u, side * span(u), .038));
      socket.scale.set(1, .35, 1); shoe.add(socket);
    }
    for (let i = 1; i < eyeRow.length; i++) {
      const across = i !== 3; // Lace window over the tongue lettering.
      surface(shoe, 'Flat crossed lace', lace, 20, 4, (s, v) => {
        const u = mix(eyeRow[i - 1], eyeRow[i], s);
        const bow = Math.sin(s * Math.PI);
        const lateral = across ? (1 - 2 * s) * side * span(u) : side * (span(u) + (v - .5) * .064);
        return crown(u + (across ? (v - .5) * .011 : 0), lateral,
          .040 + bow * (side === 1 ? .090 : .066) + .012 * Math.sin(v * Math.PI));
      });
    }
  }

  function transfer(text, font, point) {
    const label = document.createElement('canvas');
    label.width = 512; label.height = 96;
    const ink = label.getContext('2d');
    ink.font = font;
    ink.textAlign = 'center'; ink.textBaseline = 'middle'; ink.fillStyle = '#34343a';
    ink.fillText(text, 256, 50, 484);
    const print = new THREE.CanvasTexture(label);
    print.colorSpace = THREE.SRGBColorSpace;
    print.anisotropy = 4;
    const lettering = new THREE.MeshBasicMaterial({ map: print, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    surface(shoe, text + ' transfer', lettering, 24, 6, point);
  }
  transfer('ADIZERO', 'italic 600 78px Arial, sans-serif', (s, v) =>
    crown(mix(.512, .652, s), (1 - 2 * v) * .112, .062));
  transfer('LIGHTSTRIKE PRO', 'bold 65px Arial, sans-serif', (s, v) => {
    const h = mix(.35, .56, v);
    return sole(mix(.167, .315, s), 1.13 + (.46 - h) * .17 + .007, h);
  });
  return group;
}
