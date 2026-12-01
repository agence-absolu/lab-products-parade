import { gsap } from 'gsap';
// Ingrédients low-poly (un nœud par clé, à l'échelle de la scène), assemblés
// depuis le Food Kit de Kenney (CC0) : voir CLAUDE.md.
import modelUrl from '../assets/models/ingredients.glb?url';
// Piment : celui de landing-texmex (« Chili Pepper » by jeremy, Poly Pizza,
// CC BY), à la place de celui d'ingredients.glb ; ses matériaux aussi.
import chiliUrl from '../assets/models/chili.glb?url';

/**
 * Ingrédients de la fiche produit, comme les piments de landing-texmex : ils
 * apparaissent en cascade au pied du produit affiché en grand, un peu
 * éparpillés autour, devant et derrière lui. Ce sont des corps matter-js
 * figés à leur place : le curseur qui en touche un le décroche, il tombe en
 * bas de la scène et décroche ceux qu'il heurte. On passe au voisin ou on
 * ferme la fiche : ils s'effacent.
 *
 * La physique est en 2D, en pixels de la scène, dans le plan face à la
 * caméra qui passe par le produit ; chaque position est reportée en 3D sur
 * ce plan (décalé en profondeur pour ceux de devant et de derrière).
 */

// Ingrédients de chaque produit (clés de PRODUCTS) : modèle et nombre,
// d'après leurs listes d'ingrédients (coffretProducts.js). Seul le piment
// d'Espelette en garde : retirés des autres fiches, dont le décor 3D
// (CoffretSet.js) suffit. Créoles : ses ingrédients sortent du tube ouvert
// (CoffretOpening.js). Pour en remettre, les modèles sont toujours dans
// ingredients.glb ; anciens réglages : legumes { ail: 20, basilic: 16,
// celeri: 12, oignon: 20, poireau: 12, thym: 16 }, herbes { basilic: 24,
// laurier: 24, romarin: 24, thym: 24 }, vanille { vanille: 48 }, indiennes
// { coriandre: 24, curcuma: 24, oignon: 24, romarin: 24 }.
const INGREDIENTS = {
  piment: { piment: 24 },
};
// Piment (modèle de landing-texmex) : longueur dans la scène (m, avant
// SIZE). 0,25 : 0,28 fois la hauteur du tube à l'écran, la moyenne de
// landing-texmex (piments de 12 à 28 vmin pour une boîte de 68 vh) ; d'où
// moins de piments (24 au lieu de 112).
const CHILI = 0.25;
// couchés le long de X (sinon debout, ronds) ; plats : feuilles et brins,
// inclinés vers l'écran pour être vus de face, sans rouler sur eux-mêmes
const FLAT = new Set(['basilic', 'coriandre', 'laurier', 'romarin', 'thym']);
const LONG = new Set([...FLAT, 'celeri', 'curcuma', 'gingembre', 'piment', 'poireau', 'vanille']);

// Taille par rapport au produit (à l'échelle réelle, ils paraissaient trop
// gros à côté du produit en grand). Entre eux, les tailles sont réelles
// (voir le script d'assemblage du modèle).
const SIZE = 0.22;
// Disposition : sur toute la largeur de la zone libre, en laissant ces
// marges (px) contre ses bords ; à droite, plus large quand le volet borde
// la zone (grand écran : son ombre déborde). Le mur de droite recule
// d'autant (shade).
const MARGIN = { left: 20, right: 20, shade: 24 };
// retrait du bord droit de la zone libre : le volet la borde-t-il ?
const shade = ({ W, free }) => (free < W ? MARGIN.shade : 0);
// Le sol : des rangs à des profondeurs réelles, sur le sol du décor
// (CoffretSet : au pied du produit) : deux derrière le produit (-2, -1),
// un à côté (0), et devant (1 à FRONT) jusqu'en bas de la section. Chaque
// rang a son sol physique, là où le sol du décor se projette à l'écran ; un
// ingrédient retombe sur le sol de son rang, à la taille que lui donne sa
// profondeur (perspective). Ceux du rang 0 butent contre le produit.
// Trop nombreux pour ne pas se chevaucher, les ingrédients ne se heurtent
// pas entre eux (sinon, décrochés, ils s'écarteraient en explosant).
const FRONT = 6;
const ROWS = Array.from({ length: FRONT + 3 }, (_, k) => k - 2);
// sol du dernier rang : à cette part de la hauteur de la scène du bas
const BOTTOM = 0.03;
// Grossissement par la perspective plafonné (devant, sinon les piments du
// premier plan font la moitié du tube) ; et poids de chaque rang au tirage
// (moins d'ingrédients tout en bas).
const GROW = 1.1;
const WEIGHTS = { '-2': 1, '-1': 1, 0: 1, 1: 1.2, 2: 1.2, 3: 1, 4: 0.8, 5: 0.6, 6: 0.45 };
// catégories de collision (matter-js) : un bit par rang, items et sols
const CAT = {
  floor: (row) => 1 << (4 + FRONT + row),
  item: (row) => 1 << (4 + row),
  product: 0x0002,
  wall: 0x0001,
};
// Apparition : durée de chaque pop (s), décalage entre deux ; disparition.
// Les décalages sont plafonnés par une durée totale (s), quel que soit le
// nombre d'ingrédients.
const APPEAR = { duration: 0.4, step: 0.05, total: 0.8 };
const VANISH = { duration: 0.25, step: 0.02, total: 0.3 };
const stagger = ({ step, total }, n) => Math.min(step, total / Math.max(1, n));
// Onde de choc quand on fait tourner le produit à la main : portée (px) et
// vitesse (px par pas) par pixel de geste, plafonds.
const SHOCK = { max: 20, reach: 16, reachMax: 700, speed: 0.7 };
// Bascule vers l'écran (rad) : on voit un peu le dessus, comme posés au sol.
const TILT = { flat: 1.05, long: 0.35, round: 0.45 };

const STEP = 1000 / 60; // pas fixe du moteur physique (ms)

// Générateur pseudo-aléatoire à graine : même disposition à chaque visite
// d'une fiche.
const seeded = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export default class CoffretIngredients {
  // ref : demi-hauteur et demi-largeur (m) du produit de référence (le plus
  // haut) ; les ingrédients sont à l'échelle de celui-ci, quel que soit le
  // produit affiché : même taille d'une fiche à l'autre
  constructor({ THREE, camera, loader, reduce, ref, scene }) {
    Object.assign(this, { THREE, camera, reduce, ref, scene });
    this.items = [];
    this.engine = null;
    this.acc = 0;
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane();
    this.tmp = { ndc: new THREE.Vector2(), q: new THREE.Quaternion(), v: new THREE.Vector3(), w: new THREE.Vector3() };
    this.axes = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
    this.ready = Promise.all([loader.loadAsync(modelUrl), loader.loadAsync(chiliUrl), import('matter-js')]).then(([gltf, chili, Matter]) => {
      this.Matter = Matter.default ?? Matter;
      // modèles et dimensions (m), dans leur pose de repos
      this.models = {};
      const sizeOf = (node) => new THREE.Box3().setFromObject(node).getSize(new THREE.Vector3());
      gltf.scene.children.forEach((node) => {
        this.models[node.name] = { node, size: sizeOf(node) };
      });
      // piment de landing-texmex, à sa taille relative (couché le long de X)
      const node = chiliNode(THREE, chili.scene, CHILI);
      this.models.piment = { node, size: sizeOf(node) };
    });
  }

  /* Ingrédients du produit, en cascade. */
  async show(prod) {
    this.clear();
    const list = INGREDIENTS[prod.key];
    if (!list) return;
    const token = (this.token = {});
    await this.ready;
    if (token !== this.token) return;
    this.prod = prod;
    const { THREE } = this;
    const rnd = seeded(prod.i + 1);
    // types en alternance (ordre des types tiré au sort), pour que les mêmes
    // ne se regroupent pas
    const types = Object.entries(list).sort(() => rnd() - 0.5);
    const keys = [];
    for (let k = 0; keys.length < types.reduce((sum, [, n]) => sum + n, 0); k++) {
      types.forEach(([key, n]) => k < n && keys.push(key));
    }
    this.items = keys
      .filter((key) => this.models[key])
      .map((key) => {
        const long = LONG.has(key);
        const flat = FLAT.has(key);
        const mesh = this.models[key].node.clone();
        mesh.traverse((o) => {
          if (o.isMesh) {
            // ombre portée sur le sol du décor (faisceau), pas reçue
            o.castShadow = true;
            o.receiveShadow = false;
          }
        });
        const group = new THREE.Group().add(mesh);
        group.visible = false;
        this.scene.add(group);
        // pose propre : roulé autour de son axe (longs) ou tourné sur lui-même
        // (plats : endroit ou envers, jamais par la tranche)
        const roll = flat ? (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 0.5 : rnd() * Math.PI * 2;
        mesh.quaternion.setFromAxisAngle(long ? this.axes.x : this.axes.y, roll);
        return {
          a: 0,
          angle: long ? (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 0.5 : (rnd() - 0.5) * 0.4,
          body: null,
          group,
          key,
          flat,
          long,
          mesh,
          roll: mesh.quaternion.clone(),
          size: this.models[key].size,
        };
      });
    this.place(rnd);
    // pop en partant du produit vers l'extérieur
    const order = [...this.items].sort((a, b) => Math.abs(a.dx) - Math.abs(b.dx));
    if (this.reduce) order.forEach((item) => (item.a = 1));
    else {
      gsap.to(order, {
        a: 1,
        duration: APPEAR.duration,
        ease: 'back.out(2)',
        stagger: stagger(APPEAR, order.length),
      });
    }
  }

  /* Disposition : des emplacements réguliers sur toute la largeur (u, de
     -1 à 1, avec du jeu), les types d'ingrédients en alternance. Le rang
     (devant, derrière, à côté) se tire à la première image, une fois les
     tailles à l'écran connues (voir rowOf). */
  place(rnd) {
    const n = this.items.length;
    this.items.forEach((item, k) => {
      item.u = -1 + (2 / n) * (k + 0.5 + (rnd() - 0.5) * 0.8);
      item.r = rnd();
      item.depth = undefined;
    });
  }

  /* Rang : contre le produit, forcément devant ou derrière lui ; plus loin,
     n'importe lequel. */
  rowOf(item, dx, hw, px) {
    const touching = Math.abs(dx) < hw + item.size.x * px * 0.4;
    const rows = touching ? ROWS.filter((row) => row) : ROWS;
    let pick = item.r * rows.reduce((sum, row) => sum + WEIGHTS[row], 0);
    return rows.find((row) => (pick -= WEIGHTS[row]) < 0) ?? rows.at(-1);
  }

  /* Effacement rapide (fiche fermée, ou voisin affiché). */
  hide() {
    this.token = null;
    const items = this.items;
    if (!items.length) return;
    gsap.killTweensOf(items);
    gsap.to(items, {
      a: 0,
      duration: this.reduce ? 0 : VANISH.duration,
      ease: 'power2.in',
      onComplete: () => this.items === items && this.clear(),
      stagger: this.reduce ? 0 : stagger(VANISH, items.length),
    });
  }

  clear() {
    gsap.killTweensOf(this.items);
    this.items.forEach((item) => this.scene.remove(item.group));
    this.items = [];
    this.engine = null;
    this.prod = null;
    this.base = null;
  }

  /* Moteur : murs de chaque côté de la zone libre (à gauche du volet sur
     grand écran), un sol par rang (placés à chaque image, voir update) ;
     pas de plafond. */
  createEngine(frame) {
    const { Bodies, Composite, Engine } = this.Matter;
    const engine = Engine.create({ enableSleeping: true });
    engine.gravity.y = 1.4;
    const wall = 400;
    const { H, free } = frame;
    const right = free - shade(frame);
    Composite.add(engine.world, [
      Bodies.rectangle(-wall / 2, -H / 2, wall, H * 4, { isStatic: true }),
      // à droite, un peu avant le volet s'il est là (son ombre déborde)
      Bodies.rectangle(right + wall / 2, -H / 2, wall, H * 4, { isStatic: true }),
    ]);
    this.floors = ROWS.map((row) => {
      const floor = Bodies.rectangle(free / 2, H + wall / 2, free * 3, wall, {
        collisionFilter: { category: CAT.floor(row), mask: CAT.item(row) },
        isStatic: true,
      });
      floor.plugin.row = row;
      Composite.add(engine.world, floor);
      return floor;
    });
    this.wall = wall;
    // le produit : obstacle pour les ingrédients à sa profondeur (ceux de
    // devant et de derrière passent devant ou derrière lui)
    this.productBody = null;
    this.engine = engine;
    this.bounds = { H, free };
    this.acc = 0;
  }

  /* Rangs, à chaque image : profondeur de chacun (m, le long de back, vers
     la caméra), hauteur de son sol à l'écran (projection du sol du décor,
     au pied du produit) et px par mètre d'ingrédient à cette profondeur.
     Derrière et à côté : un pas (rayon du produit et d'un ingrédient) ;
     devant, de un pas jusqu'à la profondeur où le sol atteint le bas de la
     scène. */
  layoutRows({ H, back, camera, center, fit, items, prod, px, scale }) {
    const { tmp } = this;
    const up = (this.upV ??= new this.THREE.Vector3()).set(0, 1, 0).applyQuaternion(camera.quaternion);
    const foot = prod.half * fit;
    const extent = Math.max(...items.map((item) => Math.max(item.size.x, item.size.z))) * scale;
    const step = (prod.halfWidth * fit + extent / 2) * 1.15;
    const dist = camera.position.distanceTo(center);
    const screenY = (d) => {
      tmp.v.copy(center).addScaledVector(back, d).addScaledVector(up, -foot).project(camera);
      return ((1 - tmp.v.y) / 2) * H;
    };
    // profondeur du bas de la scène : dichotomie (le sol descend à l'écran
    // en se rapprochant de la caméra)
    const target = H * (1 - BOTTOM);
    let lo = step;
    let hi = dist * 0.8;
    if (screenY(hi) < target) lo = hi;
    else
      for (let k = 0; k < 24; k++) {
        const mid = (lo + hi) / 2;
        if (screenY(mid) < target) lo = mid;
        else hi = mid;
      }
    const deepest = Math.max(step, lo);
    const rows = {};
    ROWS.forEach((row) => {
      const depth = row <= 1 ? row * step : step + ((deepest - step) * (row - 1)) / (FRONT - 1);
      // taille propre réduite devant : à l'écran, au plus GROW fois celle
      // du rang du produit
      const grow = dist / (dist - depth);
      const shrink = Math.min(1, GROW / grow);
      rows[row] = { depth, px: px * grow * shrink, shrink, y: screenY(depth) };
    });
    return rows;
  }

  /* Corps figé à sa place (créé mobile puis figé : matter garde ainsi la
     vraie masse, rendue au décrochage). */
  attach(item, rest, px) {
    // taille à l'écran à la profondeur de son rang
    px = this.rows[item.depth].px;
    const { Bodies, Body, Composite } = this.Matter;
    const { h, r, w } = this.shape(item, px);
    const row = item.depth;
    const collisionFilter = {
      category: CAT.item(row),
      group: 0,
      mask: CAT.wall | CAT.floor(row) | (row === 0 ? CAT.product : 0),
    };
    const options = { collisionFilter, friction: 0.6, frictionAir: 0.012, restitution: 0.3 };
    item.body = item.long
      ? Bodies.rectangle(rest.x, rest.y, w, h, { ...options, chamfer: { radius: h * 0.45 } })
      : Bodies.circle(rest.x, rest.y, r, options);
    Body.setAngle(item.body, -item.angle);
    Body.setStatic(item.body, true);
    item.body.plugin.item = item;
    Composite.add(this.engine.world, item.body);
  }

  /* Forme physique (px) : rectangle arrondi pour les longs, disque pour les
     ronds ; et sa demi-hauteur au repos, pour la poser sur son sol. */
  shape(item, px) {
    const w = item.size.x * px * 0.95;
    const h = (item.long ? Math.max(item.size.y, item.size.z) : item.size.y) * px * 0.9;
    const r = ((w + h) / 4) * 0.95;
    const a = item.angle;
    const rest = item.long ? Math.abs((w / 2) * Math.sin(a)) + Math.abs((h / 2) * Math.cos(a)) : r;
    return { h, r, rest, w };
  }

  release(body, v) {
    const { Body, Sleeping } = this.Matter;
    if (body.isStatic) Body.setStatic(body, false);
    Sleeping.set(body, false);
    const max = 45;
    Body.setVelocity(body, { x: gsap.utils.clamp(-max, max, v.x), y: gsap.utils.clamp(-max, max, v.y) });
    Body.setAngularVelocity(body, gsap.utils.clamp(-0.4, 0.4, v.x * 0.012 + gsap.utils.random(-0.08, 0.08)));
  }

  bodies() {
    return this.items.filter((item) => item.body && item.a > 0.9).map((item) => item.body);
  }

  /* Passage du curseur, de prev à cur (px de la scène, horodatés) : les
     ingrédients touchés partent dans le sens du geste. */
  sweep(prev, cur) {
    if (!this.engine || this.reduce) return;
    const dt = Math.max(cur.t - prev.t, 1);
    const v = { x: ((cur.x - prev.x) / dt) * STEP, y: ((cur.y - prev.y) / dt) * STEP };
    this.Matter.Query.ray(this.bodies(), prev, cur, 16).forEach(({ bodyA }) => {
      const body = bodyA.parent;
      // un geste lent pousse quand même un peu, en éloignant du curseur
      const away = { x: body.position.x - cur.x, y: body.position.y - cur.y };
      const n = Math.hypot(away.x, away.y) || 1;
      this.release(body, { x: v.x * 0.8 + (away.x / n) * 3, y: v.y * 0.8 + (away.y / n) * 3 - 2 });
    });
  }

  /* Tap (mobile) : pichenette vers le haut. Vrai si un ingrédient est touché. */
  flick(pt) {
    if (!this.engine || this.reduce) return false;
    const hits = this.Matter.Query.point(this.bodies(), pt);
    hits.forEach((body) => this.release(body.parent, { x: gsap.utils.random(-6, 6), y: -gsap.utils.random(14, 20) }));
    return hits.length > 0;
  }

  /* Onde de choc : on fait tourner le produit à la main (dx : px de geste
     depuis le dernier mouvement). Partie du pied du produit, elle soulève
     et écarte les ingrédients à portée, d'autant plus loin et plus fort que
     le geste est vif, en les entraînant dans le sens de la rotation. */
  shock(dx) {
    if (!this.engine || this.reduce || !this.base) return;
    const force = Math.abs(dx);
    if (force < 2) return;
    const reach = Math.min(SHOCK.reachMax, this.base.hw * 1.2 + force * SHOCK.reach);
    const speed = Math.min(SHOCK.max, force * SHOCK.speed);
    this.bodies().forEach((body) => {
      const away = { x: body.position.x - this.base.x, y: body.position.y - this.base.y };
      const d = Math.hypot(away.x, away.y) || 1;
      if (d > reach) return;
      const k = (1 - d / reach) * speed * gsap.utils.random(0.7, 1.15);
      this.release(body, {
        x: (away.x / d) * k + Math.sign(dx) * k * 0.4,
        y: -Math.abs(k) * gsap.utils.random(0.6, 1.1),
      });
    });
  }

  /* À chaque image : place du produit en grand (frame, voir CoffretReveal),
     pas de la physique, report des positions en 3D. */
  update(frame, dt) {
    const { camera, items, prod, tmp } = this;
    if (!items.length || !prod) return;
    const { H, W, back, center, free, perPixel } = frame;
    // taille du produit à l'écran (même échelle que dans render)
    const fit = Math.min(frame.half / prod.half, frame.halfWidth / prod.halfWidth);
    // ingrédients : à l'échelle du produit de référence
    const scale = Math.min(frame.half / this.ref.half, frame.halfWidth / this.ref.halfWidth) * SIZE;
    const px = scale / perPixel;
    if (!this.engine || this.bounds.H !== H || this.bounds.free !== free) {
      this.items.forEach((item) => (item.body = null));
      this.createEngine(frame);
    }
    // pied du produit, en px de la scène
    tmp.v.copy(center).project(camera);
    const base = { x: ((tmp.v.x + 1) / 2) * W, y: ((1 - tmp.v.y) / 2) * H + (prod.half * fit) / perPixel };
    const hw = (prod.halfWidth * fit) / perPixel;
    const hh = (prod.half * fit) / perPixel;
    this.base = { hw, x: base.x, y: base.y };
    // obstacle : le rectangle du produit à l'écran, refait si sa taille
    // change (redimensionner un corps statique lui rendrait une masse)
    const { Bodies, Body, Composite } = this.Matter;
    const size = `${Math.round(hw)}x${Math.round(hh)}`;
    if (this.productBody?.plugin.size !== size) {
      if (this.productBody) Composite.remove(this.engine.world, this.productBody);
      this.productBody = Bodies.rectangle(base.x, base.y - hh, 2 * hw, 2 * hh, {
        collisionFilter: { category: CAT.product, mask: CAT.item(0) },
        isStatic: true,
        plugin: { size },
      });
      Composite.add(this.engine.world, this.productBody);
    } else Body.setPosition(this.productBody, { x: base.x, y: base.y - hh });

    // rangs : profondeur (m, vers la caméra), sol à l'écran (px), échelle
    this.rows = this.layoutRows({ H, back, camera, center, fit, items, prod, px, scale });
    const floorY = (row) => this.rows[row].y;
    this.floors.forEach((floor) => Body.setPosition(floor, { x: free / 2, y: floorY(floor.plugin.row) + this.wall / 2 }));

    // demi-étendue de part et d'autre du produit, jusqu'aux bords de la zone
    const span = Math.max(hw * 2, Math.min(base.x - MARGIN.left, free - shade(frame) - MARGIN.right - base.x));
    items.forEach((item) => {
      const dx = item.u * span;
      item.depth ??= this.rowOf(item, dx, hw, px);
      const rest = { x: base.x + dx, y: floorY(item.depth) - this.shape(item, this.rows[item.depth].px).rest };
      if (!item.body) this.attach(item, rest, px);
      // figé : suit sa place (le cadrage glisse encore à l'ouverture)
      else if (item.body.isStatic) this.Matter.Body.setPosition(item.body, rest);
    });

    if (!this.reduce) {
      this.acc = Math.min(this.acc + dt * 1000, STEP * 6);
      while (this.acc >= STEP) {
        this.Matter.Engine.update(this.engine, STEP);
        this.acc -= STEP;
      }
    }

    const camQ = camera.quaternion;
    items.forEach((item) => {
      const { body, group } = item;
      const s = Math.max(item.a, 0) * scale * (this.rows[item.depth]?.shrink ?? 1);
      group.visible = s > 0.001;
      if (!group.visible) return;
      // px → point du plan face à la caméra, décalé en profondeur
      tmp.ndc.set((body.position.x / W) * 2 - 1, 1 - (body.position.y / H) * 2);
      this.ray.setFromCamera(tmp.ndc, camera);
      // plan de son rang, face à la caméra
      tmp.w.copy(center).addScaledVector(back, this.rows[item.depth].depth);
      this.plane.setFromNormalAndCoplanarPoint(back, tmp.w);
      this.ray.ray.intersectPlane(this.plane, group.position);
      // face caméra, basculé vers l'écran, tourné dans le plan comme le corps,
      // roulé sur lui-même au fil des rotations
      group.quaternion
        .copy(camQ)
        .multiply(tmp.q.setFromAxisAngle(this.axes.x, item.flat ? TILT.flat : item.long ? TILT.long : TILT.round))
        .multiply(tmp.q.setFromAxisAngle(this.axes.z, -body.angle));
      item.mesh.quaternion
        .copy(item.roll)
        .multiply(tmp.q.setFromAxisAngle(item.long ? this.axes.x : this.axes.y, item.flat ? 0 : (body.angle + item.angle) * 0.6));
      group.scale.setScalar(s);
    });
  }
}

/* Piment de landing-texmex (src/js/chilis.js) : modèle ramené à la longueur
   voulue, couché le long de X (queue à gauche, pointe à droite, ventre de
   la courbe vers le haut), centré ; corps rouge brillant, queue verte. */
function chiliNode(THREE, root, length) {
  root.updateMatrixWorld(true);
  let body;
  let stem;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    // le pédoncule est le matériau vert
    if (o.material.color.g > o.material.color.r) stem = g;
    else body = g;
  });
  const centroid = (g) => {
    const p = g.attributes.position;
    const c = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) c.add(new THREE.Vector3().fromBufferAttribute(p, i));
    return c.divideScalar(p.count);
  };
  const stemC = centroid(stem);
  // pointe : le sommet du corps le plus éloigné du pédoncule
  const p = body.attributes.position;
  const tip = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (v.distanceToSquared(stemC) > tip.distanceToSquared(stemC)) tip.copy(v);
  }
  const axis = tip.clone().sub(stemC).normalize();
  const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(axis, new THREE.Vector3(1, 0, 0)));
  const belly = centroid(body).sub(stemC).applyMatrix4(m);
  m.premultiply(new THREE.Matrix4().makeRotationX(-Math.atan2(belly.z, belly.y)));
  body.applyMatrix4(m);
  stem.applyMatrix4(m);
  const box = new THREE.Box3().setFromBufferAttribute(body.attributes.position).union(new THREE.Box3().setFromBufferAttribute(stem.attributes.position));
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const k = length / size.x;
  const fit = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z));
  body.applyMatrix4(fit);
  stem.applyMatrix4(fit);
  const node = new THREE.Group();
  node.name = 'piment';
  node.add(
    new THREE.Mesh(body, new THREE.MeshStandardMaterial({ color: 0xd9121b, metalness: 0, roughness: 0.32 })),
    new THREE.Mesh(stem, new THREE.MeshStandardMaterial({ color: 0x3d7a1c, metalness: 0, roughness: 0.6 })),
  );
  return node;
}
