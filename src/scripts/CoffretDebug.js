import GUI from 'three/addons/libs/lil-gui.module.min.js';
import { GRAIN, PHYSICS, STUDIO, TUNE } from './CoffretIngredients.js';
import { FOCUS } from './CoffretFocus.js';
import { AMBIENT, BEAM, CLOTH, DIM, SHADES, TONE } from './CoffretSet.js';

/**
 * Debugger de l'essai Tex-Mex (?debug dans l'URL) : réglages des piments de
 * Charles (nombre, taille, matières, physique) et du décor des fiches
 * (faisceau, ambiance, lumière générale). Les valeurs modifiées s'appliquent
 * à la volée ; « Copier les réglages » met dans le presse-papiers les
 * constantes à recopier dans CoffretIngredients.js et CoffretSet.js.
 *
 * Panneau de développement : pas de traduction, pas d'accessibilité soignée.
 */
export default function debug(reveal) {
  const { ingredients, set } = reveal;
  const { materials } = ingredients;
  // scène accessible depuis la console (window.coffret), pour mesurer
  const gui = new GUI({ title: 'Essai Tex-Mex' });
  window.coffret = reveal;
  gui.domElement.style.zIndex = 10000;

  // couleurs : le décor assombrit les matériaux à partir de leur couleur
  // d'origine (CoffretSet.tone, gardée dans userData.baseColor) ; on change
  // celle-ci et on force le recalcul de l'assombrissement
  const retone = () => {
    reveal.products.forEach((prod) => (prod.node.userData.tone = undefined));
    Object.values(ingredients.models).forEach(({ node }) => (node.userData.tone = undefined));
  };
  const hex = (m) => `#${(m.userData.baseColor ?? m.color).getHexString()}`;
  const colors = { skin: hex(materials.skin), stem: hex(materials.stem), wall: `#${set.walls.texmex.getHexString()}` };
  const setColor = (m) => (v) => {
    (m.userData.baseColor ?? m.color).set(v);
    m.color.set(v);
    retone();
  };

  // piments : nombre et taille rejouent l'apparition
  const chilis = gui.addFolder('Piments');
  chilis.add(TUNE, 'charles').name('disposition de Charles').onChange(() => ingredients.replay());
  chilis.add(TUNE, 'count', 1, 40, 1).name('nombre (au hasard)').onFinishChange(() => ingredients.replay());
  chilis
    .add(TUNE, 'body', 0.1, 1.2, 0.01)
    .name('corps / hauteur du tube')
    .onFinishChange(() => {
      ingredients.rescale();
      ingredients.replay();
    });
  chilis.add(TUNE, 'spread', 0.1, 1, 0.01).name('étalement (au hasard)').onFinishChange(() => ingredients.replay());
  chilis.add(TUNE, 'front', 0, 4, 0.05).name('vers l\'avant (au hasard)').onFinishChange(() => ingredients.replay());
  chilis.add({ replay: () => ingredients.replay() }, 'replay').name('Rejouer');

  // matières (partagées par toutes les copies : effet immédiat)
  const skin = gui.addFolder('Peau');
  skin.addColor(colors, 'skin').name('couleur').onChange(setColor(materials.skin));
  skin.add(materials.skin, 'roughness', 0, 1, 0.01).name('rugosité');
  skin.add(materials.skin, 'clearcoat', 0, 1, 0.01).name('vernis');
  skin.add(materials.skin, 'clearcoatRoughness', 0, 1, 0.01).name('rugosité du vernis');
  skin.add(materials.skin, 'envMapIntensity', 0, 2, 0.01).name('reflets environnement');
  skin.add(materials.skin, 'specularIntensity', 0, 1, 0.01).name('spéculaire');
  skin.add(GRAIN, 'strength', 0, 2, 0.01).name('grain : relief').onChange(() => ingredients.regrain());
  skin.add(GRAIN, 'repeat', 0.5, 20, 0.5).name('grain : répétitions').onChange(() => ingredients.regrain());
  skin.add(materials.skin, 'sheen', 0, 1, 0.01).name('voile (sheen)');
  skin.add(materials.skin, 'sheenRoughness', 0, 1, 0.01).name('rugosité du voile');
  const occlusion = { on: materials.skin.vertexColors };
  skin
    .add(occlusion, 'on')
    .name('occlusion (sommets)')
    .onChange((v) => {
      Object.values(materials).forEach((m) => {
        m.vertexColors = v;
        m.needsUpdate = true;
      });
    });
  const studio = gui.addFolder('Studio (reflets des piments)');
  studio.add(STUDIO, 'on').name('studio (sinon environnement de la scène)').onChange(() => ingredients.studio());
  studio.add(STUDIO, 'top', 0, 10, 0.1).name('boîte du dessus').onFinishChange(() => ingredients.studio());
  studio.add(STUDIO, 'rim', 0, 10, 0.1).name('bandes en contre-jour').onFinishChange(() => ingredients.studio());
  studio.add(STUDIO, 'yaw', -Math.PI, Math.PI, 0.01).name('rotation (rad)');
  const stem = gui.addFolder('Tige');
  stem.addColor(colors, 'stem').name('couleur').onChange(setColor(materials.stem));
  stem.add(materials.stem, 'roughness', 0, 1, 0.01).name('rugosité');
  stem.add(materials.stem, 'clearcoat', 0, 1, 0.01).name('vernis');

  // physique (hauteurs de produit, secondes) : gravité et matière
  // immédiates, amortissements sur les corps en place aussi
  const physics = gui.addFolder('Physique');
  const world = () => ingredients.world;
  const bodies = (key, v) => ingredients.items.forEach(({ body }) => body && (body[key] = v));
  physics
    .add(PHYSICS, 'gravity', 1, 40, 0.5)
    .name('gravité')
    .onChange((v) => world()?.gravity.set(0, -v, 0));
  physics
    .add(PHYSICS, 'restitution', 0, 1, 0.01)
    .name('rebond')
    .onChange((v) => world() && (world().defaultContactMaterial.restitution = v));
  physics
    .add(PHYSICS, 'friction', 0, 1, 0.01)
    .name('frottement')
    .onChange((v) => world() && (world().defaultContactMaterial.friction = v));
  physics.add(PHYSICS, 'damping', 0, 1, 0.01).name('amortissement').onChange((v) => bodies('linearDamping', v));
  physics.add(PHYSICS, 'spin', 0, 1, 0.01).name('amortissement de rotation').onChange((v) => bodies('angularDamping', v));
  physics.add({ replay: () => ingredients.replay() }, 'replay').name('Reposer');
  physics.close();

  // flou de premier plan (CoffretFocus) : lu à chaque image
  const focus = gui.addFolder('Flou de premier plan');
  focus.add(FOCUS, 'on').name('flou');
  focus.add(FOCUS, 'radius', 0, 40, 0.5).name('rayon maximal (px)');
  focus.add(FOCUS, 'start', 0, 0.5, 0.005).name('début (devant le produit)');
  focus.add(FOCUS, 'strength', 0.5, 20, 0.1).name('progression');

  // décor des fiches (CoffretSet) : lu à chaque image
  const scene = gui.addFolder('Scène');
  scene
    .addColor(colors, 'wall')
    .name('mur Tex-Mex')
    .onChange((v) => set.walls.texmex.set(v));
  const dress = () => set.dress();
  scene.add(CLOTH, 'on').name('toile cirée (sinon crépi)').onChange(dress);
  scene.add(CLOTH, 'tile', 0.2, 10, 0.1).name('toile : carreau (hauteurs de produit)');
  scene.add(CLOTH, 'normal', 0, 3, 0.05).name('toile : relief').onChange(dress);
  scene.add(CLOTH, 'roughness', 0, 1, 0.01).name('toile : rugosité').onChange(dress);
  scene.add(CLOTH, 'tint').name('toile : variations de teinte').onChange(dress);
  scene.add(BEAM, 'intensity', 0, 40, 0.5).name('faisceau : intensité');
  scene
    .add(BEAM, 'angle', 0.2, 1.5, 0.01)
    .name('faisceau : ouverture')
    .onChange((v) => (set.beam.angle = v));
  scene
    .add(BEAM, 'penumbra', 0, 1, 0.01)
    .name('faisceau : flou du bord')
    .onChange((v) => (set.beam.penumbra = v));
  ['x', 'y', 'z'].forEach((axis, i) => scene.add(BEAM.source, i, -8, 8, 0.1).name(`source ${axis}`));
  ['x', 'y', 'z'].forEach((axis, i) => scene.add(BEAM.target, i, -8, 8, 0.1).name(`cible ${axis}`));
  scene.add(AMBIENT, 'bounce', 0, 3, 0.05).name('rebond (sol)');
  scene.add(AMBIENT, 'fill', 0, 2, 0.05).name('ambiance');
  scene.add(SHADES, 'floor', 0.5, 2, 0.01).name('sol / mur');
  scene.add(SHADES, 'bounce', 0, 1, 0.01).name('luminosité du rebond');
  scene.add(SHADES, 'sky', 0, 1, 0.01).name("luminosité de l'ambiance");
  scene.add(SHADES, 'ground', 0, 2, 0.01).name("sol de l'ambiance");
  scene.add(TONE, 'product', 0.3, 1, 0.01).name('produit assombri').onChange(retone);
  scene.add(set.base, 'sun', 0, 4, 0.05).name('soleil (hors décor)');
  scene.add(set.base, 'environment', 0, 2, 0.01).name('environnement (hors décor)');
  scene.add(DIM, 'sun', 0, 1, 0.01).name('soleil atténué de');
  scene.add(DIM, 'environment', 0, 1, 0.01).name('environnement atténué de');
  scene.close();

  // réglages à recopier dans le code
  const round = (v) => Math.round(v * 1000) / 1000;
  const pick = (m, keys) => Object.fromEntries(keys.map((k) => [k, round(m[k])]));
  const js = (o) => JSON.stringify(o).replace(/"([a-zA-Z]+)":/g, '$1: ').replace(/,/g, ', ').replace(/"(0x[0-9a-f]+)"/g, '$1');
  const color = (m) => `0x${(m.userData.baseColor ?? m.color).getHexString()}`;
  gui.add(
    {
      copy: () => {
        const text = [
          '// CoffretIngredients.js',
          `export const TUNE = ${js(TUNE)};`,
          `skin: ${js({ ...pick(materials.skin, ['clearcoat', 'clearcoatRoughness', 'envMapIntensity', 'roughness', 'sheen', 'sheenRoughness', 'specularIntensity']), color: color(materials.skin) })}`,
          `stem: ${js({ ...pick(materials.stem, ['clearcoat', 'roughness']), color: color(materials.stem) })}`,
          `occlusion : ${occlusion.on}`,
          `export const STUDIO = ${js(STUDIO)};`,
          `export const GRAIN = ${js(GRAIN)};`,
          `export const PHYSICS = ${js(PHYSICS)};`,
          '// CoffretFocus.js',
          `export const FOCUS = ${js(FOCUS)};`,
          '// CoffretSet.js',
          `texmex: 0x${set.walls.texmex.getHexString()}`,
          `export const SHADES = ${js(SHADES)};`,
          `export const CLOTH = ${js(CLOTH)};`,
          `export const BEAM = ${js(BEAM)};`,
          `export const AMBIENT = ${js(AMBIENT)};`,
          `export const TONE = ${js(TONE)};`,
          `export const DIM = ${js(DIM)};`,
          '// CoffretReveal.js',
          `sun: ${round(set.base.sun)}, environmentIntensity: ${round(set.base.environment)}`,
        ].join('\n');
        console.log(text);
        navigator.clipboard?.writeText(text);
      },
    },
    'copy',
  ).name('Copier les réglages');
}
