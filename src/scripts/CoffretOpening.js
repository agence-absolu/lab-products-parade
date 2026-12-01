import { gsap } from 'gsap';
// Essai : scans réalistes (Poly Haven, Sketchfab) pour une partie des
// ingrédients de la spirale, à la place des modèles low-poly.
import realisticUrl from '../assets/models/ingredients-realistes.glb?url';

/**
 * Essai d'animation sur la fiche Créoles, d'après la première section de
 * dairyfoodbg.com/products : au clic sur le tube, il présente sa couture et
 * s'ouvre à la couture (ses flancs se déroulent en partie : on voit
 * l'intérieur en carton brut, l'étiquette reste visible de part et
 * d'autre), en se penchant de trois quarts vers l'écran ; le bouchon
 * reste au-dessus, renversé en arrière ; le fond s'en va. Les ingrédients
 * sortent du centre un à un et se déroulent en spirale jusqu'à leur place,
 * où ils ne font plus que flotter ; une nuée de sel les accompagne. Un
 * second clic referme.
 *
 * Le tube est rejoué par un « gréement » enfant du nœud du produit (il en
 * suit la place, l'échelle et les rotations) : flancs déformés à chaque
 * image, fond, dessus, bouchon et intérieur séparés de la géométrie
 * d'origine, cachée pendant l'ouverture. Repère local du produit : axe Y,
 * rayon ≈ 0,42, hauteur -1 à 1.
 */

// Ingrédients de la spirale (modèles de CoffretIngredients) et nombre.
const ITEMS = { ail: 2, combava: 3, gingembre: 2, piment: 3, tomate: 2 };
// Essai réaliste : tous les ingrédients de la spirale sont des scans
// (nœuds « clé-reel » de ingredients-realistes.glb), sans mélange avec le
// low-poly (un ingrédient sans scan est omis). false : tout en low-poly.
const REALISTIC = true;
// Scans trop ternes sous l'éclairage de la scène : leur couleur multipliée
// (r, v, b ; au-delà de 1, éclaircie), le gingembre gris réchauffé.
const TINT = { gingembre: [1.45, 1.22, 0.95], piment: [2.6, 1.35, 1.1] };
// Spirale, en unités locales du produit : tours, hauteur (bas, haut),
// rayon (début, fin), jeu autour de la courbe, taille des ingrédients
// (part de leur taille réelle à côté du tube). Sortie : chaque ingrédient
// part à t × delay (t : sa place sur la spirale, 0 à 1) et voyage sur une
// part travel de l'avancement, en tournant de swirl (rad) en chemin.
const SPIRAL = {
  bottom: -0.78,
  delay: 0.55,
  jitter: 0.05,
  r0: 0.1,
  r1: 0.42,
  // rayon maximal (dans la boîte ouverte, taille des ingrédients comprise)
  rMax: 0.5,
  // marge entre un ingrédient et la paroi
  margin: 0.03,
  // le sel peut déborder un peu, vers l'avant ouvert
  rMaxSalt: 0.8,
  // écart des ingrédients à la spirale : faible, ils y sont posés (le sel
  // garde SALT.spread)
  scatter: 0.04,
  size: 0.32,
  swirl: 2.2,
  top: 0.82,
  // point de départ (hauteur) : le milieu du tube
  center: 0,
  travel: 0.45,
  turns: 2,
};
// Nuée de sel : nombre de cristaux, formes de cristal (polyèdres
// irréguliers), taille (unités locales), écart à la spirale, part des
// cristaux plus dispersés, concentration dans les intervalles entre
// ingrédients (gaps : plus c'est grand, plus le sel les fuit).
const SALT = { count: 8000, gaps: 1.5, loose: 0.25, shapes: 4, size: [0.004, 0.014], spread: 0.16 };
// Ouverture : k, compression angulaire finale (0,6 : les flancs couvrent
// encore 60 % du tour) ; inclinaison vers l'écran et
// trois-quarts (rad).
const OPEN = { k: 0.6, lean: 0.22, yaw: 0.45 };
// Bouchon (et dessus) : en retrait derrière le tube, à peine levé,
// renversé en arrière ; fond :
// part en arrière vers le bas, hors du cadre.
const CAP = { back: 0.95, flip: -1.25, lift: 0.08 };
const FLY = { back: 5, down: -6 };
// Déroulé (s) : position de départ et durée de chaque phase. Le tube fait
// un tour complet (plus ce qu'il faut pour finir couture face à l'écran) ;
// il s'ouvre et la spirale se forme pendant que la face ouverte est de
// dos : elle arrive vers l'écran avec la spirale déjà en place.
const STEPS = { bottom: [0.3, 0.9], cap: [0.2, 0.9], open: [0.25, 1.0], spiral: [0.35, 0.95], turn: [0, 2.1] };
// Fermeture au clic (s) : le tour d'abord ; la face ouverte part de l'écran
// et passe de dos vers le milieu du tour, les ingrédients rentrent pendant
// ce temps ; puis la boîte se referme, couvercle et fond reviennent.
const CLOSE = { cap: [1.0, 0.8], open: [0.8, 0.8], spiral: [0.55, 0.45], turn: [0, 2.0] };

const TAU = Math.PI * 2;
const wrap = (a) => ((a % TAU) + TAU) % TAU;
const wrapPi = (a) => wrap(a + Math.PI) - Math.PI;
const clamp = (v) => Math.min(1, Math.max(0, v));
const easeOut = (t) => 1 - (1 - t) ** 3;

export default class CoffretOpening {
  constructor({ THREE, ingredients, loader, prod, reduce, scene }) {
    Object.assign(this, { THREE, ingredients, loader, prod, reduce, scene });
    this.state = { bottom: 0, cap: 0, open: 0, spiral: 0 };
    this.isOpen = false;
    this.time = 0;
    this.build();
  }

  /* Gréement : géométries séparées du tube, matériaux, spirale. */
  build() {
    const { THREE, prod } = this;
    const meshes = [];
    prod.node.traverse((o) => o.isMesh && meshes.push(o));
    this.originals = meshes;
    const label = meshes.find((m) => /tiquette/i.test(m.material.name)) ?? meshes[0];
    const cap = meshes.find((m) => m !== label);

    // flancs, fond et dessus, triés par l'orientation de chaque triangle
    const geo = label.geometry;
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const index = geo.index ? geo.index.array : [...Array(pos.count).keys()];
    const parts = { bottom: [], side: [], top: [] };
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let i = 0; i < index.length; i += 3) {
      const [i0, i1, i2] = [index[i], index[i + 1], index[i + 2]];
      a.fromBufferAttribute(pos, i0);
      b.fromBufferAttribute(pos, i1);
      c.fromBufferAttribute(pos, i2);
      const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      const part = n.y < -0.6 ? 'bottom' : n.y > 0.6 ? 'top' : 'side';
      parts[part].push(i0, i1, i2);
    }
    const subset = (ids) => {
      const g = new THREE.BufferGeometry();
      const p = new Float32Array(ids.length * 3);
      const nn = new Float32Array(ids.length * 3);
      const t = new Float32Array(ids.length * 2);
      ids.forEach((id, k) => {
        p.set([pos.getX(id), pos.getY(id), pos.getZ(id)], k * 3);
        nn.set([nor.getX(id), nor.getY(id), nor.getZ(id)], k * 3);
        if (uv) t.set([uv.getX(id), uv.getY(id)], k * 2);
      });
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
      if (uv) g.setAttribute('uv', new THREE.BufferAttribute(t, 2));
      return g;
    };
    const side = subset(parts.side);
    this.side = side;
    this.base = { normal: side.attributes.normal.array.slice(), position: side.attributes.position.array.slice() };

    // couture : là où l'étiquette commence (u minimal) ; sens de u autour
    // du tube (croissant ou décroissant avec l'angle)
    const P = this.base.position;
    const U = side.attributes.uv?.array;
    let seam = 0;
    if (U) {
      let best = Infinity;
      for (let k = 0; k < U.length / 2; k++) {
        if (U[k * 2] < best) {
          best = U[k * 2];
          seam = Math.atan2(P[k * 3], P[k * 3 + 2]);
        }
      }
    }
    this.seam = seam;
    // angle φ de chaque sommet depuis la couture (0 à 2π) ; ceux qui sont
    // sur la couture vont d'un côté ou de l'autre selon leur u
    let sens = 0;
    if (U) {
      for (let k = 0; k < U.length / 2; k++) {
        const phi = wrap(Math.atan2(P[k * 3], P[k * 3 + 2]) - seam);
        if (phi > 1 && phi < TAU - 1) sens += (U[k * 2] - 0.5) * (phi - Math.PI);
      }
    }
    this.phi = new Float32Array(P.length / 3);
    this.radius = new Float32Array(P.length / 3);
    for (let k = 0; k < this.phi.length; k++) {
      let phi = wrap(Math.atan2(P[k * 3], P[k * 3 + 2]) - seam);
      if (U && (phi < 0.3 || phi > TAU - 0.3)) {
        const u = U[k * 2];
        const high = sens >= 0 ? u > 0.5 : u < 0.5;
        phi = high ? (phi < 0.3 ? TAU - 1e-4 : phi) : phi > TAU - 0.3 ? 1e-4 : phi;
      }
      this.phi[k] = phi;
      this.radius[k] = Math.hypot(P[k * 3], P[k * 3 + 2]);
    }

    // gréement : flancs (étiquette, endroit), intérieur (carton brut,
    // envers), fond, bouchon et dessus (sur un pivot à leur centre)
    const rig = new THREE.Group();
    rig.visible = false;
    const labelMat = label.material;
    const inside = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.92, side: THREE.BackSide });
    const top = new THREE.Mesh(subset(parts.top), labelMat);
    const capMesh = cap ? new THREE.Mesh(cap.geometry, cap.material) : new THREE.Group();
    const lid = new THREE.Group();
    const box = new THREE.Box3().setFromObject(new THREE.Group().add(top.clone(), capMesh.clone()));
    const pivot = box.getCenter(new THREE.Vector3());
    lid.position.copy(pivot);
    [top, capMesh].forEach((m) => {
      m.position.copy(pivot).negate();
      lid.add(m);
    });
    this.lidRest = pivot;
    this.parts = {
      bottom: new THREE.Mesh(subset(parts.bottom), labelMat),
      inside: new THREE.Mesh(side, inside),
      lid,
      side: new THREE.Mesh(side, labelMat),
    };
    Object.values(this.parts).forEach((m) => rig.add(m));
    // ombre portée sur le sol du décor (CoffretSet), comme le tube fermé
    rig.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
    prod.node.add(rig);
    this.rig = rig;

    // axes : vers la couture (l'écran, une fois tourné), et horizontal
    // perpendiculaire (axe de bascule : un angle positif penche le haut
    // vers la couture)
    this.front = new THREE.Vector3(Math.sin(this.seam), 0, Math.cos(this.seam));
    this.across = new THREE.Vector3(Math.cos(this.seam), 0, -Math.sin(this.seam));
    this.up = new THREE.Vector3(0, 1, 0);

    // spirale : ingrédients et nuée de sel, une fois les modèles chargés
    this.spiral = new THREE.Group();
    // épargnée par l'assombrissement du produit sous le décor (CoffretSet)
    this.spiral.userData.noTone = true;
    rig.add(this.spiral);
    const realistic = REALISTIC
      ? this.loader.loadAsync(realisticUrl).then((gltf) => {
          const models = {};
          gltf.scene.children.forEach((node) => {
            const key = node.name.replace(/-reel$/, '');
            if (TINT[key]) node.traverse((o) => o.isMesh && o.material.color.multiply(new this.THREE.Color(...TINT[key])));
            models[key] = { node };
          });
          return models;
        })
      : Promise.resolve({});
    // ready : spirale construite (préchauffage, CoffretReveal.warmUpExtras)
    this.ready = Promise.all([this.ingredients.ready, realistic]).then(([, models]) => {
      this.realistic = models;
      this.buildSpiral();
    });
    this.tmp = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), s: new THREE.Vector3(), v: new THREE.Vector3() };
  }

  /* Places finales sur la spirale (t de 0 à 1, du centre vers le haut). */
  spiralPoint(t, rnd, spread = SPIRAL.jitter, rMax = SPIRAL.rMax, out = {}) {
    out.angle = t * SPIRAL.turns * TAU + (rnd() - 0.5) * spread;
    // rayon plafonné : rien ne traverse la paroi de la boîte ouverte
    out.radius = Math.min(rMax, SPIRAL.r0 + (SPIRAL.r1 - SPIRAL.r0) * t + (rnd() - 0.5) * 2 * spread);
    out.y = SPIRAL.bottom + (SPIRAL.top - SPIRAL.bottom) * t + (rnd() - 0.5) * 2 * spread * 0.6;
    return out;
  }

  buildSpiral() {
    const { THREE } = this;
    const rnd = mulberry(11);
    // types mélangés (Fisher-Yates), places régulières le long de la spirale
    const keys = Object.entries(ITEMS).flatMap(([k, n]) => Array(n).fill(k));
    for (let i = keys.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [keys[i], keys[j]] = [keys[j], keys[i]];
    }
    const models = REALISTIC ? this.realistic : this.ingredients.models;
    const list = keys.filter((k) => models[k]);
    this.items = list.map((key, i) => {
      const t = list.length > 1 ? i / (list.length - 1) : 0;
      const mesh = models[key].node.clone();
      const holder = new THREE.Group().add(mesh);
      this.spiral.add(holder);
      // demi-longueur de l'ingrédient (il tourne lentement sur lui-même :
      // sa plus grande dimension), en unités locales ; il reste à cette
      // distance de la paroi de la boîte ouverte, du haut et du bas du tube
      const size = new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3());
      const reach = (Math.max(size.x, size.y, size.z) / 2) * (SPIRAL.size / this.prod.baseScale.x);
      const wall = (this.radius[0] || 0.42) / OPEN.k;
      const place = this.spiralPoint(t, rnd, SPIRAL.scatter);
      place.y = Math.min(1 - reach, Math.max(-1 + reach, place.y));
      // la boîte penche (OPEN.lean) et pas la spirale : en haut et en bas,
      // la paroi se rapproche d'autant
      const tilt = Math.sin(OPEN.lean) * Math.abs(place.y);
      place.radius = Math.max(0, Math.min(place.radius, wall - reach - tilt - SPIRAL.margin));
      return {
        // posés sur la spirale, à un léger écart près (scatter)
        ...place,
        axis: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
        holder,
        mesh,
        phase: rnd() * TAU,
        rot: rnd() * TAU,
        t,
      };
    });

    // sel : petits cristaux autour de la spirale, quelques-uns plus loin.
    // Quelques formes de cristal (icosaèdres aux sommets déplacés, facettes
    // franches), chacune en InstancedMesh
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x5a5652, flatShading: true, roughness: 0.22 });
    const perShape = Math.ceil(SALT.count / SALT.shapes);
    this.grains = Array.from({ length: SALT.shapes }, () => {
      const geo = new THREE.IcosahedronGeometry(1, 0);
      const p = geo.attributes.position;
      const moved = new Map();
      for (let i = 0; i < p.count; i++) {
        const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
        if (!moved.has(key)) moved.set(key, 0.55 + rnd() * 0.7);
        const f = moved.get(key);
        p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.InstancedMesh(geo, material, perShape);
      mesh.frustumCulled = false;
      this.spiral.add(mesh);
      return mesh;
    });
    // le ruban de sel se concentre dans les intervalles entre ingrédients :
    // une place le long de la spirale est d'autant plus souvent rejetée
    // qu'elle est proche d'un ingrédient (gap : demi-intervalle, en t)
    const ts = this.items.map((item) => item.t);
    const gap = 0.5 / Math.max(1, ts.length - 1);
    const pick = () => {
      for (let k = 0; k < 12; k++) {
        const t = rnd() ** 0.85;
        const near = Math.min(...ts.map((x) => Math.abs(x - t)));
        if (rnd() < Math.min(1, near / gap) ** SALT.gaps) return t;
      }
      return rnd();
    };
    this.salt = Array.from({ length: perShape * SALT.shapes }, (_, i) => {
      const loose = rnd() < SALT.loose;
      const t = loose ? rnd() ** 0.85 : pick();
      const spread = loose ? SALT.spread * 2.2 : SALT.spread;
      return {
        ...this.spiralPoint(t, rnd, spread, SPIRAL.rMaxSalt),
        mesh: this.grains[i % SALT.shapes],
        rot: new THREE.Euler(rnd() * TAU, rnd() * TAU, rnd() * TAU),
        size: SALT.size[0] + rnd() * (SALT.size[1] - SALT.size[0]),
        slot: Math.floor(i / SALT.shapes),
        // cristaux plus ou moins allongés
        stretch: new THREE.Vector3(1, 0.6 + rnd() * 0.8, 0.6 + rnd() * 0.6),
        t,
      };
    });
    // le sel ne passe jamais devant un ingrédient : ordre de dessin boîte,
    // puis sel (qui n'écrit pas la profondeur), puis ingrédients, dessinés
    // par-dessus le sel mais toujours cachés par les parois
    Object.values(this.parts).forEach((part) => part.traverse((o) => (o.renderOrder = -1)));
    this.grains.forEach((mesh) => {
      mesh.material.depthWrite = false;
      mesh.renderOrder = 0;
    });
    this.items.forEach((item) => item.holder.traverse((o) => (o.renderOrder = 1)));
  }

  /* Clic sur le tube dans sa fiche : ouvre ou referme. */
  toggle() {
    if (this.isOpen) this.close();
    else this.openUp();
  }

  openUp() {
    const { prod, state } = this;
    this.isOpen = true;
    // la rotation lente s'arrête ; la couture vient face à l'écran (le
    // produit tourne de spin + grab + turn autour de son axe)
    prod.hold = true;
    const angle = prod.spin + prod.grab + prod.turn;
    const delta = wrapPi(-this.seam - angle);
    this.timeline?.kill();
    const tl = gsap.timeline();
    const at = (k) => (this.reduce ? 0 : STEPS[k][0]);
    const dur = (k) => (this.reduce ? 0 : STEPS[k][1]);
    tl.to(prod, { duration: dur('turn'), ease: 'power2.inOut', turn: prod.turn + delta + (this.reduce ? 0 : TAU) }, 0);
    tl.to(state, { cap: 1, duration: dur('cap'), ease: 'power3.out' }, at('cap'));
    tl.to(state, { bottom: 1, duration: dur('bottom'), ease: 'power2.in' }, at('bottom'));
    tl.to(state, { duration: dur('open'), ease: 'power3.inOut', open: 1 }, at('open'));
    tl.to(state, { duration: dur('spiral'), ease: 'none', spiral: 1 }, at('spiral'));
    this.timeline = tl;
  }

  /* Referme. Au clic : la boîte fait d'abord un tour sur elle-même, les
     ingrédients rentrent pendant que la face ouverte est de dos, puis elle
     se referme et couvercle et fond reviennent. En quittant la fiche
     (speed > 1) : directement, en accéléré. */
  close(speed = 1) {
    const { prod, state } = this;
    if (!this.isOpen && !Object.values(state).some((v) => v > 0)) return;
    this.isOpen = false;
    this.timeline?.kill();
    const d = (s) => (this.reduce ? 0 : s / speed);
    const tl = gsap.timeline({ onComplete: () => (prod.hold = false) });
    if (speed === 1 && !this.reduce) {
      tl.to(prod, { duration: CLOSE.turn[1], ease: 'power2.inOut', turn: prod.turn + TAU }, CLOSE.turn[0]);
      tl.to(state, { duration: CLOSE.spiral[1], ease: 'power1.in', spiral: 0 }, CLOSE.spiral[0]);
      tl.to(state, { duration: CLOSE.open[1], ease: 'power3.inOut', open: 0 }, CLOSE.open[0]);
      tl.to(state, { bottom: 0, cap: 0, duration: CLOSE.cap[1], ease: 'power2.inOut' }, CLOSE.cap[0]);
    } else {
      tl.to(state, { duration: d(0.8), ease: 'none', spiral: 0 }, 0);
      tl.to(state, { duration: d(0.9), ease: 'power3.inOut', open: 0 }, d(0.5));
      tl.to(state, { bottom: 0, cap: 0, duration: d(0.8), ease: 'power2.inOut' }, d(0.6));
    }
    this.timeline = tl;
  }

  /* À chaque image (dt en s). */
  /* Point le plus bas du tube ouvert (flancs), le long de up (monde) ; null
     s'il est fermé. CoffretReveal s'en sert pour le poser sur le sol du
     décor, quelles que soient l'ouverture et la bascule à la main. */
  lowest(up) {
    if (!this.rig?.visible) return null;
    const mesh = this.parts.side;
    mesh.updateWorldMatrix(true, false);
    const P = this.side.attributes.position;
    const v = this.tmp.v;
    let low = Infinity;
    for (let i = 0; i < P.count; i++) low = Math.min(low, v.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld).dot(up));
    return low;
  }

  update(dt) {
    const { parts, rig, state, tmp } = this;
    const active = Object.values(state).some((v) => v > 0.0005);
    rig.visible = active;
    this.originals.forEach((m) => (m.visible = !active));
    if (!active) return;
    this.time += dt;

    this.deform(state.open);

    // tube penché vers l'écran et tourné de trois quarts, au fil de
    // l'ouverture
    rig.quaternion
      .setFromAxisAngle(this.up, OPEN.yaw * state.open)
      .multiply(tmp.q.setFromAxisAngle(this.across, OPEN.lean * state.open));

    // bouchon et dessus : levés, un peu en arrière, renversés en arrière
    const c = state.cap;
    parts.lid.position
      .copy(this.lidRest)
      .addScaledVector(this.up, CAP.lift * c)
      .addScaledVector(this.front, -CAP.back * c);
    parts.lid.quaternion.setFromAxisAngle(this.across, CAP.flip * c);
    // fond : en arrière vers le bas, en culbutant, jusqu'à sortir du cadre
    const b = state.bottom;
    parts.bottom.position.copy(this.front).multiplyScalar(-FLY.back * b).addScaledVector(this.up, FLY.down * b);
    parts.bottom.quaternion.setFromAxisAngle(this.across, 2.2 * b);
    parts.bottom.visible = b < 0.999;

    // spirale : centrée sur le milieu de l'ouverture (devant l'axe du tube)
    const s = state.spiral;
    this.spiral.visible = s > 0.001 && !!this.items;
    if (!this.spiral.visible) return;
    const r0 = this.radius[0] || 0.42;
    const shift = r0 * (1 / (1 - (1 - OPEN.k) * state.open) - 1);
    this.spiral.position.copy(this.front).multiplyScalar(shift);
    // la spirale reste droite quand le tube penche (sinon son haut vient
    // vers l'écran et grossit en perspective)
    this.spiral.quaternion.copy(rig.quaternion).invert();
    // chaque élément part du centre à son tour et se déroule jusqu'à sa
    // place, puis ne fait plus que flotter
    const place = (p, e, out) => {
      const angle = p.angle - (1 - e) * SPIRAL.swirl;
      const radius = p.radius * e;
      out.set(Math.sin(angle) * radius, SPIRAL.center + (p.y - SPIRAL.center) * e, Math.cos(angle) * radius);
      return out;
    };
    const scale = SPIRAL.size / this.prod.baseScale.x;
    this.items.forEach((item) => {
      const e = easeOut(clamp((s - item.t * SPIRAL.delay) / SPIRAL.travel));
      place(item, e, item.holder.position);
      item.holder.position.y += 0.03 * Math.sin(this.time * 0.9 + item.phase) * e;
      item.holder.scale.setScalar(scale * Math.sqrt(e));
      item.holder.visible = e > 0.001;
      item.mesh.quaternion.setFromAxisAngle(item.axis, item.rot + this.time * 0.25);
    });
    // sel : recalculé tant que la nuée se forme ou se défait, puis elle
    // dérive lentement d'un bloc
    if (s !== this.lastSpiral) {
      this.lastSpiral = s;
      this.salt.forEach((g, i) => {
        const e = easeOut(clamp((s - g.t * SPIRAL.delay) / SPIRAL.travel));
        place(g, e, tmp.v);
        tmp.q2.setFromEuler(g.rot);
        tmp.s.copy(g.stretch).multiplyScalar(g.size * Math.sqrt(e) + 1e-5);
        g.mesh.setMatrixAt(g.slot, tmp.m.compose(tmp.v, tmp.q2, tmp.s));
      });
      this.grains.forEach((mesh) => (mesh.instanceMatrix.needsUpdate = true));
    }
    this.grains.forEach((mesh) => (mesh.rotation.y = Math.sin(this.time * 0.15) * 0.08));
  }

  /* Flancs déroulés : chaque sommet garde sa hauteur, son angle depuis la
     couture est comprimé (k) et son rayon agrandi d'autant (longueur d'arc
     conservée) ; le point opposé à la couture reste en place. */
  deform(open) {
    if (open === this.lastOpen) return;
    this.lastOpen = open;
    const k = 1 - (1 - OPEN.k) * open;
    const { normal, position } = this.base;
    const P = this.side.attributes.position.array;
    const N = this.side.attributes.normal.array;
    const back = this.seam + Math.PI;
    const bx = Math.sin(back);
    const bz = Math.cos(back);
    for (let i = 0; i < this.phi.length; i++) {
      const phi = this.phi[i];
      const r = this.radius[i];
      const R = r / k;
      const phi2 = Math.PI + (phi - Math.PI) * k;
      const angle = this.seam + phi2;
      P[i * 3] = bx * (r - R) + Math.sin(angle) * R;
      P[i * 3 + 1] = position[i * 3 + 1];
      P[i * 3 + 2] = bz * (r - R) + Math.cos(angle) * R;
      // normale tournée d'autant que le sommet
      const d = phi2 - phi;
      const nx = normal[i * 3];
      const nz = normal[i * 3 + 2];
      N[i * 3] = nx * Math.cos(d) + nz * Math.sin(d);
      N[i * 3 + 1] = normal[i * 3 + 1];
      N[i * 3 + 2] = -nx * Math.sin(d) + nz * Math.cos(d);
    }
    this.side.attributes.position.needsUpdate = true;
    this.side.attributes.normal.needsUpdate = true;
    this.side.computeBoundingSphere();
  }
}

// Générateur pseudo-aléatoire à graine (même spirale à chaque ouverture).
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
