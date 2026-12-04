import { gsap } from 'gsap';
// Ingrédients low-poly (un nœud par clé, à l'échelle de la scène), assemblés
// depuis le Food Kit de Kenney (CC0) : voir CLAUDE.md.
import modelUrl from '../assets/models/ingredients.glb?url';
// Piment : celui de landing-texmex (« Chili Pepper » by jeremy, Poly Pizza,
// CC BY), à la place de celui d'ingredients.glb ; ses matériaux aussi.
import chiliUrl from '../assets/models/chili.glb?url';
// Essai sur Tex-Mex : piment ridé de Charles (motion design de l'agence,
// second envoi, celui de sa scène C4D), modélisé dans Cinema 4D ; allégé
// et occlusion cuite dans Blender en couleurs de sommets : voir CLAUDE.md.
// Réglages au debugger (?debug).
import pimentUrl from '../assets/models/piment-ride.glb?url';
// Grain de sa peau : relief de la toile cirée de la scène C4D de Charles
// (GSG_MC032_A033_WaxCanvasFabricRed_normal, réduite à 1024 px).
import grainUrl from '../assets/textures/toile-ciree-normal.webp?url';
// mur du décor des fiches (recul derrière le produit)
import { LAYOUT } from './CoffretSet.js';

/**
 * Ingrédients de la fiche produit, comme les piments de landing-texmex : ils
 * apparaissent d'un coup au pied du produit affiché en grand, devant et
 * derrière lui, posés sur le sol du décor (CoffretSet). Le curseur qui en
 * touche un le décroche, il roule et saute, et décroche ceux qu'il heurte.
 * On passe au voisin ou on ferme la fiche : ils s'effacent.
 *
 * Physique en 3D (cannon-es), dans le repère du décor : celui de la caméra,
 * centré sur le produit en grand (X vers la droite de l'écran, Y vers le
 * haut, Z vers la caméra), en hauteurs de produit (demi-hauteur = 1). Le
 * sol est à y = -1, le mur du fond derrière, le produit un cylindre ; trois
 * plans invisibles passant par la caméra (bords gauche et droit de la zone
 * libre, bas de la scène) gardent les ingrédients dans le champ. Chaque
 * ingrédient est une chaîne de sphères le long de son axe (voir spheres).
 * Posés, puis la physique jouée d'avance jusqu'au repos (settle) : ils
 * dorment, figés, jusqu'à ce qu'on les touche.
 */

// Ingrédients de chaque produit (clés de PRODUCTS) : modèle et nombre,
// d'après leurs listes d'ingrédients (coffretProducts.js). Seul le piment
// d'Espelette en garde : retirés des autres fiches, dont le décor 3D
// (CoffretSet.js) suffit. Créoles : ses ingrédients sortent du tube ouvert
// (CoffretOpening.js). Pour en remettre, les modèles sont toujours dans
// ingredients.glb ; anciens réglages : legumes { ail: 20, basilic: 16,
// celeri: 12, oignon: 20, poireau: 12, thym: 16 }, herbes { basilic: 24,
// laurier: 24, romarin: 24, thym: 24 }, vanille { vanille: 48 }, indiennes
// { coriandre: 24, curcuma: 24, oignon: 24, romarin: 24 }. (Feuilles et
// brins, plats, seraient à revoir : chaîne de sphères trop épaisse.)
// products-parade : piment d'Espelette avec les piments de Charles, comme
// Tex-Mex (avant : { piment: 24 }, modèle de landing-texmex).
const INGREDIENTS = {
  piment: { 'piment-charles': 'count' },
  // essai : piments entiers de Charles (nombre : TUNE.count, ou ceux de
  // sa scène avec TUNE.charles)
  texmex: { 'piment-charles': 'count' },
};
// Piment de Charles : réglages de l'essai, modifiables au debugger (?debug,
// voir CoffretDebug.js), qui en affiche la valeur à recopier ici.
// body : longueur du corps (tige exclue) rapportée à la hauteur du tube
// (0,51 dans la scène C4D de Charles). charles : disposition de sa scène
// (CHARLES_LAYOUT, 12 piments) ; sinon tirage au sort de count piments,
// groupés au pied du produit (spread : part de la largeur disponible) et
// plutôt devant (front : 0, uniformes en profondeur ; plus, vers l'avant).
export const TUNE = { body: 0.51, charles: true, count: 14, front: 1.8, spread: 0.5 };
// Disposition de la scène C4D de Charles (saliere/SALIERE.c4d, exportée en
// glTF) : centre de chaque piment par rapport à l'axe du tube, en hauteurs
// de salière (x vers la droite, z vers la caméra), et direction de la
// pointe (heading, rad : 0 vers la droite, π/2 vers la caméra ; pitch :
// vers le haut). Couchés sur le sol, sauf quelques-uns posés sur d'autres :
// ceux qui chevauchent un piment déjà posé sont posés dessus (place).
const CHARLES_LAYOUT = [
  { heading: 0.24, pitch: -0.11, x: -0.73, z: -0.77 },
  { heading: -2.81, pitch: 0.04, x: 0.94, z: -0.58 },
  { heading: -0.85, pitch: -0.12, x: -1.2, z: -0.48 },
  { heading: -3.04, pitch: 0.01, x: -0.1, z: -0.27 },
  { heading: -1.31, pitch: -0.07, x: 0.35, z: 0.17 },
  { heading: -2.72, pitch: -0.22, x: -0.33, z: 0.25 },
  { heading: -2.05, pitch: -0.9, x: 1.34, z: 0.36 },
  { heading: 1.49, pitch: 0.02, x: 1.51, z: 0.52 },
  { heading: 1.56, pitch: -0.21, x: 0.38, z: 0.52 },
  { heading: 0.25, pitch: 0.16, x: -0.71, z: 0.55 },
  { heading: 0.55, pitch: -0.1, x: 0.82, z: 0.86 },
  { heading: 2.4, pitch: -0.14, x: -0.3, z: 1.11 },
];
// Grain de la peau (toile cirée) : répétitions sur les UV du piment,
// force du relief (léger), suivi par le vernis.
export const GRAIN = { repeat: 1, strength: 0.8 };
// Studio de Charles (Three_Softboxes_Studio1.exr, pas repris : licence
// inconnue, dépôt public) reconstitué pour les reflets des piments : une
// grande boîte à lumière au-dessus, vers la caméra, et deux bandes en
// contre-jour de part et d'autre, sur fond noir. Intensités (top, rim),
// rotation autour de la verticale (yaw, rad) par rapport à la caméra.
export const STUDIO = { on: true, rim: 4, top: 2.5, yaw: 0 };
// Ses matières : peau rouge profond sous un vernis cireux discret (clearcoat),
// reflets du studio (STUDIO, à la place de l'environnement de la scène,
// étalé sur toute la peau, qui la délavait en rose saumon) ; tige verte mate. Couleurs multipliées par
// celles des sommets (occlusion précalculée dans Blender).
export const CHARLES_SKIN = {
  skin: {
    clearcoat: 0.3,
    clearcoatRoughness: 0.2,
    color: 0x9a0a0e,
    envMapIntensity: 1,
    roughness: 0.45,
    specularIntensity: 0.6,
  },
  stem: { clearcoat: 0.3, clearcoatRoughness: 0.3, color: 0x2f6315, roughness: 0.7 },
};
// Physique (cannon-es), en hauteurs de produit et en secondes : gravité,
// rebond, frottement, amortissements (part de la vitesse perdue par
// seconde : translation, rotation).
export const PHYSICS = { damping: 0.1, friction: 0.5, gravity: 8, restitution: 0.25, spin: 0.3 };
// Piment (modèle de landing-texmex) : longueur dans la scène (m, avant
// SIZE). 0,25 : 0,28 fois la hauteur du tube à l'écran, la moyenne de
// landing-texmex (piments de 12 à 28 vmin pour une boîte de 68 vh) ; d'où
// moins de piments (24 au lieu de 112).
const CHILI = 0.25;
const CHARLES = 'piment-charles';
// piments : chaîne de sphères du corps et de la tige, à part
const CHILIS = new Set(['piment', CHARLES]);

// Taille par rapport au produit (à l'échelle réelle, ils paraissaient trop
// gros à côté du produit en grand). Entre eux, les tailles sont réelles
// (voir le script d'assemblage du modèle).
const SIZE = 0.22;
// Champ : bords de la zone libre en retrait de ces marges (px) ; à droite,
// plus large quand le volet borde la zone (grand écran : son ombre déborde).
const MARGIN = { left: 20, right: 20, shade: 24 };
// retrait du bord droit de la zone libre : le volet la borde-t-il ?
const shade = ({ W, free }) => (free < W ? MARGIN.shade : 0);
// bas du champ : à cette part de la hauteur de la scène du bas
const BOTTOM = 0.03;
// Tirage au sort (disposition de Charles décochée, piment d'Espelette) :
// mur du fond tenu à cette distance (hauteurs de produit), essais avant de
// se résoudre à poser un ingrédient sur un autre.
const DRAW = { tries: 12, wall: 0.15 };
// Moteur : pas fixe (s), pas au plus par image ; mise au repos d'avance
// (pas au plus) ; sommeil (vitesse en hauteurs de produit par seconde,
// rotation comprise, en rad/s ; durée en s). Plus bas (0,08), des piments
// se balançaient sur leur ventre sans jamais s'endormir et rampaient
// lentement vers le fond.
const STEP = 1 / 120;
const SUBSTEPS = 6;
const SETTLE = 600;
const SLEEP = { speed: 0.2, time: 0.3 };
// groupes de collision : ingrédients, décor (sol, murs, plans, produit)
const GROUP = { item: 1, set: 2 };
// Durées (s) de l'apparition (pop) et de la disparition, tous d'un coup :
// une cascade n'apportait pas grand-chose.
const APPEAR = { duration: 0.4 };
const VANISH = { duration: 0.25 };
// Gestes, vitesses en hauteurs de produit par seconde. Passage du curseur :
// part de la vitesse du geste transmise, saut, plafond ; tap : saut (min,
// max) et écart latéral.
const SWEEP = { gain: 0.8, lift: 1.5, max: 12 };
const FLICK = { jump: [3.5, 5], side: 1.5 };
// Onde de choc quand on fait tourner le produit à la main : portée (px) et
// vitesse (px par image) par pixel de geste, plafonds (comme du temps de
// la physique 2D : convertis à la profondeur du produit).
const SHOCK = { max: 20, reach: 16, reachMax: 700, speed: 0.7 };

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
  constructor({ THREE, camera, loader, reduce, ref, renderer, scene }) {
    Object.assign(this, { THREE, camera, reduce, ref, renderer, scene });
    this.items = [];
    this.world = null;
    this.ray = new THREE.Raycaster();
    this.tmp = { inv: new THREE.Quaternion(), ndc: new THREE.Vector2(), q: new THREE.Quaternion(), v: new THREE.Vector3() };
    this.ready = Promise.all([
      loader.loadAsync(modelUrl),
      loader.loadAsync(chiliUrl),
      loader.loadAsync(pimentUrl),
      import('cannon-es'),
      new THREE.TextureLoader().loadAsync(grainUrl),
    ]).then(([gltf, chili, charles, CANNON, grain]) => {
      this.CANNON = CANNON;
      // modèles et dimensions (m), dans leur pose de repos
      this.models = {};
      gltf.scene.children.forEach((node) => (this.models[node.name] = { node }));
      // piment de landing-texmex, à sa taille relative (couché le long de X)
      this.models.piment = { node: chiliNode(THREE, chili.scene, CHILI) };
      // piment de Charles : taille rapportée au tube (TUNE.body), portée
      // par le nœud pour que le debugger la change sans reconstruire
      this.materials = Object.fromEntries(
        Object.entries(CHARLES_SKIN).map(([k, v]) => [k, new THREE.MeshPhysicalMaterial({ metalness: 0, vertexColors: true, ...v })]),
      );
      grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
      grain.colorSpace = THREE.NoColorSpace;
      grain.repeat.setScalar(GRAIN.repeat);
      Object.assign(this.materials.skin, { clearcoatNormalMap: grain, normalMap: grain });
      this.regrain();
      this.models[CHARLES] = { node: chiliNode(THREE, charles.scene.getObjectByName('piment'), 1, null, this.materials) };
      this.rescale();
      this.studio();
    });
  }

  /* Grain de la peau (GRAIN), refait au debugger. */
  regrain() {
    const { skin } = this.materials;
    skin.normalMap.repeat.setScalar(GRAIN.repeat);
    skin.normalScale.setScalar(GRAIN.strength);
    skin.clearcoatNormalScale.setScalar(GRAIN.strength);
  }

  /* Taille du piment de Charles : corps de TUNE.body fois la hauteur du
     tube. Le tube remplit la hauteur du cadre (2 × frame.half), un
     ingrédient y est à l'échelle frame.half / ref.half × SIZE (voir
     update) : longueur de modèle voulue, body × 2 × ref.half / SIZE. */
  rescale() {
    const model = this.models[CHARLES];
    model.node.scale.setScalar((TUNE.body * 2 * this.ref.half) / SIZE / model.node.userData.bodyLength);
    model.spheres = null;
  }

  /* Studio (STUDIO) : boîtes à lumière autour d'une pièce noire, cuites
     en carte d'environnement (PMREM) pour les matières du piment de
     Charles. Repère du studio : +Z vers la caméra, +Y en haut (tourné
     vers la caméra à chaque image, voir update). Refait au debugger. */
  studio() {
    const { THREE, materials } = this;
    if (!STUDIO.on) {
      Object.values(materials).forEach((m) => (m.envMap = null));
      return;
    }
    const room = new THREE.Scene();
    const box = (w, h, power, x, y, z) => {
      const light = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(power), side: THREE.DoubleSide }),
      );
      light.position.set(x, y, z);
      light.lookAt(0, 0, 0);
      room.add(light);
    };
    // grande boîte au-dessus, vers la caméra ; bandes en contre-jour
    box(6, 4, STUDIO.top, 0, 3.2, 1.6);
    box(0.9, 1.8, STUDIO.rim, -3.2, 1, -2.6);
    box(0.9, 1.8, STUDIO.rim, 3.2, 1, -2.6);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const target = pmrem.fromScene(room, 0.03);
    pmrem.dispose();
    room.traverse((o) => o.isMesh && (o.geometry.dispose(), o.material.dispose()));
    this.studioTarget?.dispose();
    this.studioTarget = target;
    Object.values(materials).forEach((m) => {
      m.envMap = target.texture;
      m.needsUpdate = true;
    });
  }

  /* Rejoue l'apparition sur la dernière fiche (debugger). */
  replay() {
    if (this.last) this.show(this.last);
  }

  /* Ingrédients du produit. Ils sont posés et mis au repos à
     la première image (build), une fois le cadrage connu. */
  async show(prod) {
    this.clear();
    const list = INGREDIENTS[prod.key];
    if (!list) return;
    this.last = prod;
    const token = (this.token = {});
    await this.ready;
    if (token !== this.token) return;
    this.prod = prod;
    const { THREE } = this;
    const rnd = seeded(prod.i + 1);
    // types en alternance (ordre des types tiré au sort), pour que les mêmes
    // ne se regroupent pas
    const charles = TUNE.charles && list[CHARLES];
    const types = Object.entries(list)
      .map(([key, n]) => [key, key === CHARLES && charles ? CHARLES_LAYOUT.length : typeof n === 'string' ? TUNE[n] : n])
      .sort(() => rnd() - 0.5);
    const keys = [];
    for (let k = 0; keys.length < types.reduce((sum, [, n]) => sum + n, 0); k++) {
      types.forEach(([key, n]) => k < n && keys.push(key));
    }
    let spots = 0;
    this.items = keys
      .filter((key) => this.models[key])
      .map((key) => {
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
        const spot = key === CHARLES && charles ? CHARLES_LAYOUT[spots++] : null;
        // tirages faits ici, une fois : même disposition si le moteur est
        // refait (fenêtre redimensionnée)
        return { a: 0, body: null, draws: Array.from({ length: 4 + 2 * DRAW.tries }, rnd), group, key, spot };
      });
    if (this.reduce) this.items.forEach((item) => (item.a = 1));
  }

  /* Pop de tous à la fois (une fois posés). */
  appear() {
    if (this.reduce) return;
    gsap.to(this.items, { a: 1, duration: APPEAR.duration, ease: 'back.out(2)' });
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
    });
  }

  clear() {
    gsap.killTweensOf(this.items);
    this.items.forEach((item) => this.scene.remove(item.group));
    this.items = [];
    this.world = null;
    this.prod = null;
  }

  /* Chaîne de sphères d'un modèle (unités du nœud, échelle du nœud
     comprise) : chaque partie découpée en tranches le long de sa plus
     grande dimension, une sphère par tranche, au centre de ses sommets, du
     rayon qui les englobe dans la tranche, gardée dans la longueur.
     Piments : le corps, puis la tige à part (sans elle, retombé dessus, il
     l'enfonçait dans le sol). Ronds : une seule sphère. */
  spheres(key) {
    const model = this.models[key];
    if (model.spheres) return model.spheres;
    const { THREE } = this;
    const parts = [];
    model.node.updateMatrixWorld(true);
    model.node.traverse((o) => {
      if (!o.isMesh) return;
      const points = [];
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
      parts.push(points);
    });
    const chain = (points) => {
      const box = new THREE.Box3().setFromPoints(points);
      const size = box.getSize(new THREE.Vector3()).toArray();
      const axis = size.indexOf(Math.max(...size));
      const [u, w] = [0, 1, 2].filter((k) => k !== axis);
      const length = size[axis];
      const thick = (size[u] + size[w]) / 2;
      const n = length < thick * 1.4 ? 1 : Math.min(10, Math.round(length / (thick * 0.6)));
      const min = box.min.getComponent(axis);
      const spheres = [];
      for (let k = 0; k < n; k++) {
        const lo = min + (length * k) / n;
        const hi = lo + length / n;
        const slice = points.filter((p) => p.getComponent(axis) >= lo && p.getComponent(axis) <= hi);
        if (!slice.length) continue;
        const c = slice.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(slice.length);
        let r = n === 1 ? Math.max(...size) / 2 : 0;
        slice.forEach((p) => (r = Math.max(r, Math.hypot(p.getComponent(u) - c.getComponent(u), p.getComponent(w) - c.getComponent(w)))));
        r *= 0.92;
        c.setComponent(axis, n === 1 ? box.getCenter(new THREE.Vector3()).getComponent(axis) : gsap.utils.clamp(min + r, min + length - r, (lo + hi) / 2));
        spheres.push({ c, r });
      }
      return spheres;
    };
    // piments : corps (premier maillage) et tige ; sinon, un seul bloc
    const groups = CHILIS.has(key) ? parts : [parts.flat()];
    return (model.spheres = groups.flatMap(chain));
  }

  /* Champ, dans le repère du décor (hauteurs de produit) : la caméra à
     camZ sur l'axe, plans (normale vers l'intérieur, point) du sol, du mur
     du fond, des bords de la zone libre et du bas de la scène. Le produit
     est sur l'axe de la caméra, au milieu de la zone libre (voir
     CoffretReveal). */
  field(frame, unit) {
    const { THREE } = this;
    const { H, free, perPixel } = frame;
    const camZ = this.camera.position.distanceTo(frame.center) / unit;
    const k = perPixel / unit;
    const left = -(free / 2 - MARGIN.left) * k;
    const right = (free / 2 - shade(frame) - MARGIN.right) * k;
    const bottom = -(H / 2 - BOTTOM * H) * k;
    const cam = new THREE.Vector3(0, 0, camZ);
    const plane = (x, y, z, at) => ({ n: new THREE.Vector3(x, y, z).normalize(), at });
    return {
      bottom,
      camZ,
      left,
      planes: [
        plane(0, 1, 0, new THREE.Vector3(0, -1, 0)),
        plane(0, 0, 1, new THREE.Vector3(0, 0, -LAYOUT.wall)),
        plane(camZ, 0, left, cam),
        plane(-camZ, 0, -right, cam),
        plane(0, camZ, bottom, cam),
      ],
      right,
    };
  }

  /* Moteur et ingrédients posés, pour ce cadrage : chaque ingrédient à sa
     place (disposition de Charles, ou tirée au sort), remonté s'il en
     chevauche un autre (posé dessus), puis la physique jouée jusqu'au
     repos ; tous endormis. */
  build(frame, unit, scale) {
    const { CANNON, THREE, items } = this;
    const field = this.field(frame, unit);
    const radius = this.prod.halfWidth / this.prod.half;
    this.limits = field;
    const world = new CANNON.World({ allowSleep: true, gravity: new CANNON.Vec3(0, -PHYSICS.gravity, 0) });
    Object.assign(world.defaultContactMaterial, { friction: PHYSICS.friction, restitution: PHYSICS.restitution });
    const fixed = (shape, at, q) => {
      const body = new CANNON.Body({ collisionFilterGroup: GROUP.set, collisionFilterMask: GROUP.item, mass: 0, shape });
      body.position.set(at.x, at.y, at.z);
      if (q) body.quaternion.set(q.x, q.y, q.z, q.w);
      world.addBody(body);
    };
    const normal = new THREE.Vector3(0, 0, 1); // d'un plan cannon
    field.planes.forEach(({ at, n }) => fixed(new CANNON.Plane(), at, new THREE.Quaternion().setFromUnitVectors(normal, n)));
    fixed(new CANNON.Cylinder(radius, radius, 2, 24), new THREE.Vector3());

    // place libre ? sphères (repère du décor) d'un ingrédient à pos, q
    const k = scale / unit;
    const placed = [];
    const ballsOf = (item, pos, q) =>
      this.spheres(item.key).map(({ c, r }) => ({ c: c.clone().multiplyScalar(k).applyQuaternion(q).add(pos), r: r * k }));
    const overlaps = (balls) =>
      placed.some((other) => other.some((b) => balls.some((a) => a.c.distanceTo(b.c) < a.r + b.r)));
    // dans le champ, hors du produit, posé au sol (ou au-dessus)
    const fit = (item, pos, q) => {
      for (let pass = 0; pass < 4; pass++) {
        let balls = ballsOf(item, pos, q);
        field.planes.forEach(({ at, n }) => {
          const depth = Math.max(0, ...balls.map(({ c, r }) => r - n.dot(c.clone().sub(at))));
          if (depth > 0) pos.addScaledVector(n, depth);
        });
        balls = ballsOf(item, pos, q);
        balls.forEach(({ c, r }) => {
          const d = Math.hypot(c.x, c.z);
          if (c.y - r < 1 && d < radius + r) pos.add(new THREE.Vector3(c.x, 0, c.z).normalize().multiplyScalar(radius + r - d));
        });
      }
      return pos;
    };
    const floor = (item, pos, q) => {
      const low = Math.min(...ballsOf(item, new THREE.Vector3(), q).map(({ c, r }) => c.y - r));
      pos.y = -1 - low + 0.002;
      return pos;
    };
    // sur un autre : remonté par petits pas jusqu'à ne plus rien chevaucher
    const stack = (item, pos, q) => {
      for (let s = 0; s < 200 && overlaps(ballsOf(item, pos, q)); s++) pos.y += 0.02;
      return pos;
    };
    // profondeur du bas du champ sur le sol (le sol y passe sous la scène)
    const front = field.bottom < -1 ? (field.camZ * (1 + field.bottom)) / field.bottom : 0;
    const back = -LAYOUT.wall + DRAW.wall;
    const count = items.length;

    items.forEach((item, i) => {
      const d = item.draws;
      let pos;
      let q;
      if (item.spot) {
        // disposition de Charles : cap autour de la verticale, pente, ventre
        // de côté (couché, il est stable)
        const { heading, pitch, x, z } = item.spot;
        q = new THREE.Quaternion()
          .setFromAxisAngle(new THREE.Vector3(0, 1, 0), -heading)
          .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch))
          .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (d[0] < 0.5 ? 1 : -1) * Math.PI * (0.5 + (d[1] - 0.5) * 0.2)));
        pos = fit(item, floor(item, new THREE.Vector3(2 * x, 0, 2 * z), q), q);
        stack(item, pos, q);
      } else {
        // tirage : couché (cap au hasard, ventre de côté) ; emplacements
        // réguliers en largeur, profondeur plutôt devant (front)
        q = new THREE.Quaternion()
          .setFromAxisAngle(new THREE.Vector3(0, 1, 0), d[0] * Math.PI * 2)
          .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (d[1] < 0.5 ? 1 : -1) * Math.PI * 0.5));
        const spread = item.key === CHARLES ? TUNE.spread : 1;
        const bias = item.key === CHARLES ? TUNE.front : 0.3;
        for (let t = 0; t < DRAW.tries; t++) {
          const [a, b] = d.slice(4 + 2 * t, 6 + 2 * t);
          const z = back + (Math.max(front, radius) - back) * b ** (1 / (1 + bias));
          // largeur du champ à cette profondeur
          const w = (field.camZ - z) / field.camZ;
          const u = (-1 + (2 / count) * (((i + t * 0.37) % count) + 0.5 + (a - 0.5) * 0.8)) * spread;
          const x = u < 0 ? -u * field.left * w : u * field.right * w;
          pos = fit(item, floor(item, new THREE.Vector3(x, 0, z), q), q);
          if (!overlaps(ballsOf(item, pos, q))) break;
        }
        stack(item, pos, q);
      }
      placed.push(ballsOf(item, pos, q));
      item.at = pos;
      const body = new CANNON.Body({
        allowSleep: true,
        angularDamping: PHYSICS.spin,
        collisionFilterGroup: GROUP.item,
        collisionFilterMask: GROUP.item | GROUP.set,
        linearDamping: PHYSICS.damping,
        mass: 1,
        sleepSpeedLimit: SLEEP.speed,
        sleepTimeLimit: SLEEP.time,
      });
      this.spheres(item.key).forEach(({ c, r }) => body.addShape(new CANNON.Sphere(r * k), new CANNON.Vec3(c.x * k, c.y * k, c.z * k)));
      body.position.set(pos.x, pos.y, pos.z);
      body.quaternion.set(q.x, q.y, q.z, q.w);
      world.addBody(body);
      item.body = body;
    });

    // mis au repos d'avance : à l'apparition, ils sont déjà posés
    for (let s = 0; s < SETTLE && items.some(({ body }) => body.sleepState !== CANNON.Body.SLEEPING); s++) world.step(STEP);
    items.forEach(({ body }) => {
      body.sleep();
      body.interpolatedPosition.copy(body.position);
      body.interpolatedQuaternion.copy(body.quaternion);
    });
    this.world = world;
  }

  /* Ingrédients touchables (assez visibles). */
  bodies() {
    return this.items.filter((item) => item.body && item.a > 0.9).map((item) => item.body);
  }

  /* Rayon de la caméra par un point de la scène (px), dans le repère du
     décor : ingrédient touché (corps et point), ou null. */
  pick({ x, y }) {
    const { CANNON, view, tmp } = this;
    if (!view) return null;
    tmp.ndc.set((x / view.W) * 2 - 1, 1 - (y / view.H) * 2);
    this.ray.setFromCamera(tmp.ndc, this.camera);
    const { direction, origin } = this.ray.ray;
    const from = tmp.v.copy(origin).sub(view.center).divideScalar(view.unit).applyQuaternion(view.inv);
    const dir = direction.clone().applyQuaternion(view.inv);
    const to = from.clone().addScaledVector(dir, view.field.camZ * 3);
    const result = new CANNON.RaycastResult();
    const touchable = this.bodies();
    const hit = this.world.raycastClosest(
      new CANNON.Vec3(from.x, from.y, from.z),
      new CANNON.Vec3(to.x, to.y, to.z),
      { collisionFilterMask: GROUP.item, skipBackfaces: true },
      result,
    );
    return hit && touchable.includes(result.body) ? { body: result.body, point: result.hitPointWorld } : null;
  }

  /* Hauteurs de produit par pixel à la profondeur z. */
  perPixelAt(z) {
    const { field, perPixel } = this.view;
    return (perPixel * (field.camZ - z)) / field.camZ;
  }

  /* Lance un ingrédient : vitesse (hauteurs de produit par seconde, repère
     du décor), un peu de rotation au hasard. */
  throw(body, v) {
    const len = Math.hypot(v.x, v.y, v.z);
    const k = len > SWEEP.max ? SWEEP.max / len : 1;
    body.wakeUp();
    body.velocity.set(v.x * k, v.y * k, v.z * k);
    const spin = () => gsap.utils.random(-6, 6);
    body.angularVelocity.set(spin(), spin(), spin());
  }

  /* Passage du curseur, de prev à cur (px de la scène, horodatés) : les
     ingrédients touchés partent dans le sens du geste (rayons le long du
     geste, tous les 12 px). */
  sweep(prev, cur) {
    if (!this.world || this.reduce) return;
    const dt = Math.max(cur.t - prev.t, 1) / 1000;
    const steps = Math.min(8, Math.ceil(Math.hypot(cur.x - prev.x, cur.y - prev.y) / 12));
    const done = new Set();
    for (let s = 1; s <= steps; s++) {
      const hit = this.pick({ x: prev.x + ((cur.x - prev.x) * s) / steps, y: prev.y + ((cur.y - prev.y) * s) / steps });
      if (!hit || done.has(hit.body)) continue;
      done.add(hit.body);
      const pp = this.perPixelAt(hit.body.position.z);
      const vx = ((cur.x - prev.x) / dt) * pp * SWEEP.gain;
      const vy = (-(cur.y - prev.y) / dt) * pp * SWEEP.gain;
      // un geste lent pousse quand même un peu, en éloignant du curseur
      const away = Math.sign(hit.body.position.x - hit.point.x) || 1;
      this.throw(hit.body, { x: vx + away * 0.8, y: Math.max(vy, 0) + SWEEP.lift, z: gsap.utils.random(-0.5, 0.5) });
    }
  }

  /* Tap (mobile) : pichenette vers le haut. Vrai si un ingrédient est touché. */
  flick(pt) {
    if (!this.world || this.reduce) return false;
    const hit = this.pick(pt);
    if (!hit) return false;
    const side = () => gsap.utils.random(-FLICK.side, FLICK.side);
    this.throw(hit.body, { x: side(), y: gsap.utils.random(...FLICK.jump), z: side() });
    return true;
  }

  /* Onde de choc : on fait tourner le produit à la main (dx : px de geste
     depuis le dernier mouvement). Partie de l'axe du produit, elle soulève
     et écarte les ingrédients à portée, d'autant plus loin et plus fort que
     le geste est vif, en les entraînant dans le sens de la rotation. */
  shock(dx) {
    if (!this.world || this.reduce) return;
    const force = Math.abs(dx);
    if (force < 2) return;
    const pp = this.perPixelAt(0);
    const radius = this.prod.halfWidth / this.prod.half;
    const reach = Math.min(SHOCK.reachMax * pp, radius * 1.2 + force * SHOCK.reach * pp);
    const speed = Math.min(SHOCK.max, force * SHOCK.speed) * 60 * pp;
    this.bodies().forEach((body) => {
      const { x, z } = body.position;
      const d = Math.hypot(x, z) || 1;
      if (d > reach) return;
      const k = (1 - d / reach) * speed * gsap.utils.random(0.7, 1.15);
      this.throw(body, { x: (x / d) * k + Math.sign(dx) * k * 0.4, y: k * gsap.utils.random(0.6, 1.1), z: (z / d) * k });
    });
  }

  /* À chaque image : place du produit en grand (frame, voir CoffretReveal),
     pas de la physique, report des positions en 3D. */
  update(frame, dt) {
    const { camera, items, prod, tmp } = this;
    if (!items.length || !prod) return;
    const { H, W, back, center, free } = frame;
    // studio du piment de Charles tourné vers la caméra (autour de la
    // verticale) : la grande boîte reste devant, au-dessus
    Object.values(this.materials).forEach((m) => (m.envMapRotation.y = Math.atan2(back.x, back.z) + STUDIO.yaw));
    // demi-hauteur du produit en grand (unité du décor, même échelle que
    // dans render) ; ingrédients à l'échelle du produit de référence
    const unit = prod.half * Math.min(frame.half / prod.half, frame.halfWidth / prod.halfWidth);
    const scale = Math.min(frame.half / this.ref.half, frame.halfWidth / this.ref.halfWidth) * SIZE;
    // moteur refait si le cadrage change (fenêtre redimensionnée)
    const key = [H, W, free, (scale / unit).toFixed(4)].join();
    if (!this.world || this.built !== key) {
      const first = !this.world;
      this.build(frame, unit, scale);
      this.built = key;
      if (first) this.appear();
    }
    const camQ = camera.quaternion;
    this.view = { H, W, center, field: this.limits, inv: tmp.inv.copy(camQ).invert(), perPixel: frame.perPixel / unit, unit };

    if (!this.reduce) this.world.step(STEP, Math.min(dt, 0.1), SUBSTEPS);

    items.forEach((item) => {
      const { body, group } = item;
      const s = Math.max(item.a, 0) * scale;
      group.visible = s > 0.001;
      if (!group.visible) return;
      const p = body.interpolatedPosition;
      const q = body.interpolatedQuaternion;
      group.position.set(p.x, p.y, p.z).multiplyScalar(unit).applyQuaternion(camQ).add(center);
      group.quaternion.copy(camQ).multiply(tmp.q.set(q.x, q.y, q.z, q.w));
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
  node.userData.bodyLength = bodySize.x * k;
  node.add(
    new THREE.Mesh(body, materials?.skin ?? new THREE.MeshStandardMaterial({ color: 0xd9121b, metalness: 0, roughness: 0.32 })),
    new THREE.Mesh(stem, materials?.stem ?? new THREE.MeshStandardMaterial({ color: 0x3d7a1c, metalness: 0, roughness: 0.6 })),
  );
  return node;
}
