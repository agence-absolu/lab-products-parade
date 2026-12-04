import { gsap } from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import modelUrl from '../assets/models/coffret-40-ans.glb?url';
import CoffretFocus from './CoffretFocus.js';
import CoffretIngredients from './CoffretIngredients.js';
import CoffretOpening from './CoffretOpening.js';
import CoffretSet from './CoffretSet.js';
import { DETAILS, SITE } from './coffretProducts.js';

/**
 * Jeu des 40 ans : le coffret du visuel du brief, en Three.js. Reprise de la
 * seconde section de la démo before-after, avec une autre fin : le coffret
 * ouvert, les produits défilent en grand (à la manière d'agrumeafarm.it ;
 * maquettes Figma « Terre de sel - AO Website », nœuds 83:4133 et 89:4260).
 *
 * Le modèle (coffret-40-ans.glb) est fait dans Blender :
 * work/40-ans-coffret/blender/coffret-40-ans.blend (hors dépôt). Il contient
 * « Coffret », « Couvercle » et un nœud par produit, nommé par sa clé
 * (PRODUCTS). Chaque produit est modélisé debout, face avant vers +Z, et
 * couché dans sa case par la seule rotation de son nœud. Unités : mètres.
 *
 * Tout l'état de la scène découle d'un seul avancement p (0 → 1), joué au
 * clic sur le bouton « Ouvrir le coffret » ou sur la boîte, rejoué à
 * l'envers pour la refermer ; pas de scroll ni d'épinglage. Il a deux parts
 * qui s'enchaînent, chacune à son rythme (getter p) : le couvercle
 * (state.lid), puis la sortie des produits et leur mise en défilé
 * (state.scene). Fermée, la boîte entrouvre son couvercle au survol.
 * 0 → 0,27   le couvercle se soulève et file vers la gauche, hors du cadre ;
 *            la colonne de texte (à droite) s'efface ;
 * 0,2 → 0,6  dès que le couvercle a dégagé la boîte (il finit sa course hors
 *            du cadre), les produits sortent tout droit de leurs cases, puis
 *            se tournent vers l'écran en faisant un tour sur eux-mêmes ;
 * 0,32 → 0,8 ils prennent leur place dans le défilé, en grand, sur toute la
 *            largeur ; une fois le dernier produit sorti de sa case
 *            (0,5 → 0,7), le coffret descend tout droit hors du cadre.
 * L'avancement s'arrête là (END) : pas de temps mort en fin d'ouverture ni
 * au début de la fermeture.
 * À la fermeture, le texte revient une fois le coffret remonté à sa place,
 * les produits en route vers leurs cases (is-parade, retiré dans render).
 *
 * Défilé (PARADE) : une boucle sans fin, les produits posés sur une vague
 * fixe à l'écran, inclinés dans les deux sens ; ils s'y déplacent au glisser,
 * à la molette (horizontale ou verticale) et aux flèches du clavier, avec
 * élan, puis se calent sur le produit le plus proche du centre. Pendant le
 * mouvement, ils penchent dans le sens contraire, comme entraînés. Clic sur
 * un produit de côté : il vient au centre ; sur le produit central : sa
 * fiche. Les noms ne sont pas affichés : boutons masqués, pour le clavier
 * et les lecteurs d'écran (atteint, le produit vient au centre ; validé,
 * sa fiche).
 *
 * Fiche produit : les autres reculent et disparaissent, le produit vient en
 * grand à gauche et tourne lentement, un volet arrive par la droite
 * (contenu : coffretProducts.js). Flèches pour passer au voisin (le défilé
 * le suit, caché), Échap ou clic à côté pour fermer ; scroll bloqué.
 * Sur grand écran, la scène couvre toute la section. Fermée, le coffret se
 * cadre dans la colonne de gauche (décalage de vue, setViewOffset) ; ouvert,
 * l'axe de la caméra glisse au centre de la section pour le défilé, puis,
 * pendant la fiche, au milieu de la zone libre à gauche du volet
 * (décentrement d'objectif) : le produit en grand est sur l'axe, vu de face.
 */

// Défilé, dans l'ordre (maquette 89:4260) : échelle et nom affiché. Fiche
// (textes, page sur le site) : coffretProducts.js, même clé.
// Échelles réglées pour un défilé homogène, d'après les tubes aromatisés
// (354 × 147 px dans le défilé à 1440 × 780) : sel moulu (mêmes proportions,
// plus grand) ramené à leur hauteur ; pot vanille, sachet de gros sel et
// boîte de fleur de sel, plus larges, ramenés près de leur surface
// (hauteur × largeur). Le défilé seulement : la fiche cadre le produit à sa
// taille propre.
const PRODUCTS = [
  { key: 'moulu', name: 'Sel moulu', scale: 0.86 },
  { key: 'herbes', name: 'Herbes<br>bio', scale: 1 },
  { key: 'legumes', name: 'Légumes herbes<br>bio', scale: 1 },
  { key: 'piment', name: 'Piment d’Espelette<br>bio', scale: 1 },
  { key: 'texmex', name: 'Tex-Mex', scale: 1 },
  { key: 'creoles', name: 'Créoles', scale: 1 },
  { key: 'indiennes', name: 'Indiennes', scale: 1 },
  { key: 'vanille', name: 'Fleur de sel<br>vanille', scale: 1.1 },
  { key: 'gros-sel', name: 'Gros sel', scale: 0.62 },
  { key: 'fleur-de-sel', name: 'Fleur de sel', scale: 1 },
];

// Part du couvercle dans p, et durées (s) : couvercle à l'ouverture et à la
// fermeture ; suite (sortie et rangement des produits) jouée après lui à
// l'ouverture (play), rembobinée avant lui à la fermeture (rewind). Les
// phases ont leur propre easing, les avancements sont donc linéaires.
const LID = { close: 1.2, open: 1.5, share: 0.3 };
const SCENE = { play: 3.2, rewind: 1.5 };

// Défilé, en part de la hauteur de la scène : hauteur d'un tube, pas entre
// deux produits (bornés en part de la largeur sur écran étroit), centre de
// la file (un peu au-dessus du milieu : les noms et le bouton dessous).
// Vague fixe à l'écran : amplitude (part de la hauteur), longueur (en pas),
// déphasage. Inclinaison des produits (rad, positive vers la gauche), dans
// les deux sens comme sur agrumeafarm.it : une part liée à la place à l'écran
// (roll : amplitude, longueur d'onde en pas, elle évolue quand ils
// défilent), une dérive lente propre à chaque produit (drift : amplitude,
// vitesses extrêmes en rad/s) et une légère bascule avant-arrière (pitch).
// Mouvement : rattrapage de la cible
// en scrub (s), élan au lâcher (en pas, borné), molette (pas par pixel
// défilé, élan du calage), inclinaison et rotation propres selon la vitesse
// (rad par pas/s, bornées). start : produit au centre à l'ouverture.
const PARADE = {
  amplitude: 0.07,
  center: 0.05,
  flick: 0.3,
  // rattrapage de la cible (s, easing) : le défilé ne suit ni le doigt ni
  // la molette au pixel près, il les rejoint. Réglage d'agrumeafarm.it
  // (Lenis : duration 1,2, easing 1,001 − 2^(−10t), soit expo.out) : 90 %
  // du chemin en 0,4 s, puis une longue approche ; avec l'inertie d'un pavé
  // tactile (chaque événement relance le rattrapage), ≈ 2 s ressenties
  scrub: { duration: 1.2, ease: 'expo.out' },
  height: 0.53,
  lean: { max: 0.35, perSpeed: 0.09 },
  length: 2.6,
  maxSpacing: 0.62,
  phase: 0.6,
  drift: { amplitude: 0.08, speed: [0.22, 0.4] },
  pitch: 0.07,
  roll: { amplitude: 0.17, length: 3.4 },
  spacing: 0.38,
  start: 2,
  // calage final (settleParade) : durée (s) bornée, selon la distance
  // (produits) ; en deçà de flick produits d'élan au lâcher, calage doux
  settle: { flick: 0.5, max: 1, min: 0.5, perProduct: 0.8 },
  swing: { max: 0.6, perSpeed: 0.18 },
  wheel: { bias: 0.35, snap: 160 },
};
// Caméra : vue plongeante de trois quarts, comme le visuel vu de dessus.
const VIEW = { elevation: 55, yaw: 8 };
// Coffret 45,4 × 47 × 9 cm (cases ajustées aux produits, à 3 mm près),
// couvercle 3 cm ; écart entre les deux une fois ouvert.
const BOX = { depth: 0.47, gap: 0.06, height: 0.09, lid: 0.03, width: 0.454 };

// Sortie des produits, en part de p (0,1 de p ≈ 0,46 s) : chacun part en
// décalé (`step`, ≈ 0,1 s, pour qu'on lise la cascade) et enchaîne trois
// gestes qui se chevauchent, pour ne jamais marquer d'arrêt : il sort de
// sa case (lift), se redresse (rise, qui commence quand il est assez haut
// pour ne pas toucher les parois) et rejoint le défilé (travel, lancé avant
// la fin du redressement). Le tour sur lui-même (turn) court du
// redressement à l'arrivée, ≈ 1,5 s : un tour entier, pas un demi, sans
// quoi il finirait de dos. Chaque geste : début et longueur, relatifs au
// départ du produit.
const OUT = {
  lift: [0, 0.1],
  rise: [0.06, 0.2],
  // le couvercle a dégagé le bord gauche de la boîte (il était à 0,33 :
  // ≈ 0,7 s d'attente, couvercle déjà hors du cadre)
  start: 0.2,
  step: 0.022,
  travel: [0.12, 0.28],
  turn: [0.06, 0.34],
};

// Easings : sinus pour la sortie et le redressement (vitesse max 1,6 × la
// moyenne, contre 3 × pour le cubique), arrivée dans le défilé qui démarre
// en douceur et freine longuement.
gsap.registerPlugin(CustomEase);
const soft = (t) => (1 - Math.cos(Math.PI * t)) / 2;
const settle = CustomEase.create('coffretSettle', 'M0,0 C0.4,0 0.2,1 1,1');

// Le survol s'active dès que le dernier produit est arrivé à l'œil (98 % du
// trajet).
const outStart = (i) => OUT.start + i * OUT.step;
const ARRIVED = (() => {
  let t = 0;
  while (settle(t) < 0.98) t += 0.005;
  return outStart(PRODUCTS.length - 1) + OUT.travel[0] + t * OUT.travel[1];
})();
// Fin de l'ouverture : le dernier produit au bout de son trajet. state.scene
// s'arrête à la valeur correspondante (SCENE_END < 1) : rien ne se joue
// au-delà, ce serait du temps mort.
// Sortie du coffret par le bas : une fois le dernier produit hors de sa
// case (fin de son lift).
const LEAVE = outStart(PRODUCTS.length - 1) + OUT.lift[0] + OUT.lift[1];
const END = outStart(PRODUCTS.length - 1) + OUT.travel[0] + OUT.travel[1];
const SCENE_END = (END - LID.share) / (1 - LID.share);
// Mise en avant au survol, vers la caméra (m). Pas de lévitation : les
// produits restent immobiles dans le défilé (essayée, retirée).
const FOCUS = 0.1;
// Glisser vertical : bascule du produit vers l'écran pour en voir le dessus
// ou le dessous, bornée (rad), puis retour en douceur au relâchement.
const TILT = { max: 0.55, perPixel: 0.008, settle: 1.2 };
// Fiche produit : durée (s) d'ouverture, hauteur du produit en part de
// l'écran (grand écran / mobile), distance en part de celle du défilé,
// et recul des autres produits (m) ; sa rotation : LAP.
// Le produit est borné en hauteur (part de l'écran) et en largeur (part de
// la zone libre à gauche du volet) : les boîtes larges ne débordent pas.
// Ingrédients de la fiche (CoffretIngredients.js) : ils apparaissent à cette
// part de la transition, le produit presque arrivé en grand.
const INGREDIENTS_AT = 0.75;
// Grain du carton (coffret et couvercle), d'après le visuel HD : fibres
// fines et patine plus large, à peine perceptibles. amount : variation de
// la couleur (±, relative) ; scale : répétitions de la texture par mètre
// (256 px : environ 1 mm par pixel) ; fine, patina : part de chaque
// composante dans la texture.
const GRAIN = { amount: 0.27, fine: 0.55, patina: 0.3, scale: 3.6 };
const DETAIL = { depth: 0.8, duration: 0.9, height: 0.62, heightCompact: 0.6, recede: 0.25, width: 0.45 };
// Dans la fiche, un seul tour (s) : lent de face, au départ comme à
// l'arrivée, vite sur le verso (deux fois la vitesse moyenne), arrêt en
// douceur de face. Angle : 2π (u − sin 2πu / 2π), u = temps / durée.
const LAP = 7;
const lapAngle = (t) => {
  const u = clamp(t / LAP);
  return Math.PI * 2 * u - Math.sin(Math.PI * 2 * u);
};

// Loader : durée (s) d'un remplissage complet du tube de sel, au plus vite
// (progress) ; triche assumée pour qu'on voie l'animation.
const LOADER = { fill: 1.4 };

// Qualité (setQuality) : densité de pixels (plafonnée à celle de l'écran)
// et part de la taille des cartes d'ombre, du plus beau au plus léger ; rien
// qui recompile les shaders (antialiasing et type d'ombres restent).
// Par défaut, niveau 0 fixe : l'ajustement automatique (adaptQuality) n'est
// pas encore au point, il ne joue qu'avec ?qualite=auto ; ?qualite=n fige le
// niveau n (comparaisons).
// Ajustement : médiane du temps entre deux images, sur window images (ou
// span ms, au moins 10 images : une machine à 5 images/s n'attend pas 12 s),
// mesurée seulement page active (focus : une autre application qui travaille
// ralentit aussi les images) et delay ms après les derniers préchauffages.
// On descend d'un cran après strikes mesures d'affilée au-delà de budget (ms,
// ≈ 45 images/s) ; un cran qui ne fait pas gagner 10 % est annulé, et l'on
// s'arrête là (limite ailleurs : processeur, fréquence plafonnée par le
// navigateur).
// Hors focus, la scène n'est rendue qu'une image sur idle (le reste de
// l'ordinateur respire) ; coffret fermé et immobile, plus du tout.
const QUALITY = {
  budget: 22,
  delay: 1000,
  idle: 2,
  levels: [
    { pixelRatio: 2, shadow: 1 },
    { pixelRatio: 1.5, shadow: 1 },
    { pixelRatio: 1, shadow: 0.5 },
  ],
  span: 2000,
  strikes: 2,
  window: 60,
};

const SCROLL_KEYS = [' ', 'ArrowDown', 'ArrowUp', 'End', 'Home', 'PageDown', 'PageUp'];

const clamp = (v) => Math.min(1, Math.max(0, v));
// écart signé dans la boucle de n produits, ramené à [-n/2, n/2)
const wrap = (x, n) => ((((x + n / 2) % n) + n) % n) - n / 2;
const WIDE = '(min-width: 900px)';
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const phase = (p, start, length, fn = ease) => fn(clamp((p - start) / length));

export default class CoffretReveal {
  constructor(container) {
    this.container = container;
    this.stage = container.querySelector('[data-coffret="stage"]');
    this.namesLayer = container.querySelector('[data-coffret="names"]');
    this.reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // lid, scene : les deux parts de p (voir le getter) ; tease : couvercle
    // entrouvert au survol de la boîte fermée ; detail : fiche produit
    // ouverte (les autres produits s'effacent)
    const done = this.reduce ? 1 : 0;
    this.state = { detail: 0, lid: done, scene: done * SCENE_END, tease: 0 };
    this.visible = false;

    // bouton d'ouverture : actif tout de suite, l'avancement attend le modèle
    this.toggleButton = container.querySelector('[data-coffret="toggle"]');
    this.open = this.reduce;
    this.toggleButton.addEventListener('click', () => this.toggle());
    this.toggleButton.addEventListener('pointerenter', () => this.tease(true));
    this.toggleButton.addEventListener('pointerleave', () => this.tease(false));
    // défilé ouvert sur grand écran : le texte s'efface, ce bouton referme
    this.closeButton = container.querySelector('[data-coffret="close-box"]');
    this.closeButton.addEventListener('click', () => this.toggle());
    this.wideQuery = window.matchMedia(WIDE);
    this.wideQuery.addEventListener('change', () => this.syncInert());
    // défilé : avancement (en produits, sans borne : la boucle est faite au
    // placement), cible vers laquelle il glisse, vitesse lissée (produits/s)
    this.parade = { offset: PARADE.start, target: PARADE.start, vel: 0 };
    // scrub : chaque nouvelle cible relance le rattrapage (PARADE.scrub),
    // sans à-coup si la cible change en route
    this.scrubTo = gsap.quickTo(this.parade, 'offset', { duration: this.reduce ? 0 : PARADE.scrub.duration, ease: PARADE.scrub.ease });

    // fiche produit : volet, flèches, fermeture
    this.text = container.querySelector('.CoffretReveal-text');
    this.panel = container.querySelector('[data-coffret="panel"]');
    this.panelBody = container.querySelector('[data-coffret="panel-body"]');
    this.current = null;
    // état de départ (ouvert d'emblée si mouvements réduits) : maintenant que
    // texte, bouton du bas et volet sont connus
    this.updateToggle();
    container.querySelector('[data-coffret="close"]').addEventListener('click', () => this.closeDetail());
    container.querySelector('[data-coffret="prev"]').addEventListener('click', () => this.stepDetail(-1));
    container.querySelector('[data-coffret="next"]').addEventListener('click', () => this.stepDetail(1));
    this.panel.addEventListener('keydown', (e) => this.panelKeys(e));
    // scroll de la page bloqué pendant la fiche (la scène en grand partirait
    // de l'écran), sauf dans le volet lui-même s'il défile
    const block = (e) => {
      if (!this.current) return;
      if (e.type !== 'keydown' && this.panelBody.contains(e.target)) return;
      if (e.type === 'keydown' && (this.panel.contains(e.target) || !SCROLL_KEYS.includes(e.key))) return;
      e.preventDefault();
    };
    ['wheel', 'touchmove', 'keydown'].forEach((type) => window.addEventListener(type, block, { passive: false }));
    // Échap et flèches au niveau de la fenêtre : après un clic dans la scène,
    // le focus n'est plus dans le volet
    window.addEventListener('keydown', (e) => {
      // défilé : flèches gauche/droite d'un produit à l'autre
      if (!this.current) {
        if (this.p < ARRIVED || this.panel.contains(e.target)) return;
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        if (e.target.closest?.('input, textarea, select')) return;
        e.preventDefault();
        this.stepParade(e.key === 'ArrowLeft' ? -1 : 1);
        return;
      }
      if (e.key === 'Escape') this.closeDetail();
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        this.stepDetail(e.key === 'ArrowLeft' ? -1 : 1);
      }
    });
    // annonce du produit affiché quand on passe au voisin
    this.live = document.createElement('p');
    this.live.className = 'visually-hidden';
    this.live.setAttribute('aria-live', 'polite');
    this.panel.append(this.live);

    new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
    }).observe(container);

    this.init().catch((error) => {
      console.error('Coffret 3D :', error);
      this.ready();
    });
  }

  /* Avancement du chargement (0 à 1), pour le tube de sel du loader :
     modules, puis téléchargement du modèle (le gros du temps), puis
     préchauffage. Le remplissage le suit à vitesse bornée (LOADER.fill :
     durée d'un remplissage complet) : on le voit monter même si tout est
     déjà en cache. Renvoie le tween, qui se résout quand il a rattrapé. */
  progress(value) {
    this.shown ??= { value: 0 };
    const { shown } = this;
    return gsap.to(shown, {
      duration: this.reduce ? 0 : Math.max(0, value - shown.value) * LOADER.fill,
      ease: 'none',
      onUpdate: () => this.container.style.setProperty('--CoffretReveal-progress', shown.value.toFixed(3)),
      overwrite: true,
      value: Math.max(value, shown.value),
    });
  }

  /* Fin du chargement : le loader s'efface, la scène apparaît. */
  ready() {
    this.container.classList.add('is-ready');
    this.stage.removeAttribute('aria-busy');
  }

  async init() {
    const [THREE, { GLTFLoader }, { MeshoptDecoder }, { RoomEnvironment }] = await Promise.all([
      import('three'),
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/libs/meshopt_decoder.module.js'),
      import('three/addons/environments/RoomEnvironment.js'),
    ]);
    this.THREE = THREE;
    this.progress(0.1);

    // ── Rendu ─────────────────────────────────────────────────────────────
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = 'CoffretReveal-canvas';
    this.stage.prepend(renderer.domElement);
    this.renderer = renderer;
    // flou de premier plan des fiches à ingrédients (CoffretFocus.js)
    this.focus = new CoffretFocus({ THREE, renderer });

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();

    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-0.5, 1.4, 0.7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 6;
    sun.shadow.bias = -0.0005;
    Object.assign(sun.shadow.camera, { bottom: -0.9, far: 4, left: -0.9, right: 0.9, top: 0.9 });
    scene.add(sun);

    // sol invisible qui ne garde que les ombres, sur le fond lilas de la page ;
    // sans écriture de profondeur : il masquerait le sol du décor des fiches
    // (CoffretSet.js), dessiné après lui (bande lilas au pied du mur)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ depthWrite: false, opacity: 0.18 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    this.floor = floor;

    // ── Modèle ────────────────────────────────────────────────────────────
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(modelUrl, (e) => e.lengthComputable && this.progress(0.1 + (0.75 * e.loaded) / e.total));
    this.progress(0.85);
    const root = gltf.scene;
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      const map = o.material.map;
      if (map) map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    });
    scene.add(root);
    this.scene = scene;
    this.box = root.getObjectByName('Coffret');
    this.lid = root.getObjectByName('Couvercle');
    // carton mat : reflets et environnement y posent un voile gris qui
    // délave le violet (#3F1856 sur le visuel). Sur le coffret seul (les
    // étiquettes gardent leur éclairage) : matériau physique presque sans
    // reflet spéculaire, environnement réduit. Three n'applique
    // envMapIntensity que si le matériau a son propre envMap.
    // grain du carton (voir GRAIN), partagé par coffret et couvercle
    const grainMap = grainTexture(THREE);
    [this.box, this.lid].forEach((node) =>
      node.traverse((o) => {
        if (!o.isMesh) return;
        const { color, map, name, roughness } = o.material;
        // la texture du coffret est son ombrage précalculé (occlusion des
        // parois, sans les produits qui quittent leurs cases), multiplié au
        // violet : une donnée brute, pas une couleur sRGB
        if (node === this.box && map) map.colorSpace = THREE.NoColorSpace;
        o.material.dispose();
        o.material = new THREE.MeshPhysicalMaterial({
          color,
          envMap: scene.environment,
          envMapIntensity: 0.35,
          map,
          name,
          roughness,
          specularIntensity: 0.15,
        });
        addGrain(o.material, grainMap);
      }),
    );
    this.boxY = this.box.position.y;

    this.products = PRODUCTS.map((conf, i) => {
      const node = root.getObjectByName(conf.key);
      // hauteur du produit debout (repère du nœud, sans sa rotation)
      const q = node.quaternion.clone();
      node.quaternion.identity();
      node.updateMatrixWorld(true);
      const size = new THREE.Box3().setFromObject(node).getSize(new THREE.Vector3());
      node.quaternion.copy(q);
      // le nom ouvre la fiche du produit ; un clic sur le produit aussi
      // (voir bindPointer)
      const label = document.createElement('button');
      label.className = 'CoffretReveal-name';
      label.type = 'button';
      label.tabIndex = -1;
      label.innerHTML = conf.name;
      label.setAttribute('aria-haspopup', 'dialog');
      label.setAttribute('aria-controls', this.panel.id);
      this.namesLayer.append(label);
      return {
        ...conf,
        // échelle propre du nœud (gltf-transform y range celle de la
        // quantification) : les échelles d'animation la multiplient
        baseScale: node.scale.clone(),
        // detail : 0 dans le défilé, 1 en grand dans la fiche ; turn : rotation
        // lente accumulée pendant la fiche
        detail: 0,
        focus: 0,
        grab: 0,
        half: size.y / 2,
        halfWidth: size.x / 2,
        home: node.position.clone(),
        homeQ: q,
        i,
        label,
        node,
        spin: 0,
        lap: 0,
        // défilé : inclinaison sur la vague et rotation d'élan (updateParade)
        pitch: 0,
        roll: 0,
        // graine de la dérive (angle d'or : bien réparties entre produits)
        seed: i * 2.39996,
        swing: 0,
        tilt: 0,
        turn: 0,
      };
    });
    renderer.domElement.setAttribute('aria-hidden', 'true');

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
    // ingrédients de la fiche produit (modèles et moteur chargés à part)
    // (à l'échelle du produit le plus haut, quel que soit celui affiché)
    const ref = this.products.reduce((a, b) => (b.half > a.half ? b : a));
    this.ingredients = new CoffretIngredients({ THREE, camera: this.camera, loader, reduce: this.reduce, ref, renderer, scene });
    // Créoles : essai d'ouverture du tube au clic, dans sa fiche
    const creoles = this.products.find((prod) => prod.key === 'creoles');
    this.opening = new CoffretOpening({ THREE, ingredients: this.ingredients, loader, prod: creoles, reduce: this.reduce, scene });
    // décor 3D des fiches, une couleur par produit
    this.set = new CoffretSet({ THREE, scene, sun });
    // réglages de l'essai Tex-Mex et du décor (?debug, CoffretDebug.js)
    if (new URLSearchParams(window.location.search).has('debug')) {
      Promise.all([import('./CoffretDebug.js'), this.ingredients.ready]).then(([{ default: debug }]) => debug(this));
    }
    this.tmp = {
      detailPos: new THREE.Vector3(),
      spin: new THREE.Quaternion(),
      tilt: new THREE.Quaternion(),
      toCam: new THREE.Vector3(),
      v: new THREE.Vector3(),
      away: new THREE.Vector3(),
      comp: new THREE.Vector3(),
      y: new THREE.Vector3(0, 1, 0),
    };

    // qualité : niveau figé par l'URL, sinon ajusté en cours de route
    const param = new URLSearchParams(window.location.search).get('qualite');
    const forced = Number.parseInt(param, 10);
    this.quality = { fixed: param !== 'auto', frame: 0, level: 0, samples: [], span: 0, strikes: 0 };
    this.setQuality(forced >= 0 && forced < QUALITY.levels.length ? forced : 0);

    // préchauffage, derrière le loader (canvas encore masqué)
    await this.warmUp();
    const filled = this.progress(1);
    new ResizeObserver(() => this.resize()).observe(this.stage);
    this.resize();
    // une image tout visible, hors de la vue (canvas masqué) : géométries
    // et cartes d'ombre envoyées à la carte graphique ; la boucle rend
    // ensuite l'état réel
    this.unveiled(() => this.renderer.render(scene, this.camera));
    this.bindPointer();

    const loop = (t) => {
      requestAnimationFrame(loop);
      const q = this.quality;
      q.frame++;
      // hors écran, immobile, ou une image sur deux hors focus (voir QUALITY)
      if (!this.visible || this.resting() || (!document.hasFocus() && q.frame % QUALITY.idle)) {
        q.last = null;
        return;
      }
      // avant le rendu : changer de densité vide le canvas, l'image qui suit
      // le remplit aussitôt (après, il resterait vide jusqu'à la suivante :
      // un flash)
      this.adaptQuality(t);
      this.render(t / 1000);
    };
    requestAnimationFrame((t) => {
      loop(t);
      // le loader attend que le tube soit plein
      filled.then(() => this.ready());
    });
    // ingrédients et tube ouvert des fiches, chargés à part : préchauffés
    // à leur arrivée, plutôt qu'à leur première apparition
    this.warmUpExtras().catch((error) => console.error('Coffret 3D :', error));
  }

  /* Exécute fn avec toute la scène visible, le temps d'un appel synchrone
     (la boucle de rendu ne voit jamais cet état). */
  unveiled(fn) {
    const hidden = [];
    this.scene.traverse((o) => {
      if (o.visible) return;
      hidden.push(o);
      o.visible = true;
    });
    try {
      return fn();
    } finally {
      hidden.forEach((o) => {
        o.visible = false;
      });
    }
  }

  /* Préchauffage : shaders compilés et textures envoyées à la carte
     graphique avant la première image visible. Sinon chaque élément les
     prépare à sa première apparition (décor des fiches, tube ouvert…) :
     une saccade en pleine animation, longue sur une petite carte
     graphique. Deux jeux de shaders par matériau : le nombre de lumières
     en fait partie, et celles du décor des fiches ne comptent que quand
     il est visible. compileAsync compile en parallèle si le navigateur le
     permet (KHR_parallel_shader_compile) : le loader continue de tourner. */
  async warmUp() {
    const { camera, renderer, scene } = this;
    await this.unveiled(() => renderer.compileAsync(scene, camera));
    await renderer.compileAsync(scene, camera);
    this.uploadTextures(scene);
  }

  /* Préchauffage des modèles chargés après la scène : ingrédients des
     fiches (copiés à l'affichage, d'où des copies réglées comme elles) et
     spirale du tube ouvert. Ils n'apparaissent qu'avec le décor des
     fiches : compilés avec ses lumières. */
  async warmUpExtras() {
    await Promise.all([this.ingredients.ready, this.opening.ready]);
    const { THREE, camera, renderer, scene } = this;
    const extras = new THREE.Group();
    Object.values(this.ingredients.models).forEach(({ node }) => {
      const copy = node.clone();
      copy.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = false;
      });
      extras.add(copy);
    });
    await this.unveiled(() => renderer.compileAsync(extras, camera, scene));
    await this.unveiled(() => renderer.compileAsync(scene, camera));
    await this.focus.compile();
    this.uploadTextures(extras);
    this.uploadTextures(scene);
    // l'ajustement de qualité attend la fin de ce travail (adaptQuality)
    this.warmedAt = performance.now();
  }

  /* Coffret fermé, rien en mouvement : l'image ne change pas, inutile de
     la refaire. Deux images de marge, pour poser les valeurs finales des
     tweens (le ticker de GSAP peut passer après cette boucle). Survol de la
     boîte, ouverture, redimensionnement (resize rend lui-même) : relancé. */
  resting() {
    const { detail, tease } = this.state;
    const still = this.p === 0 && !tease && !detail && !this.current && !gsap.isTweening(this.state);
    this.stillFrames = still ? (this.stillFrames ?? 0) + 1 : 0;
    return this.stillFrames > 2;
  }

  /* Textures des matériaux sous root envoyées à la carte graphique (sans
     effet sur celles qui y sont déjà). */
  uploadTextures(root) {
    root.traverse((o) => {
      [o.material].flat().forEach((material) => {
        if (!material) return;
        Object.values(material).forEach((value) => value?.isTexture && this.renderer.initTexture(value));
      });
    });
  }

  /* Niveau de qualité (QUALITY.levels) : densité de pixels et cartes
     d'ombre, réallouées à leur nouvelle taille au prochain rendu. */
  setQuality(level) {
    const { pixelRatio, shadow } = this.qualityOf(level);
    this.quality.level = level;
    this.renderer.setPixelRatio(pixelRatio);
    this.scene.traverse((o) => {
      if (!o.isLight || !o.castShadow) return;
      o.userData.shadowSize ??= o.shadow.mapSize.x;
      const size = o.userData.shadowSize * shadow;
      if (o.shadow.mapSize.x === size) return;
      o.shadow.mapSize.set(size, size);
      o.shadow.map?.dispose();
      o.shadow.map = null;
    });
    if (level) console.info(`Coffret 3D : qualité ${level} (pixels × ${pixelRatio}, ombres × ${shadow})`);
  }

  /* Réglages effectifs d'un niveau, densité plafonnée à celle de l'écran. */
  qualityOf(level) {
    const { pixelRatio, shadow } = QUALITY.levels[level];
    return { pixelRatio: Math.min(window.devicePixelRatio, pixelRatio), shadow };
  }

  /* Mesure du temps entre deux images (pauses écartées : scène hors
     écran, onglet en arrière-plan, au-delà d'une seconde) et descente d'un cran si besoin ; voir
     QUALITY. Les niveaux sans effet sur cet écran sont sautés (densité
     déjà à 1, par exemple). */
  adaptQuality(t) {
    const q = this.quality;
    if (q.fixed) return;
    // page inactive, ou préchauffage récent : mesure suspendue
    if (!document.hasFocus() || !this.warmedAt || t - this.warmedAt < QUALITY.delay) {
      q.last = null;
      return;
    }
    const dt = t - (q.last ?? t);
    q.last = t;
    if (dt > 0 && dt < 1000) {
      q.samples.push(dt);
      q.span = (q.span ?? 0) + dt;
    }
    if (q.samples.length < QUALITY.window && (q.span < QUALITY.span || q.samples.length < 10)) return;
    const median = q.samples.sort((a, b) => a - b)[q.samples.length >> 1];
    q.samples = [];
    q.span = 0;
    // le cran précédent n'a rien fait gagner : annulé, on en reste là
    if (q.before && median > q.before * 0.9) {
      this.setQuality(q.previous);
      q.fixed = true;
      return;
    }
    q.before = null;
    // lent plusieurs fois d'affilée seulement : un à-coup passager ne compte pas
    q.strikes = median > QUALITY.budget ? q.strikes + 1 : 0;
    if (q.strikes < QUALITY.strikes) return;
    q.strikes = 0;
    const now = JSON.stringify(this.qualityOf(q.level));
    let next = q.level + 1;
    while (next < QUALITY.levels.length && JSON.stringify(this.qualityOf(next)) === now) next++;
    if (next >= QUALITY.levels.length) {
      q.fixed = true;
      return;
    }
    q.before = median;
    q.previous = q.level;
    this.setQuality(next);
  }

  /* Avancement de la scène : le couvercle, puis la suite. */
  get p() {
    const { lid, scene } = this.state;
    return LID.share * lid + (1 - LID.share) * scene;
  }

  /* Ouvre ou referme le coffret (sans animation si mouvements réduits) :
     le couvercle puis la sortie et le rangement des produits ; à la
     fermeture, les produits regagnent leurs cases, la boîte revient, puis
     le couvercle se pose. */
  toggle() {
    this.open = !this.open;
    this.updateToggle();
    this.tease(false);
    // à l'ouverture, la section (haute d'un écran) se cale sur la fenêtre :
    // tout le spectacle est visible, sans rien de la section voisine
    if (this.open) this.alignSection();
    // chaque part à son rythme, au prorata de ce qui reste à jouer (si l'on
    // reclique en cours de route, ça repart de là)
    const { lid, scene } = this.state;
    const speed = this.reduce ? 0 : 1;
    const lidStep = { duration: speed * (this.open ? LID.open * (1 - lid) : LID.close * lid), ease: 'none', lid: +this.open };
    const sceneStep = {
      // même vitesse qu'avant (SCENE : durées pour scene de 0 à 1), course
      // arrêtée à SCENE_END
      duration: speed * (this.open ? SCENE.play * (SCENE_END - scene) : SCENE.rewind * scene),
      ease: 'none',
      scene: this.open ? SCENE_END : 0,
    };
    this.timeline?.kill();
    this.timeline = gsap
      .timeline()
      .to(this.state, this.open ? lidStep : sceneStep)
      .to(this.state, this.open ? sceneStep : lidStep);
  }

  updateToggle() {
    // le libellé change (deux libellés superposés, le CSS montre le bon),
    // pas d'aria-pressed qui suppose un libellé fixe
    this.toggleButton.classList.toggle('is-open', this.open);
    // le CSS montre le bouton du bas (grand écran) tant que c'est ouvert, et
    // efface le texte pendant le défilé (is-parade) : posé à l'ouverture,
    // retiré seulement quand les produits sont rentrés (render)
    this.container.classList.toggle('is-open', this.open);
    if (this.open) this.container.classList.add('is-parade');
    // le focus suit le bouton qui reste visible ; à la fermeture, il
    // attend que le texte revienne (render)
    const from = document.activeElement;
    const moveFocus = this.wideQuery.matches && (from === this.toggleButton || from === this.closeButton);
    this.syncInert();
    if (moveFocus && this.open) this.closeButton.focus({ preventScroll: true });
    this.refocus = moveFocus && !this.open;
  }

  /* À la fermeture, le texte revient une fois le coffret remonté à sa
     place ; le focus retrouve alors le bouton. */
  endParade() {
    this.container.classList.remove('is-parade');
    this.syncInert();
    if (this.refocus) this.toggleButton.focus({ preventScroll: true });
    this.refocus = false;
  }

  /* Ce qui est hors de portée du clavier : le texte effacé (défilé ouvert sur
     grand écran) ou tout ce qui est derrière la fiche ; le bouton du bas
     tant qu'il n'est pas montré. */
  syncInert() {
    const wide = this.wideQuery.matches;
    this.text.inert = !!this.current || (wide && this.container.classList.contains('is-parade'));
    this.namesLayer.inert = !!this.current;
    this.closeButton.inert = !!this.current || !(this.open && wide);
    // fiche affichée : le CSS cache le bouton du bas ; retiré dès la
    // fermeture de la fiche (is-detail, lui, attend le retour du produit)
    this.container.classList.toggle('is-viewing', !!this.current);
  }

  /* Défilé : nouvelle cible, que l'avancement rejoint en scrub. */
  aimParade(target) {
    this.settling?.kill();
    this.settling = null;
    this.parade.target = target;
    // départ explicite : sans lui, quickTo (resetTo) repart de sa propre
    // valeur interpolée, restée où il était avant un calage (settleParade
    // le met en pause et déplace offset seul) : le défilé sautait en arrière
    this.scrubTo(target, this.parade.offset);
  }

  /* Défilé : calage sur un produit, une fois le geste fini (molette
     arrêtée, lâcher sans élan). Pas par le scrub : relancé à l'arrêt, son
     expo.out repart à pleine vitesse, d'où un à-coup quand on s'arrête
     entre deux produits. Ici une courbe de Hermite qui part de la place et
     de la vitesse du moment et arrive à vitesse nulle : le mouvement en
     cours s'infléchit vers le produit, sans rupture. Durée selon la
     distance (PARADE.settle), raccourcie si l'on file déjà vers le
     produit : au-delà de 3 × distance / vitesse, la courbe le dépasserait
     avant de revenir. */
  settleParade(target) {
    const { parade } = this;
    this.scrubTo.tween.pause();
    this.settling?.kill();
    parade.target = target;
    const x0 = parade.offset;
    const v0 = parade.vel;
    const { max, min, perProduct } = PARADE.settle;
    const d = target - x0;
    let T = gsap.utils.clamp(min, max, min + Math.abs(d) * perProduct);
    if (v0 * d > 0) T = Math.max(0.2, Math.min(T, (3 * d) / v0));
    if (this.reduce) T = 0;
    const k = { u: 0 };
    this.settling = gsap.to(k, {
      duration: T,
      ease: 'none',
      onUpdate: () => {
        const { u } = k;
        const u2 = u * u;
        const u3 = u2 * u;
        parade.offset = (2 * u3 - 3 * u2 + 1) * x0 + (u3 - 2 * u2 + u) * T * v0 + (3 * u2 - 2 * u3) * target;
      },
      u: 1,
    });
  }

  /* Défilé : un produit de plus ou de moins, depuis le produit calé. */
  stepParade(step) {
    this.aimParade(Math.round(this.parade.target) + step);
  }

  /* Défilé : amène ce produit au centre, par le plus court. */
  centerOn(prod) {
    const { parade } = this;
    this.aimParade(Math.round(parade.target + wrap(prod.i - parade.target, this.products.length)));
  }

  /* Produit calé au centre du défilé (ou qui va l'être). */
  get centered() {
    const n = this.products.length;
    return this.products[(((Math.round(this.parade.target) % n) + n) % n)];
  }

  /* Couvercle entrouvert : seulement sur la boîte fermée. */
  tease(on) {
    gsap.to(this.state, { duration: 0.5, ease: 'power2.out', tease: on && !this.open ? 1 : 0 });
  }

  /* Cale la section (haute d'un écran) sur la fenêtre, en défilant : à
     l'ouverture du coffret et à celle d'une fiche produit. */
  alignSection() {
    const offset = this.container.getBoundingClientRect().top;
    if (Math.abs(offset) <= 1) return;
    // défilement automatique : le SubHeader, qui réapparaît quand la page
    // remonte, ne doit pas venir couvrir le haut de la section (Header.js)
    const root = document.documentElement;
    const target = Math.round(window.scrollY + offset);
    const started = performance.now();
    root.classList.add('is-auto-scrolling');
    // retiré une fois la cible atteinte (ou au bout de 1,5 s), deux images
    // plus tard : le SubHeader traite le dernier scroll dans un rAF
    const watch = () => {
      if (Math.abs(window.scrollY - target) > 1 && performance.now() - started < 1500) {
        requestAnimationFrame(watch);
        return;
      }
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('is-auto-scrolling')));
    };
    window.scrollTo({ behavior: this.reduce ? 'auto' : 'smooth', top: target });
    requestAnimationFrame(watch);
  }

  /* Fiche produit : le produit vient en grand, les autres s'effacent, le
     volet entre par la droite. Seulement une fois les produits rangés. */
  openDetail(prod, { keyboard = false } = {}) {
    if (this.current || this.p < ARRIVED) return;
    this.clearHover?.();
    this.current = prod;
    // ouverte au clavier : au retour, le focus sur le nom se voit
    this.openedByKeyboard = keyboard;
    // la fiche occupe toute la section : on la cale sur la fenêtre (le
    // défilement par programme passe malgré le scroll bloqué)
    this.alignSection();
    this.fillPanel(prod);
    this.panel.hidden = false;
    // le volet part de hors champ : une image pour que la transition joue
    requestAnimationFrame(() => this.panel.classList.add('is-open'));
    this.container.classList.add('is-detail');
    // derrière la fiche, rien d'atteignable au clavier
    this.syncInert();
    // le défilé (caché) se cale sur lui : à la fermeture, il est au centre
    this.centerOn(prod);
    gsap.to(this.state, this.detailTween({ detail: 1 }));
    gsap.to(prod, this.detailTween({ detail: 1 }));
    this.showIngredients(prod);
    this.panel.querySelector('.CoffretReveal-panelTitle').focus({ preventScroll: true });
  }

  /* Ingrédients du produit en grand, quand il est presque à sa place. */
  showIngredients(prod) {
    this.ingredientsCall?.kill();
    this.ingredients?.hide();
    this.ingredientsCall = gsap.delayedCall(this.reduce ? 0 : DETAIL.duration * INGREDIENTS_AT, () => {
      if (this.current === prod) this.ingredients?.show(prod);
    });
  }

  /* Flèches : le produit affiché regagne le défilé, le voisin le remplace. */
  stepDetail(step) {
    if (!this.current) return;
    const n = this.products.length;
    const next = this.products[(this.current.i + step + n) % n];
    gsap.to(this.current, this.detailTween({ detail: 0 }));
    this.opening?.close(3);
    this.settle(this.current);
    gsap.to(next, this.detailTween({ detail: 1 }));
    this.current = next;
    this.centerOn(next);
    this.showIngredients(next);
    this.fillPanel(next);
    this.live.textContent = DETAILS[next.key].title;
    // le focus était sur l'ancien titre, remplacé : il passe au nouveau
    if (!this.panel.contains(document.activeElement)) {
      this.panel.querySelector('.CoffretReveal-panelTitle').focus({ preventScroll: true });
    }
  }

  closeDetail() {
    const prod = this.current;
    if (!prod) return;
    this.current = null;
    this.ingredientsCall?.kill();
    this.ingredients?.hide();
    gsap.to(prod, this.detailTween({ detail: 0 }));
    this.opening?.close(3);
    this.settle(prod);
    gsap.to(this.state, this.detailTween({ detail: 0 }));
    this.panel.classList.remove('is-open');
    this.syncInert();
    // masqué une fois sorti (durée de la transition CSS du volet)
    gsap.delayedCall(this.reduce ? 0 : 0.6, () => {
      if (!this.current) this.panel.hidden = true;
    });
    // le focus revient au nom du produit qu'on quitte (lecteurs d'écran,
    // clavier) ; son contour ne s'affiche que si la fiche a été ouverte au
    // clavier, pas après un clic sur le produit ou son nom
    prod.label.focus({ focusVisible: this.openedByKeyboard, preventScroll: true });
  }

  detailTween(vars) {
    return { duration: this.reduce ? 0 : DETAIL.duration, ease: 'power3.inOut', overwrite: 'auto', ...vars };
  }

  /* De retour dans le défilé, le produit se remet face à l'écran : tour
     complet le plus proche (rotation lente et rotation à la main comprises). */
  settle(prod) {
    const full = Math.PI * 2;
    const turn = Math.round((prod.turn + prod.grab) / full) * full - prod.grab;
    gsap.to(prod, { duration: this.reduce ? 0 : DETAIL.duration, ease: 'power2.inOut', turn });
  }

  /* Contenu du volet (textes de coffretProducts.js, fichier du projet). */
  fillPanel(prod) {
    const d = DETAILS[prod.key];
    const n = this.products.length;
    const plain = (html) => html.replace(/<br>/g, ' ');
    [
      ['prev', this.products[(prod.i - 1 + n) % n], 'précédent'],
      ['next', this.products[(prod.i + 1) % n], 'suivant'],
    ].forEach(([dir, other, word]) => {
      this.panel.querySelector(`[data-coffret="${dir}-label"]`).textContent = plain(other.name);
      this.panel.querySelector(`[data-coffret="${dir}"]`).setAttribute('aria-label', `Produit ${word} : ${plain(other.name)}`);
    });
    const list = (items) => items.map((item) => `<li>${item}</li>`).join('');
    this.panelBody.innerHTML = `
      <p class="CoffretReveal-panelRange">${d.range}</p>
      <h3 class="CoffretReveal-panelTitle" id="CoffretReveal-panelTitle" tabindex="-1">${d.title}</h3>
      ${d.labels.length ? `<ul class="CoffretReveal-panelLabels">${list(d.labels)}</ul>` : ''}
      <p class="CoffretReveal-panelText">${d.description}</p>
      ${d.usage ? `<h4 class="CoffretReveal-panelHeading">Conseils d’utilisation</h4><p class="CoffretReveal-panelText">${d.usage}</p>` : ''}
      <h4 class="CoffretReveal-panelHeading">Ingrédients</h4>
      <p class="CoffretReveal-panelText CoffretReveal-panelText--small">${d.ingredients}</p>
      ${d.formats.length ? `<h4 class="CoffretReveal-panelHeading">Formats</h4><ul class="CoffretReveal-panelFormats">${list(d.formats)}</ul>` : ''}
      <a class="CoffretReveal-panelCta" href="${SITE + d.page}" target="_blank" rel="noopener">Voir la page produit<span class="visually-hidden"> (nouvel onglet)</span></a>
    `;
    this.panelBody.scrollTop = 0;
  }

  /* Clavier dans la fiche : Échap ferme, flèches gauche/droite passent au
     voisin, Tab reste dans le volet. */
  panelKeys(e) {
    if (e.key === 'Tab') {
      const items = [...this.panel.querySelectorAll('button, a[href]')];
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  /* Taille du rendu, cadrage de la caméra et mesures du défilé. */
  resize() {
    const { THREE, camera, renderer } = this;
    const W = this.stage.clientWidth;
    const h = this.stage.clientHeight;
    if (!W || !h) return;
    renderer.setSize(W, h, false);
    // grand écran : la scène couvre toute la section, mais le coffret fermé
    // se cadre dans la colonne de gauche (largeur w), à gauche de la colonne
    // de texte (largeur R ; offsetLeft ignore son glissement à l'effacement)
    const wide = getComputedStyle(this.stage).position === 'absolute';
    const R = wide ? Math.max(0, W - this.text.offsetLeft) : 0;
    const w = W - R;
    this.compact = w < 700;
    this.wide = wide;

    // assez loin pour voir le coffret et un peu d'air autour, dans la
    // direction fixe de VIEW
    const vfov = (camera.fov * Math.PI) / 360;
    const hfov = Math.atan((Math.tan(vfov) * w) / h);
    this.vfov = vfov;
    // le coffret seul, centré : le couvercle part sur la gauche, hors cadre
    const width = BOX.width + 0.34;
    const depth = (BOX.depth + 0.04) * Math.sin((VIEW.elevation * Math.PI) / 180) + 0.12;
    const dist = Math.max(width / 2 / Math.tan(hfov), depth / 2 / Math.tan(vfov));
    // mètres par pixel à la distance du coffret (render : compensation du
    // glissement de l'axe)
    this.boxPerPixel = (2 * dist * Math.tan(vfov)) / h;
    const el = (VIEW.elevation * Math.PI) / 180;
    const yaw = (VIEW.yaw * Math.PI) / 180;
    const target = new THREE.Vector3(0, 0.02, 0);
    camera.position.set(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el)).multiplyScalar(dist).add(target);
    camera.lookAt(target);
    // image virtuelle de largeur W + R, centrée sur l'axe de la caméra ; on
    // en rend une fenêtre de largeur W, dont le décalage place l'axe où on
    // le veut à l'écran (render : milieu de la colonne de gauche, fermé ;
    // milieu de la section, en défilé ; milieu de la zone libre, en fiche)
    camera.aspect = (W + R) / h;
    this.view = { full: W + R, h, R, W, w };
    this.lensShift = null;
    if (R) camera.setViewOffset(W + R, h, R, 0, W, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // défilé : un plan face à la caméra, à la distance où un tube de sel
    // moulu a la hauteur voulue à l'écran ; pas entre deux produits borné
    // par la largeur (écran étroit : produits plus petits d'autant)
    const tube = this.products.find((prod) => prod.key === 'moulu');
    const spacingPx = Math.min(PARADE.spacing * h, PARADE.maxSpacing * W);
    const heightPx = (PARADE.height * spacingPx) / PARADE.spacing;
    const gd = (tube.half * h) / (heightPx * Math.tan(vfov));
    const perPixel = (2 * gd * Math.tan(vfov)) / h;
    const forward = camera.getWorldDirection(new THREE.Vector3());
    this.gridDistance = gd;
    this.parade.perPixel = perPixel;
    this.parade.spacingPx = spacingPx;
    this.parade.center = camera.position.clone().addScaledVector(forward, gd);
    this.up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    this.right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    // vers l'arrière de la caméra : la direction dans laquelle regarde un
    // produit tourné « face à l'écran »
    this.back = forward.clone().negate();
    this.products.forEach((prod) => {
      prod.show = new THREE.Vector3();
    });
    this.render(0);
  }

  /* Défilé : l'avancement rejoint sa cible en scrub (aimParade), la
     vitesse lissée sert aux inclinaisons ; puis la place de chaque
     produit, sur la vague. */
  updateParade(dt, time) {
    const { parade, products } = this;
    if (dt > 0) {
      const speed = (parade.offset - (parade.last ?? parade.offset)) / dt;
      parade.vel += (speed - parade.vel) * (1 - Math.exp(-dt * 10));
    }
    parade.last = parade.offset;

    const n = products.length;
    const { h } = this.view;
    const { perPixel, spacingPx } = parade;
    const k = (Math.PI * 2) / (PARADE.length * spacingPx);
    const amplitude = PARADE.amplitude * h;
    // élan : les produits penchent à l'opposé du mouvement (en avançant
    // vers la gauche, le haut reste en arrière, à droite) et tournent un peu
    const lean = gsap.utils.clamp(-PARADE.lean.max, PARADE.lean.max, parade.vel * PARADE.lean.perSpeed);
    const swing = gsap.utils.clamp(-PARADE.swing.max, PARADE.swing.max, parade.vel * PARADE.swing.perSpeed);
    products.forEach((prod) => {
      const x = wrap(prod.i - parade.offset, n) * spacingPx;
      const y = amplitude * Math.sin(k * x + PARADE.phase) + PARADE.center * h;
      prod.show
        .copy(parade.center)
        .addScaledVector(this.right, x * perPixel)
        .addScaledVector(this.up, y * perPixel);
      // inclinaison (positive : vers la gauche, autour de l'axe de visée),
      // dans les deux sens : selon la place à l'écran, plus la dérive lente
      // du produit, plus l'élan
      const { drift } = PARADE;
      const speed = drift.speed[0] + (drift.speed[1] - drift.speed[0]) * (0.5 + 0.5 * Math.sin(prod.seed * 3.1));
      prod.roll =
        PARADE.roll.amplitude * Math.sin(((Math.PI * 2) / (PARADE.roll.length * spacingPx)) * x + prod.seed) +
        drift.amplitude * Math.sin(time * speed + prod.seed * 1.7) -
        lean;
      prod.pitch = PARADE.pitch * Math.sin(time * speed * 0.8 + prod.seed * 2.3);
      prod.swing = -swing;
    });
  }

  /* État de la scène pour l'avancement courant. */
  render(time) {
    const { box, camera, lid, products, tmp } = this;
    if (!products) return;
    const { p } = this;

    // pas de temps borné : après une pause (scène hors écran), pas de saut
    const dt = Math.min(0.1, Math.max(0, time - (this.lastTime ?? time)));
    this.lastTime = time;
    this.updateParade(dt, time);

    // L'axe de la caméra glisse du milieu de la colonne de gauche à celui de
    // la section pendant la mise en défilé (spread, voir plus bas) : tout ce
    // qui est fixe dans la scène glisserait d'autant vers la droite. Coffret,
    // couvercle et produits encore dans leur case sont décalés à l'inverse :
    // à l'écran, la boîte descend tout droit et le couvercle file à gauche,
    // sans repasser par le centre.
    // fermeture : le texte revient dès que le coffret a regagné sa place
    // (début de sa sortie par le bas), les produits en route vers leurs cases
    if (!this.open && p < LEAVE && this.container.classList.contains('is-parade')) this.endParade();
    // produits arrivés : le CSS montre « Fermer le coffret »
    const arrived = p >= ARRIVED;
    if (arrived !== this.arrived) {
      this.arrived = arrived;
      this.container.classList.toggle('is-arrived', arrived);
    }
    const spread = phase(p, OUT.start, 0.4);
    const W = this.stage.clientWidth;
    const comp = tmp.comp.copy(this.right).multiplyScalar(this.wide ? -(W / 2 - this.view.w / 2) * spread * this.boxPerPixel : 0);

    // 1. couvercle : il se soulève, puis file vers la gauche, hors du cadre
    // (la colonne de texte est à droite)
    const lift = phase(p, 0, 0.12);
    const slide = phase(p, 0.1, 0.17);
    const boxX = 0;
    const lidX = -(this.compact ? 1.6 : BOX.width + BOX.gap + 0.3);
    const closedY = BOX.height + BOX.lid / 2;
    // pendant la présentation, coffret et couvercle sortent par le bas de
    // l'écran (le long du « bas » de la caméra), sous les produits
    // une fois le dernier produit sorti de sa case (fin de son lift, ≈ 0,63) :
    // aucun n'est entraîné vers le bas avec elle
    const leave = phase(p, LEAVE, 0.2);
    const away = tmp.away.copy(this.up).multiplyScalar(-1.4 * leave);
    // ombres au sol effacées dès que les produits quittent la boîte : en
    // l'air, ils y laisseraient des traînées grises sous eux
    this.floor.material.opacity = 0.18 * (1 - phase(p, OUT.start + OUT.rise[0], 0.2));

    box.position.set(boxX * slide, this.boxY, 0).add(away).add(comp);
    lid.position
      .set(
        lidX * slide,
        closedY + (BOX.lid / 2 - closedY) * slide + 0.25 * lift * (1 - slide) + (this.compact ? 0.4 * slide : 0),
        0,
      )
      .add(comp);
    lid.rotation.z = -0.18 * Math.sin(Math.PI * slide);
    // entrouvert au survol : le bord droit se soulève, du côté du texte et
    // de son bouton (rotation positive autour de Z : +X, la droite de
    // l'écran, monte) ; la levée garde le bord gauche hors de la boîte
    const tease = this.state.tease * (1 - lift);
    lid.position.y += 0.012 * tease;
    lid.rotation.z += 0.05 * tease;

    // 2. et 3. produits
    const camQ = camera.quaternion;
    // la mise en avant retombe si l'on remonte avant la fin du rangement
    const ready = clamp((p - ARRIVED + 0.03) / 0.03);
    // fiche produit : place du produit en grand, à gauche du volet (au
    // centre de la scène sur mobile, sous le volet qui couvre le texte)
    const { detail } = this.state;
    const free = W - (this.wide ? this.panel.offsetWidth : 0);
    // décentrement de l'objectif (grand écran) : l'axe de la caméra passe
    // du milieu de la colonne de gauche (coffret fermé) à celui de la
    // section, pendant que les produits gagnent le défilé ; dans la fiche,
    // le produit en grand est posé sur l'axe, on le voit donc bien de face,
    // et l'axe est déplacé jusqu'au milieu de la zone libre, à gauche du
    // volet.
    // en deux temps : les autres produits s'effacent sur les premiers 30 %
    // (gone), le décentrement ne joue qu'ensuite (lens) ; sinon on verrait
    // le défilé glisser sous le produit qui arrive
    const gone = clamp(detail / 0.3);
    const lens = clamp((detail - 0.3) / 0.7);
    // à la fermeture, la colonne de texte revient quand le produit a quitté
    // sa place en grand (décentrement fini, produit presque à sa place)
    if (!this.current && detail < 0.25 && this.container.classList.contains('is-detail')) {
      this.container.classList.remove('is-detail');
    }
    if (this.wide) {
      const axis = this.view.w / 2 + (W / 2 - this.view.w / 2) * spread;
      const shift = this.view.full / 2 - (axis + (free / 2 - axis) * lens);
      if (shift !== this.lensShift) {
        this.lensShift = shift;
        camera.setViewOffset(this.view.full, this.view.h, shift, 0, this.view.W, this.view.h);
      }
    }
    if (detail > 0) {
      const dist = this.gridDistance * DETAIL.depth;
      tmp.detailPos.copy(camera.position).addScaledVector(this.back, -dist);
      // demi-hauteur et demi-largeur disponibles, en mètres à cette distance
      const perPixel = (2 * dist * Math.tan(this.vfov)) / this.stage.clientHeight;
      this.detailHalf = ((this.wide ? DETAIL.height : DETAIL.heightCompact) * this.stage.clientHeight * perPixel) / 2;
      this.detailHalfWidth = (DETAIL.width * free * perPixel) / 2;
      this.detailPerPixel = perPixel;
    }
    products.forEach((prod) => {
      const { i, node } = prod;
      // d'abord tout droit hors de sa case, puis il se redresse : tourner
      // dans la case ferait passer ses extrémités à travers les parois
      const start = outStart(i);
      const lift = phase(p, start + OUT.lift[0], OUT.lift[1], soft);
      const rise = phase(p, start + OUT.rise[0], OUT.rise[1], soft);
      const travel = phase(p, start + OUT.travel[0], OUT.travel[1], settle);
      const turn = phase(p, start + OUT.turn[0], OUT.turn[1], soft);

      // de la case au défilé, face à l'écran ; le départ suit le décalage
      // horizontal du coffret (comp), pas sa sortie par le bas (away) : sinon
      // les produits pas encore arrivés plongeraient avec lui, puis
      // remonteraient
      tmp.v.copy(prod.home);
      tmp.v.x += boxX * slide;
      tmp.v.y += 0.16 * lift;
      tmp.v.addScaledVector(comp, 1 - travel);
      node.position.lerpVectors(tmp.v, prod.show, travel);
      // mise en avant le long de la ligne de visée : le produit grossit sans
      // glisser à l'écran (vers l'avant de la caméra, il s'écarterait du centre)
      tmp.toCam.subVectors(camera.position, node.position).normalize();
      node.position.addScaledVector(tmp.toCam, FOCUS * prod.focus * ready * (1 - detail));

      // fiche : celui-ci vient en grand et tourne lentement, les autres
      // reculent et rapetissent jusqu'à disparaître
      const hide = gone * (1 - prod.detail);
      const gridScale = 1 + (prod.scale - 1) * travel;
      let size = gridScale;
      if (prod.detail > 0) {
        node.position.lerp(tmp.detailPos, prod.detail);
        const fit = Math.min(this.detailHalf / prod.half, this.detailHalfWidth / prod.halfWidth);
        size += (fit - gridScale) * prod.detail;
        // un tour (LAP), ajouté pas à pas à turn (que l'ouverture des
        // Créoles anime aussi) ; sauf tube ouvert : il garde sa couture
        // face à l'écran
        if (!prod.hold) {
          const lap = prod.lap + dt * prod.detail;
          prod.turn += lapAngle(lap) - lapAngle(prod.lap);
          prod.lap = lap;
        }
      } else {
        // de retour dans le défilé : le prochain passage refait son tour
        prod.lap = 0;
      }
      node.position.addScaledVector(tmp.toCam, -DETAIL.recede * hide);
      node.scale.copy(prod.baseScale).multiplyScalar(size * (1 - hide));
      node.visible = hide < 0.999;

      // couché → debout face à la caméra, avec un tour lent en sortant, puis les
      // rotations au survol et à la main
      // (redressement vers une orientation fixe, puis tour autour de l'axe
      // propre du produit : interpoler vers une cible qui tourne fait
      // basculer l'interpolation au demi-tour, d'où une saute)
      node.quaternion.slerpQuaternions(prod.homeQ, camQ, rise);
      // défilé : élan (rotation propre) et inclinaison sur la vague, une
      // fois arrivé, effacés dans la fiche
      const inParade = travel * (1 - prod.detail);
      tmp.spin.setFromAxisAngle(tmp.y, Math.PI * 2 * turn + prod.spin + prod.grab + prod.turn + prod.swing * inParade);
      node.quaternion.multiply(tmp.spin);
      // bascule autour de l'axe horizontal de l'écran : le haut vient vers
      // la caméra (dessus visible) quand l'angle est positif
      if (prod.tilt) node.quaternion.premultiply(tmp.tilt.setFromAxisAngle(this.right, prod.tilt));
      const roll = prod.roll * inParade;
      node.quaternion.premultiply(tmp.tilt.setFromAxisAngle(this.right, prod.pitch * inParade));
      node.quaternion.premultiply(tmp.tilt.setFromAxisAngle(this.back, roll));
      // décor de la fiche : basculé, le produit garde son point le plus bas
      // au sol (sinon il pivote autour de son centre et son bord s'enfonce)
      if (prod.tilt && prod.detail > 0) {
        const a = Math.abs(prod.tilt);
        const lift = prod.half * (Math.cos(a) - 1) + prod.halfWidth * Math.sin(a);
        node.position.addScaledVector(this.up, lift * size * prod.detail);
      }

      // nom (masqué : seulement pour le clavier et les lecteurs d'écran ;
      // atteint, le produit vient au centre et s'avance) : actif une fois
      // les produits arrivés, hors fiche
      const linkOn = p >= ARRIVED && gone < 0.5;
      if (linkOn !== prod.linkOn) {
        prod.linkOn = linkOn;
        prod.label.tabIndex = linkOn ? 0 : -1;
      }
    });

    // décor 3D de la fiche, autour du produit en grand
    this.set?.update({
      camera,
      center: tmp.detailPos,
      products: this.products.map((prod) => ({
        detail: prod.detail,
        H: Math.min(this.detailHalf ?? 0, ((this.detailHalfWidth ?? 0) * prod.half) / prod.halfWidth),
        key: prod.key,
        node: prod.node,
      })),
    });

    // ingrédients assombris sous le faisceau comme leur produit (matériaux
    // partagés par toutes les copies d'un modèle)
    const models = this.ingredients?.models;
    if (models && this.set) {
      const detail = this.ingredients.prod?.detail ?? 0;
      Object.values(models).forEach(({ node }) => this.set.tone(node, detail));
    }

    // tube de Créoles ouvert (CoffretOpening.js)
    this.opening?.update(dt);
    // ouvert, il est posé exactement sur le sol du décor (la levée de la
    // bascule, plus haut, suppose un cylindre fermé) : point le plus bas
    // mesuré, produit déplacé d'autant
    const op = this.opening?.prod;
    const low = op && this.opening.lowest(this.up);
    if (low != null) {
      const H = Math.min(this.detailHalf ?? 0, ((this.detailHalfWidth ?? 0) * op.half) / op.halfWidth);
      const floor = tmp.detailPos.dot(this.up) - H;
      op.node.position.addScaledVector(this.up, (floor - low) * op.detail);
    }

    // ingrédients au pied du produit en grand (zone libre, sol au bas de la scène)
    this.ingredients?.update(
      {
        back: this.back,
        center: tmp.detailPos,
        free,
        H: this.stage.clientHeight,
        half: this.detailHalf,
        halfWidth: this.detailHalfWidth,
        perPixel: this.detailPerPixel,
        W,
      },
      dt,
    );

    // fiche à ingrédients : flou de premier plan, mis au point sur le
    // produit, avec l'avancement de la fiche
    const ing = this.ingredients;
    this.focus.render(this.scene, camera, {
      amount: ing?.items.length ? (ing.prod?.detail ?? 0) : 0,
      focus: camera.position.distanceTo(tmp.detailPos),
    });
  }

  /* Survol : le produit avance et fait un tour sur lui-même ; clic : sa
     fiche ; glisser : rotation à la main avec élan (aussi dans la fiche). */
  bindPointer() {
    const { THREE } = this;
    const canvas = this.renderer.domElement;
    const ray = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let hovered = null;
    let drag = null;

    // mise en avant : le produit survolé avance, le précédent recule
    const setHovered = (prod) => {
      if (hovered) gsap.to(hovered, { duration: 0.7, ease: 'power3.out', focus: 0 });
      if (prod) gsap.to(prod, { duration: 0.7, ease: 'power3.out', focus: 1 });
      hovered = prod;
    };
    this.clearHover = () => setHovered(null);
    const hover = (prod) => {
      if (this.current) prod = null;
      if (prod === hovered) return;
      if (prod && !prod.spinTween?.isActive()) {
        prod.spinTween = gsap.to(prod, { duration: 1.6, ease: 'power3.inOut', spin: prod.spin + Math.PI * 2 });
      }
      setHovered(prod);
    };

    // survoler ou atteindre au clavier le nom fait le même effet que le
    // produit (atteint au clavier, il vient aussi au centre du défilé) ; le
    // cliquer ouvre la fiche
    this.products.forEach((prod) => {
      // un clic sans pointeur (detail 0) vient d'Entrée ou Espace
      prod.label.addEventListener('click', (e) => this.openDetail(prod, { keyboard: e.detail === 0 }));
      prod.label.addEventListener('pointerenter', () => hover(prod));
      prod.label.addEventListener('focus', () => {
        hover(prod);
        this.centerOn(prod);
      });
      prod.label.addEventListener('pointerleave', () => setHovered(null));
      prod.label.addEventListener('blur', () => setHovered(null));
    });

    const aim = (e) => {
      const r = canvas.getBoundingClientRect();
      pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(pointer, this.camera);
    };
    // la boîte encore fermée (et immobile) : un clic l'ouvre
    const pickBox = (e) => {
      if (this.open || this.state.lid > 0) return false;
      aim(e);
      return ray.intersectObjects([this.box, this.lid], true).length > 0;
    };
    let onBox = false;

    // dans le défilé, tous les produits ; dans la fiche, le seul affiché
    const pick = (e) => {
      if (this.p < ARRIVED) return null;
      aim(e);
      const candidates = this.current ? [this.current] : this.products;
      const hit = ray.intersectObjects(candidates.map((prod) => prod.node), true)[0];
      if (!hit) return null;
      return this.products.find((prod) => {
        let o = hit.object;
        while (o && o !== prod.node) o = o.parent;
        return o === prod.node;
      });
    };

    // passage du curseur sur les ingrédients de la fiche (glisser compris)
    let last = null;
    const point = (e) => {
      const r = canvas.getBoundingClientRect();
      return { t: e.timeStamp, x: e.clientX - r.left, y: e.clientY - r.top };
    };

    // défilé : glisser horizontal (élan au lâcher), clic sur un produit
    let slide = null;
    const { parade } = this;

    canvas.addEventListener('pointermove', (e) => {
      const cur = point(e);
      if (last && this.current) this.ingredients?.sweep(last, cur);
      last = cur;
      if (slide) {
        const dx = e.clientX - slide.x;
        const dt = Math.max(1, e.timeStamp - slide.t) / 1000;
        const step = -dx / parade.spacingPx;
        this.aimParade(parade.target + step);
        slide.speed = slide.speed * 0.6 + (step / dt) * 0.4;
        slide.x = e.clientX;
        slide.t = e.timeStamp;
        return;
      }
      if (drag) {
        const dx = e.clientX - drag.x;
        drag.vel = drag.vel * 0.6 + dx * 0.4;
        drag.prod.grab += dx * 0.012;
        drag.x = e.clientX;
        // fiche : faire tourner le produit secoue la table (onde de choc)
        if (this.current) this.ingredients?.shock(dx);
        // vers le bas : on voit le dessus ; vers le haut : le dessous
        drag.prod.tilt = gsap.utils.clamp(-TILT.max, TILT.max, drag.prod.tilt + (e.clientY - drag.y) * TILT.perPixel);
        drag.y = e.clientY;
        return;
      }
      // fiche : main autour du produit (on l'attrape), flèche au-delà (un
      // clic y ferme la fiche)
      if (this.current) {
        canvas.style.cursor = nearProduct(e) ? 'grab' : '';
        return;
      }
      const prod = pick(e);
      const box = pickBox(e);
      canvas.style.cursor = prod || box ? 'pointer' : this.p >= ARRIVED ? 'grab' : '';
      hover(prod);
      if (box !== onBox) this.tease((onBox = box));
    });
    canvas.addEventListener('pointerleave', () => {
      last = null;
      if (!drag) setHovered(null);
      if (onBox) this.tease((onBox = false));
    });
    // fiche : zone du produit agrandie (cadre qui l'entoure, marge comprise),
    // en pixels de la scène ; un clic à l'intérieur ne ferme pas la fiche
    const nearProduct = (e) => {
      const r = canvas.getBoundingClientRect();
      const c = this.tmp.v.copy(this.current.node.position).project(this.camera);
      const dx = Math.abs(e.clientX - r.left - ((c.x + 1) / 2) * r.width);
      const dy = Math.abs(e.clientY - r.top - ((1 - c.y) / 2) * r.height);
      return dx < (1.5 * this.detailHalfWidth) / this.detailPerPixel && dy < (1.3 * this.detailHalf) / this.detailPerPixel;
    };
    // un glisser (ou le clic qui vient d'ouvrir la fiche) se termine aussi
    // par un « click » : il ne doit rien fermer
    let dragged = false;

    canvas.addEventListener('click', (e) => {
      if (pickBox(e)) {
        onBox = false;
        canvas.style.cursor = '';
        this.toggle();
      }
      // fiche ouverte : un vrai clic, nettement à côté du produit, la ferme
      else if (this.current && !dragged && !nearProduct(e)) this.closeDetail();
      dragged = false;
    });
    canvas.addEventListener('pointerdown', (e) => {
      last = point(e);
      // un tap sur un ingrédient le fait sauter, sans attraper le produit ni
      // fermer la fiche
      if (this.current && this.ingredients?.flick(last)) {
        dragged = true;
        return;
      }
      dragged = false;
      // défilé : on l'attrape n'importe où dans la scène
      if (!this.current) {
        if (this.p < ARRIVED) return;
        slide = { prod: pick(e), speed: 0, startX: e.clientX, startY: e.clientY, t: e.timeStamp, x: e.clientX };
        canvas.setPointerCapture(e.pointerId);
        canvas.style.cursor = 'grabbing';
        setHovered(null);
        return;
      }
      // fiche ouverte : on attrape le produit n'importe où dans la scène
      const prod = this.current;
      gsap.killTweensOf(prod, 'grab,tilt');
      drag = { prod, startX: e.clientX, startY: e.clientY, vel: 0, x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
    });
    const end = (e) => {
      if (slide) {
        const { prod, speed, startX, startY } = slide;
        slide = null;
        canvas.style.cursor = prod ? 'pointer' : 'grab';
        dragged = Math.hypot(e.clientX - startX, e.clientY - startY) >= 6;
        // presque pas bougé : un clic ; le produit central ouvre sa fiche,
        // un autre vient au centre
        if (e.type === 'pointerup' && !dragged) {
          if (prod) {
            if (prod === this.centered) this.openDetail(prod);
            else this.centerOn(prod);
          }
          dragged = true;
          return;
        }
        // élan, puis calage sur un produit ; lâché sans élan : calage doux
        const flick = gsap.utils.clamp(-3, 3, speed * PARADE.flick);
        if (Math.abs(flick) < PARADE.settle.flick) this.settleParade(Math.round(parade.target + flick));
        else this.aimParade(Math.round(parade.target + flick));
        return;
      }
      if (!drag) return;
      const { prod, startX, startY, vel } = drag;
      drag = null;
      canvas.style.cursor = this.current ? 'grab' : 'pointer';
      dragged = Math.hypot(e.clientX - startX, e.clientY - startY) >= 6;
      // presque pas bougé : c'est un clic, on ouvre la fiche du produit
      if (e.type === 'pointerup' && !dragged) {
        if (!this.current) {
          this.openDetail(prod);
          dragged = true;
        }
        // fiche de Créoles : un clic sur le tube l'ouvre ou le referme
        else if (prod === this.opening?.prod && nearProduct(e)) {
          this.opening.toggle();
          dragged = true;
        }
        return;
      }
      // élan : le produit continue sur sa lancée puis ralentit ; la bascule
      // revient doucement à plat
      gsap.to(prod, { duration: 1.4, ease: 'power3.out', grab: prod.grab + gsap.utils.clamp(-6, 6, vel * 0.08) });
      gsap.to(prod, { duration: TILT.settle, ease: 'power2.out', tilt: 0 });
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);

    // molette ou pavé tactile (horizontal ou vertical) : le défilé avance,
    // puis se cale sur un produit, poussé dans le sens du mouvement (un cran
    // de molette suffit à passer au suivant). La page, d'un seul écran, n'a
    // rien d'autre à faire défiler.
    let snap = null;
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.open || this.current || this.p < ARRIVED) return;
        e.preventDefault();
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        const lines = e.deltaMode === 1 ? 40 : 1;
        this.aimParade(parade.target + (delta * lines) / parade.spacingPx);
        const dir = Math.sign(delta);
        clearTimeout(snap);
        snap = setTimeout(() => {
          this.settleParade(Math.round(parade.target + dir * PARADE.wheel.bias));
        }, PARADE.wheel.snap);
      },
      { passive: false },
    );
  }
}

/* Texture de grain : bruit fin (fibres du carton) et une patine plus large,
   centrés sur le gris moyen, répétable. */
function grainTexture(THREE) {
  const n = 256;
  const fine = new Float32Array(n * n).map(() => Math.random());
  // patine : bruit grossier (grille 16 × 16) interpolé, répété aux bords
  const g = 16;
  const coarse = new Float32Array(g * g).map(() => Math.random());
  const smooth = (t) => t * t * (3 - 2 * t);
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const gx = (x / n) * g;
      const gy = (y / n) * g;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const tx = smooth(gx - x0);
      const ty = smooth(gy - y0);
      const at = (i, j) => coarse[((j % g) * g) + (i % g)];
      const c =
        at(x0, y0) * (1 - tx) * (1 - ty) + at(x0 + 1, y0) * tx * (1 - ty) + at(x0, y0 + 1) * (1 - tx) * ty + at(x0 + 1, y0 + 1) * tx * ty;
      const v = 0.5 + (fine[y * n + x] - 0.5) * GRAIN.fine + (c - 0.5) * GRAIN.patina;
      data.fill(Math.round(Math.min(1, Math.max(0, v)) * 255), (y * n + x) * 4, (y * n + x) * 4 + 3);
      data[(y * n + x) * 4 + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, n, n);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/* Grain appliqué à un matériau : la texture, projetée sur les trois plans
   (triplanaire) dans le repère de l'objet (le grain suit la boîte quand
   elle bouge et ne scintille pas), module légèrement la couleur. */
function addGrain(material, map) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.grainMap = { value: map };
    shader.uniforms.grainAmount = { value: GRAIN.amount };
    shader.uniforms.grainScale = { value: GRAIN.scale };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrainPos;\nvarying vec3 vGrainNormal;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vGrainPos = (modelMatrix * vec4(position, 1.0)).xyz - modelMatrix[3].xyz;
        vGrainNormal = normalize(mat3(modelMatrix) * normal);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform sampler2D grainMap;\nuniform float grainAmount;\nuniform float grainScale;\nvarying vec3 vGrainPos;\nvarying vec3 vGrainNormal;',
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 gw = abs(vGrainNormal);
        gw /= gw.x + gw.y + gw.z;
        vec3 gp = vGrainPos * grainScale;
        float grain = texture2D(grainMap, gp.yz).r * gw.x + texture2D(grainMap, gp.xz).r * gw.y + texture2D(grainMap, gp.xy).r * gw.z;
        diffuseColor.rgb *= 1.0 + (grain - 0.5) * 2.0 * grainAmount;`,
      );
  };
}
