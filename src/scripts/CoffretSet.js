// Toile cirée de la scène C4D de Charles (GSG_MC032_A033_WaxCanvasFabricRed,
// réduite à 1024 px) : relief (le même que le grain des piments) et
// variations de teinte (couleur de base en gris, ramenée autour de 0,92).
import clothNormalUrl from '../assets/textures/toile-ciree-normal.webp?url';
import clothTintUrl from '../assets/textures/toile-ciree-teinte.webp?url';

/**
 * Décor 3D des fiches produit, d'après le slide Tex-Mex « Tous les sels de
 * mer sont iodés » : mur et sol en crépi, faisceau de lumière en diagonale
 * sur le mur, le produit posé au sol avec son ombre. Une couleur par
 * produit (`WALLS`), d'après son étiquette ; fondue au passage d'une fiche
 * à sa voisine.
 *
 * Construit dans le repère de la caméra, autour du produit en grand (sur
 * l'axe de la caméra, voir CoffretReveal) : X vers la droite de l'écran,
 * Y vers le haut, -Z vers le fond. Tout est en hauteurs de produit (H),
 * recalculé à chaque image : le décor suit le cadrage. Il apparaît en fondu
 * avec la fiche (visibilité = avancement de la fiche du produit).
 */

// Couleur du mur par produit (sRGB) : teinte de l'étiquette, sombre et
// saturée comme le rouge du slide Tex-Mex. Sol, rebond et ambiance en
// découlent (`SHADES`).
const WALLS = {
  creoles: 0x0d4f48, // vert d'eau
  'fleur-de-sel': 0x4a1258, // violet
  'gros-sel': 0x121d55, // bleu nuit
  herbes: 0x2f4a12, // vert
  indiennes: 0x8a5a08, // ocre
  legumes: 0x6e2a10, // terre cuite
  moulu: 0x0b4a85, // bleu
  piment: 0x5a0f1e, // bordeaux
  // Tex-Mex : d'abord le rouge du slide (0x7a0811), qui virait à l'orangé
  // sous le faisceau ; teinte poussée vers le rose framboise du mur de
  // Charles (`image (2).png` : 189, 60, 77 éclairé), le rebond suit
  texmex: 0x7a0329, // éclairé : 223, 80, 98 (vérifié, Playwright)
  vanille: 0x3a2c52, // prune
};
// Teintes dérivées du mur, réglées sur le Tex-Mex (sol 0x8c0a13, rebond
// 0xff2a1a, ciel 0xff8a80, sol de l'ambiance 0x5a0008) : sol un peu plus
// clair que le mur, rebond et ciel saturés à la luminosité donnée, sol de
// l'ambiance assombri.
export const SHADES = { bounce: 0.55, floor: 1.15, ground: 0.74, sky: 0.75 };
// Mise en place, en hauteurs de produit : recul du mur derrière le produit,
// étendue des plans.
export const LAYOUT = { size: 60, wall: 2.6 };
// Mur et sol en toile cirée (sinon crépi) : taille d'un carreau de texture
// en hauteurs de produit, force du relief, rugosité (celle de la carte de
// Charles, quasi uniforme : pas de carte), variations de teinte.
export const CLOTH = { normal: 1, on: true, roughness: 0.67, tile: 2.5, tint: true };
// Faisceau : spot projeté à travers une bande diagonale (« cookie ») ; place
// de la source et de sa cible, ouverture, intensités.
export const BEAM = { angle: 0.95, intensity: 14, penumbra: 0.15, source: [-2.4, 5.5, 2.5], target: [0.6, 0.6, -2.6] };
// Rebond et ambiance faibles, comme la scène de Charles (ombre du mur
// presque noire) : d'abord 0,7 et 0,25, ombre bien plus claire que la sienne.
export const AMBIENT = { bounce: 0.2, fill: 0.05 };
// Le produit sous le faisceau : couleur ramenée à cette part (sinon
// l'étiquette, claire, sature et rosit sous la lumière chaude).
export const TONE = { product: 0.72 };
// Lumière générale de la scène (soleil, environnement) atténuée d'autant
// quand le décor est là : sinon elle éclaire le mur uniformément et noie
// le faisceau.
// D'abord 0,75 et 0,85 : leurs restes éclairaient encore l'ombre du mur.
export const DIM = { environment: 0.97, sun: 1 };

export default class CoffretSet {
  constructor({ THREE, scene, sun }) {
    Object.assign(this, { THREE, scene, sun });
    this.base = { environment: scene.environmentIntensity, sun: sun.intensity };
    this.walls = Object.fromEntries(Object.entries(WALLS).map(([k, c]) => [k, new THREE.Color(c)]));
    this.color = new THREE.Color();
    this.hsl = {};
    const group = new THREE.Group();
    group.visible = false;
    scene.add(group);
    this.group = group;

    // crépi : bruit en relief, répété
    const bump = noiseTexture(THREE, 256);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(14, 14);
    // toile cirée : textures créées tout de suite (chargées ensuite), pour
    // que le préchauffage compile déjà les bons shaders
    const loader = new THREE.TextureLoader();
    const cloth = (url) => {
      const texture = loader.load(url);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.colorSpace = THREE.NoColorSpace;
      texture.anisotropy = 8;
      return texture;
    };
    const normal = cloth(clothNormalUrl);
    const tint = cloth(clothTintUrl);
    this.cloth = { bump, normal, tint };
    // un jeu de textures par plan : répétitions différentes (même image)
    const material = (clone) =>
      new THREE.MeshStandardMaterial({
        bumpScale: 1.5,
        envMapIntensity: 0.2,
        roughness: 0.88,
        transparent: true,
        userData: { normal: clone ? normal.clone() : normal, tint: clone ? tint.clone() : tint },
      });
    const plane = new THREE.PlaneGeometry(1, 1);
    this.wall = new THREE.Mesh(plane, material(false));
    this.floor = new THREE.Mesh(plane, material(true));
    this.dress();
    this.floor.rotation.x = -Math.PI / 2;
    [this.wall, this.floor].forEach((m) => {
      m.receiveShadow = true;
      group.add(m);
    });

    // faisceau : spot à motif (bande diagonale floue), portant les ombres
    const beam = new THREE.SpotLight(0xfff1e0, 0, 0, BEAM.angle, BEAM.penumbra, 0);
    beam.map = bandTexture(THREE, 512);
    beam.castShadow = true;
    beam.shadow.mapSize.set(1024, 1024);
    beam.shadow.bias = -0.0004;
    beam.shadow.radius = 5;
    group.add(beam, beam.target);
    this.beam = beam;
    // ambiance : rebond rouge depuis le sol, et un peu de lumière générale
    this.bounce = new THREE.PointLight(0xffffff, 0, 0, 0);
    this.fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 0);
    group.add(this.bounce, this.fill);
  }

  /* Matière du mur et du sol : toile cirée ou crépi (CLOTH.on). Refait au
     debugger. */
  dress() {
    [this.wall, this.floor].forEach(({ material: m }) => {
      const on = CLOTH.on;
      m.bumpMap = on ? null : this.cloth.bump;
      m.normalMap = on ? m.userData.normal : null;
      m.map = on && CLOTH.tint ? m.userData.tint : null;
      m.normalScale.setScalar(CLOTH.normal);
      m.roughness = on ? CLOTH.roughness : 0.88;
      m.needsUpdate = true;
    });
  }

  /* À chaque image. camera ; center : centre du produit en grand (monde) ;
     products : { H (demi-hauteur en grand, monde), detail (avancement de
     sa fiche, 0 à 1), key, node }. Deux fiches à la fois au passage d'un
     produit à son voisin : couleur et hauteur pondérées par l'avancement. */
  update({ camera, center, products }) {
    const { group } = this;
    let visibility = 0;
    let H = 0;
    const color = this.color.setRGB(0, 0, 0);
    products.forEach((prod) => {
      this.tone(prod.node, prod.detail);
      const wall = this.walls[prod.key];
      if (!wall || prod.detail <= 0) return;
      visibility += prod.detail;
      H += prod.H * prod.detail;
      color.r += wall.r * prod.detail;
      color.g += wall.g * prod.detail;
      color.b += wall.b * prod.detail;
    });
    if (visibility > 0) {
      H /= visibility;
      color.multiplyScalar(1 / visibility);
      visibility = Math.min(visibility, 1);
    }
    this.scene.environmentIntensity = this.base.environment * (1 - DIM.environment * visibility);
    this.sun.intensity = this.base.sun * (1 - DIM.sun * visibility);
    group.visible = visibility > 0.001;
    if (!group.visible) return;
    this.paint(color);
    group.position.copy(center);
    group.quaternion.copy(camera.quaternion);

    // sol au pied du produit, mur derrière lui ; plans assez grands pour
    // couvrir le cadre, quel que soit le décentrement de l'objectif
    // sol prolongé jusque sous la caméra : un produit bas (fleur de sel) la
    // met loin en hauteurs de produit, et on voyait le bord du sol
    // sol arrêté au pied du mur : pendant le fondu, mur et sol sont
    // translucides, et la partie du sol cachée derrière le mur se voyait au
    // travers (bande plus sombre sous l'horizon, à l'ouverture comme à la
    // fermeture de la fiche)
    const size = LAYOUT.size * H;
    const near = Math.max(3 * H, center.distanceTo(camera.position) + H);
    const back = -LAYOUT.wall * H;
    this.floor.position.set(0, -H, (near + back) / 2);
    this.floor.scale.set(size, near - back, 1);
    this.wall.position.set(0, -H + size / 2, back);
    this.wall.scale.set(size, size, 1);
    [this.wall, this.floor].forEach((m) => (m.material.opacity = visibility));
    // toile : carreaux de CLOTH.tile hauteurs de produit ; sur le sol,
    // calés au pied du mur (sa profondeur varie avec le recul de la caméra)
    if (CLOTH.on) {
      const across = LAYOUT.size / CLOTH.tile;
      const deep = (near - back) / (CLOTH.tile * H);
      ['normal', 'tint'].forEach((k) => {
        this.wall.material.userData[k].repeat.set(across, across);
        const t = this.floor.material.userData[k];
        t.repeat.set(across, deep);
        t.offset.set(0, Math.ceil(deep) - deep);
      });
    }

    const at = (v, out) => out.set(v[0] * H, v[1] * H, v[2] * H);
    at(BEAM.source, this.beam.position);
    at(BEAM.target, this.beam.target.position);
    this.beam.intensity = BEAM.intensity * visibility;
    const cam = this.beam.shadow.camera;
    if (cam.far !== 30 * H) {
      cam.near = 0.5 * H;
      cam.far = 30 * H;
      cam.updateProjectionMatrix();
    }
    this.bounce.position.set(0.6 * H, -0.9 * H, 2.2 * H);
    this.bounce.intensity = AMBIENT.bounce * visibility;
    this.fill.intensity = AMBIENT.fill * visibility;
  }

  /* Mur, sol et lumières colorés d'après la couleur du mur. */
  paint(wall) {
    const { hsl } = this;
    this.wall.material.color.copy(wall);
    this.floor.material.color.copy(wall).multiplyScalar(SHADES.floor);
    this.fill.groundColor.copy(wall).multiplyScalar(SHADES.ground);
    wall.getHSL(hsl);
    this.bounce.color.setHSL(hsl.h, 1, SHADES.bounce);
    this.fill.color.setHSL(hsl.h, 1, SHADES.sky);
  }

  /* Produit assombri sous le faisceau (couleurs d'origine gardées, sur le
     matériau : il peut être partagé). Sous-arbres marqués noTone épargnés
     (ingrédients de l'ouverture des Créoles). */
  tone(node, visibility) {
    if (!node || visibility === node.userData.tone) return;
    node.userData.tone = visibility;
    const k = 1 - (1 - TONE.product) * visibility;
    const walk = (o) => {
      if (o.userData.noTone) return;
      if (o.isMesh) {
        const m = o.material;
        m.userData.baseColor ??= m.color.clone();
        m.color.copy(m.userData.baseColor).multiplyScalar(k);
      }
      o.children.forEach(walk);
    };
    walk(node);
  }
}

/* Bruit gris (relief du crépi). */
function noiseTexture(THREE, n) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const v = 110 + Math.random() * 60;
    img.data.set([v, v, v, 255], i * 4);
  }
  ctx.putImageData(img, 0, 0);
  // adoucit le grain (deux passes de flou léger)
  ctx.filter = 'blur(0.8px)';
  ctx.drawImage(canvas, 0, 0);
  return new THREE.CanvasTexture(canvas);
}

/* Motif du faisceau : une large bande claire en diagonale, bords flous, sur
   fond sombre (un peu de lumière diffuse autour). */
function bandTexture(THREE, n) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgb(20,20,20)';
  ctx.fillRect(0, 0, n, n);
  ctx.save();
  ctx.translate(n / 2, n / 2);
  ctx.rotate(-0.75);
  ctx.filter = `blur(${n * 0.006}px)`;
  ctx.fillStyle = '#fff';
  ctx.fillRect(-n, -n * 0.07, 2 * n, n * 0.14);
  ctx.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
