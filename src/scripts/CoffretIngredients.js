import { gsap } from 'gsap';
// Ingrédients low-poly (un nœud par clé, à l'échelle de la scène), assemblés
// depuis le Food Kit de Kenney (CC0) : voir CLAUDE.md.
import modelUrl from '../assets/models/ingredients.glb?url';
// Piment : celui de landing-texmex (« Chili Pepper » by jeremy, Poly Pizza,
// CC BY), à la place de celui d'ingredients.glb ; ses matériaux aussi.
import chiliUrl from '../assets/models/chili.glb?url';
// Essai sur Tex-Mex : piment entier et rondelles de Charles (motion design
// de l'agence), modélisés dans Cinema 4D ; couleurs posées dans Blender,
// rondelles allégées et tournées face à la caméra : voir CLAUDE.md.
import pimentCharlesUrl from '../assets/models/piment-charles.glb?url';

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
  // essai : piments entiers et rondelles de Charles
  texmex: {
    'piment-charles': 10,
    ...Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`rondelle-${i + 1}`, 2])),
  },
};
// Rondelles : ronds, mais face coupée vers l'écran ; elles tournent dans
// leur plan en roulant (pas sur elles-mêmes, on perdrait la coupe), un peu
// de biais pour qu'on voie leur épaisseur.
const DISC = (key) => key.startsWith('rondelle-');
// Piment de Charles et ses rondelles : grossis d'autant par rapport au
// piment d'Espelette (à volume de corps égal, droit et fin, il paraissait
// bien plus petit).
const CHARLES = 1.2;
// Ses matières (moins « plastique ») : textures de Charles (couleur et
// relief, cuites dans Blender : atlas pour les rondelles, peau ridée en
// motif répété pour le piment entier), sous un vernis cireux discret aux
// reflets doux (clearcoat) ; chair et graines mates. Vernis plus lisse et
// plus présent (0,5, rugosité 0,08), peau plus satinée (0,45) : reflets
// blancs sur chaque bosse, aspect mouillé, verni. Reflets de
// l'environnement atténués (envMapIntensity, specularIntensity) : étalés sur
// toute la peau, ils la délavaient en rose saumon ; de même un voile en
// lumière rasante (sheen), retiré. Couleurs multipliées par celles des
// sommets (occlusion précalculée dans Blender).
const SKIN = {
  flesh: { roughness: 0.75 },
  skin: {
    clearcoat: 0.3,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.35,
    roughness: 0.55,
    specularIntensity: 0.6,
  },
  stem: { clearcoat: 0.3, clearcoatRoughness: 0.3, color: 0x2f6315, roughness: 0.7 },
};
// Piment entier : sa peau en motif répété (Seamless chili de Charles),
// telle quelle, tirait vers le rose terne, marbrée comme de la viande crue.
// Teinte rouge profond (color, linéaire : 0x8a0510) modulée par le rouge de
// la texture, rapporté à sa moyenne (mean), à contraste réduit (contrast :
// part des variations gardée) ; relief de la texture (relief) à pleine
// force, le vernis le suivant (clearcoatNormalMap). Les rondelles gardent l'atlas tel quel.
const BODY = { color: [0.254, 0.0015, 0.005], contrast: 0.5, gain: 1.25, mean: 0.3945, relief: 1 };
const DISC_YAW = 0.5;
// Piment (modèle de landing-texmex) : longueur dans la scène (m, avant
// SIZE). 0,25 : 0,28 fois la hauteur du tube à l'écran, la moyenne de
// landing-texmex (piments de 12 à 28 vmin pour une boîte de 68 vh) ; d'où
// moins de piments (24 au lieu de 112).
const CHILI = 0.25;
// couchés le long de X (sinon debout, ronds) ; plats : feuilles et brins,
// inclinés vers l'écran pour être vus de face, sans rouler sur eux-mêmes
const FLAT = new Set(['basilic', 'coriandre', 'laurier', 'romarin', 'thym']);
const LONG = new Set([...FLAT, 'celeri', 'curcuma', 'gingembre', 'piment', 'piment-charles', 'poireau', 'vanille']);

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
// Ceux d'un même rang se heurtent, sauf les paires qui se chevauchent au
// décrochage (posés en tas, ils s'écarteraient en explosant) : elles
// s'ignorent jusqu'à s'être séparées (ignore, voir release et settle).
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
    this.ready = Promise.all([
      loader.loadAsync(modelUrl),
      loader.loadAsync(chiliUrl),
      loader.loadAsync(pimentCharlesUrl),
      import('matter-js'),
    ]).then(([gltf, chili, charles, Matter]) => {
      this.Matter = Matter.default ?? Matter;
      // paires ignorées (filtre de collision : ignore, voir release)
      const { Detector } = this.Matter;
      const canCollide = Detector.canCollide;
      Detector.canCollide = (a, b) => !a.ignore?.has(b) && canCollide(a, b);
      // modèles et dimensions (m), dans leur pose de repos
      this.models = {};
      const sizeOf = (node) => new THREE.Box3().setFromObject(node).getSize(new THREE.Vector3());
      gltf.scene.children.forEach((node) => {
        this.models[node.name] = { node, size: sizeOf(node) };
      });
      // piment de landing-texmex, à sa taille relative (couché le long de X)
      const node = chiliNode(THREE, chili.scene, CHILI);
      this.models.piment = { node, size: sizeOf(node) };
      // piment de Charles : volume de corps (tige exclue) de celui
      // d'Espelette, × CHARLES ; ses rondelles à la même échelle que lui
      // (tailles relatives du modèle)
      // textures du modèle (couleur, relief), reprises sur nos matières
      const textures = {};
      charles.scene.traverse((o) => {
        if (!o.isMesh) return;
        const { map, name, normalMap, normalScale } = o.material;
        textures[{ 'piment-interieur': 'flesh', 'piment-peau': 'skin' }[name]] = { map, normalMap, normalScale };
      });
      const skin = Object.fromEntries(
        Object.entries(SKIN).map(([k, v]) => [k, new THREE.MeshPhysicalMaterial({ metalness: 0, vertexColors: true, ...textures[k], ...v })]),
      );
      // le vernis (clearcoat) a sa propre normale, celle de la géométrie
      // sans normal map : lisse, ses reflets nets recouvraient le relief
      // de la peau (aspect plastique). Il suit désormais le même relief.
      skin.skin.clearcoatNormalMap = skin.skin.normalMap;
      skin.skin.clearcoatNormalScale = skin.skin.normalScale.clone();
      const body = skin.skin.clone();
      body.normalScale = skin.skin.normalScale.clone().multiplyScalar(BODY.relief);
      body.clearcoatNormalScale = body.normalScale.clone();
      body.onBeforeCompile = (shader) => {
        const [r, g, b] = BODY.color;
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          diffuseColor.rgb = vec3(${r}, ${g}, ${b}) * ${BODY.gain.toFixed(3)}
            * mix(1.0, diffuseColor.r / ${BODY.mean.toFixed(4)}, ${BODY.contrast.toFixed(3)});`,
        );
      };
      const whole = chiliNode(THREE, charles.scene.getObjectByName('piment'), CHILI, node.userData.bulk * CHARLES, { ...skin, skin: body });
      this.models['piment-charles'] = { node: whole, size: sizeOf(whole) };
      charles.scene.children
        .filter((n) => DISC(n.name))
        .forEach((n) => {
          // la quantification range un décalage et une échelle dans le
          // nœud : on les garde, on met à l'échelle et on recentre autour
          n.traverse((o) => {
            if (o.isMesh) o.material = o.material.name === 'piment-interieur' ? skin.flesh : skin.skin;
          });
          const inner = new THREE.Group().add(n);
          inner.scale.setScalar(whole.userData.scale);
          inner.position.copy(new THREE.Box3().setFromObject(inner).getCenter(new THREE.Vector3()).negate());
          const group = new THREE.Group().add(inner);
          group.name = n.name;
          this.models[n.name] = { node: group, size: sizeOf(group) };
        });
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
        const disc = DISC(key);
        const roll = flat ? (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 0.5 : rnd() * Math.PI * 2;
        if (disc) {
          mesh.quaternion
            .setFromAxisAngle(this.axes.y, (rnd() - 0.5) * 2 * DISC_YAW)
            .multiply(new THREE.Quaternion().setFromAxisAngle(this.axes.z, roll));
        } else mesh.quaternion.setFromAxisAngle(long ? this.axes.x : this.axes.y, roll);
        const reach = disc ? this.reach(key, mesh.quaternion) : 0;
        return {
          a: 0,
          angle: long ? (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 0.5 : (rnd() - 0.5) * 0.4,
          body: null,
          disc,
          group,
          reach,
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
    const order = [...this.items].sort((a, b) => Math.abs(a.u) - Math.abs(b.u));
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

  /* Rondelle : distance (m, modèle à l'échelle 1) de son centre à son point
     le plus bas à l'écran, une fois basculée vers l'écran et tournée de
     biais, au pire des angles de roulement. Rayon de son disque physique :
     au rayon du modèle, la tranche descendait sous le sol. */
  reach(key, roll) {
    const { THREE } = this;
    const model = this.models[key];
    if (!model.points) {
      model.points = [];
      model.node.updateMatrixWorld(true);
      model.node.traverse((o) => {
        if (!o.isMesh) return;
        const p = o.geometry.attributes.position;
        for (let i = 0; i < p.count; i += 3) model.points.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
      });
    }
    const tilt = new THREE.Quaternion().setFromAxisAngle(this.axes.x, TILT.round);
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    let reach = 0;
    for (let k = 0; k < 16; k++) {
      q.setFromAxisAngle(this.axes.z, (k / 16) * Math.PI * 2).premultiply(tilt).multiply(roll);
      model.points.forEach((p) => (reach = Math.max(reach, -v.copy(p).applyQuaternion(q).y)));
    }
    return reach;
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
     n'importe lequel ; de préférence un rang où il ne chevauche aucun des
     ingrédients déjà placés (sinon, posés l'un dans l'autre, ils restent
     enlacés au repos). */
  rowOf(item, dx, hw, px) {
    const touching = Math.abs(dx) < hw + item.size.x * px * 0.4;
    const allowed = touching ? ROWS.filter((row) => row) : ROWS;
    const free = allowed.filter((row) =>
      this.items.every(
        (other) => other === item || other.depth !== row || Math.abs(other.dx - dx) > ((other.size.x + item.size.x) / 2) * px * GROW,
      ),
    );
    const rows = free.length ? free : allowed;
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
      mask: CAT.wall | CAT.floor(row) | CAT.item(row) | (row === 0 ? CAT.product : 0),
    };
    const options = { collisionFilter, friction: 0.6, frictionAir: 0.012, restitution: 0.3 };
    item.body = item.long
      ? Bodies.rectangle(rest.x, rest.y, w, h, { ...options, chamfer: { radius: h * 0.45 } })
      : Bodies.circle(rest.x, rest.y, r, options);
    Body.setAngle(item.body, -item.angle);
    Body.setStatic(item.body, true);
    item.body.plugin.item = item;
    // sur le filtre du corps : matter copie celui des options
    Object.assign(item.body.collisionFilter, { body: item.body, ignore: new Set() });
    Composite.add(this.engine.world, item.body);
  }

  /* Forme physique (px) : rectangle arrondi pour les longs, disque pour les
     ronds ; et sa demi-hauteur au repos, pour la poser sur son sol. */
  shape(item, px) {
    const w = item.size.x * px * 0.95;
    const h = (item.long ? Math.max(item.size.y, item.size.z) : item.size.y) * px * 0.9;
    // rondelles : disque jusqu'à leur point bas réel (bord net ; réduit
    // comme les autres ronds, elles s'enfonçaient dans le sol)
    const r = item.disc ? item.reach * px : ((w + h) / 4) * 0.95;
    const a = item.angle;
    const rest = item.long ? Math.abs((w / 2) * Math.sin(a)) + Math.abs((h / 2) * Math.cos(a)) : r;
    return { h, r, rest, w };
  }

  release(body, v) {
    const { Body, Collision, Sleeping } = this.Matter;
    if (body.isStatic) {
      // chevauchements du moment : ignorés jusqu'à séparation (settle)
      const f = body.collisionFilter;
      this.items.forEach(({ body: other }) => {
        if (!other || other === body || other.collisionFilter.category !== f.category) return;
        if (!Collision.collides(body, other)) return;
        f.ignore.add(other.collisionFilter);
        other.collisionFilter.ignore.add(f);
      });
      Body.setStatic(body, false);
    }
    Sleeping.set(body, false);
    const max = 45;
    Body.setVelocity(body, { x: gsap.utils.clamp(-max, max, v.x), y: gsap.utils.clamp(-max, max, v.y) });
    Body.setAngularVelocity(body, gsap.utils.clamp(-0.4, 0.4, v.x * 0.012 + gsap.utils.random(-0.08, 0.08)));
  }

  /* Paires ignorées (release) qui se sont séparées : elles se heurtent de
     nouveau. */
  settle() {
    const { Bounds } = this.Matter;
    this.items.forEach(({ body }) => {
      const f = body?.collisionFilter;
      f?.ignore.forEach((g) => {
        if (Bounds.overlaps(body.bounds, g.body.bounds)) return;
        f.ignore.delete(g);
        g.ignore.delete(f);
      });
    });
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
      item.dx = dx;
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
      this.settle();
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
        .multiply(tmp.q.setFromAxisAngle(item.long ? this.axes.x : this.axes.y, item.flat || item.disc ? 0 : (body.angle + item.angle) * 0.6));
      group.scale.setScalar(s);
    });
  }
}

/* Piment de landing-texmex (src/js/chilis.js) : modèle ramené à la longueur
   voulue, couché le long de X (queue à gauche, pointe à droite, ventre de
   la courbe vers le haut), centré ; corps rouge brillant, queue verte.
   bulk : à la place de la longueur, volume du corps à atteindre (racine
   cubique de sa boîte), pour un piment d'autres proportions ; materials :
   { skin, stem } à la place des matériaux de landing-texmex. */
function chiliNode(THREE, root, length, bulk, materials) {
  root.updateMatrixWorld(true);
  let body;
  let stem;
  root.traverse((o) => {
    if (!o.isMesh) return;
    // attributs en flottants d'abord : quantifiés (entiers normalisés,
    // optimize), la transformation serait écrêtée à [-1, 1] (tiges étirées
    // en longues baguettes)
    const g = o.geometry.clone();
    ['position', 'normal'].forEach((name) => {
      const a = g.getAttribute(name);
      if (!a || a.array instanceof Float32Array) return;
      const f = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
      g.setAttribute(name, new THREE.BufferAttribute(f, 3));
    });
    g.applyMatrix4(o.matrixWorld);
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
  const bodySize = new THREE.Box3().setFromBufferAttribute(body.attributes.position).getSize(new THREE.Vector3());
  const cube = Math.cbrt(bodySize.x * bodySize.y * bodySize.z);
  const k = bulk ? bulk / cube : length / size.x;
  const fit = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z));
  body.applyMatrix4(fit);
  stem.applyMatrix4(fit);
  const node = new THREE.Group();
  node.name = 'piment';
  // facteur appliqué au modèle d'origine (pour mettre d'autres pièces du
  // même fichier à la même échelle)
  node.userData.scale = k;
  node.userData.bulk = cube * k;
  node.add(
    new THREE.Mesh(body, materials?.skin ?? new THREE.MeshStandardMaterial({ color: 0xd9121b, metalness: 0, roughness: 0.32 })),
    new THREE.Mesh(stem, materials?.stem ?? new THREE.MeshStandardMaterial({ color: 0x3d7a1c, metalness: 0, roughness: 0.6 })),
  );
  return node;
}
