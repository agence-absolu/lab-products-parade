/**
 * Flou de premier plan des fiches à ingrédients, d'après la direction
 * artistique de Charles (`40-ans-coffret/image (2).png` : piments flous
 * devant la salière). Profondeur de champ calée sur le produit en grand :
 * ce qui est derrière lui reste net, ce qui est devant se floute d'autant
 * plus qu'il est près de la caméra.
 *
 * La scène est rendue dans une cible (couleur linéaire, profondeur), puis
 * un shader plein écran la recompose à l'écran (espace de couleur de
 * sortie compris) : chaque pixel moyenne les échantillons d'un disque dont
 * le cercle de flou le couvre (flou « par diffusion » rendu en
 * rassemblement) ; un piment flou déborde ainsi sur le fond net derrière
 * lui, comme dans une photo. Sans flou (autres fiches, coffret), rendu
 * direct à l'écran : rien ne coûte.
 */

// Rayon de flou maximal (px CSS), écart au plan du produit à partir duquel
// le flou commence (part de la distance de mise au point), force (rayon
// maximal atteint à 1 / strength au-delà de start). Réglé (rayon 5) plus doux que
// le premier essai (12 px, 0,04, 5), jugé trop fort : les piments
// proches du tube restent nets, ceux du premier plan modérément flous.
export const FOCUS = { on: true, radius: 5, start: 0.1, strength: 3 };
const TAPS = 40;

export default class CoffretFocus {
  constructor({ THREE, renderer }) {
    Object.assign(this, { THREE, renderer });
    this.size = new THREE.Vector2();
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      depthTexture: new THREE.DepthTexture(1, 1),
      samples: 4,
      type: THREE.HalfFloatType,
    });
    this.material = new THREE.ShaderMaterial({
      defines: { TAPS },
      depthTest: false,
      depthWrite: false,
      fragmentShader: FRAGMENT,
      uniforms: {
        cameraFar: { value: 1 },
        cameraNear: { value: 0.1 },
        focus: { value: 1 },
        radius: { value: 0 },
        start: { value: FOCUS.start },
        strength: { value: FOCUS.strength },
        tColor: { value: this.target.texture },
        tDepth: { value: this.target.depthTexture },
        texel: { value: new THREE.Vector2() },
      },
      vertexShader: VERTEX,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.screen = new THREE.Scene().add(this.quad);
    this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  /* Shader compilé d'avance (préchauffage du coffret). */
  compile() {
    return this.renderer.compileAsync(this.screen, this.flat);
  }

  /* Rendu de la scène ; amount : part du flou (0 à 1, avancement de la
     fiche), focus : distance de mise au point (m, le long de l'axe). */
  render(scene, camera, { amount, focus }) {
    const { renderer, target } = this;
    if (!FOCUS.on || amount <= 0.001) {
      renderer.render(scene, camera);
      return;
    }
    renderer.getDrawingBufferSize(this.size);
    if (target.width !== this.size.x || target.height !== this.size.y) target.setSize(this.size.x, this.size.y);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    const u = this.material.uniforms;
    u.cameraFar.value = camera.far;
    u.cameraNear.value = camera.near;
    u.focus.value = focus;
    u.radius.value = FOCUS.radius * renderer.getPixelRatio() * amount;
    u.start.value = FOCUS.start;
    u.strength.value = FOCUS.strength;
    u.texel.value.set(1 / this.size.x, 1 / this.size.y);
    renderer.render(this.screen, this.flat);
  }
}

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  #include <packing>
  varying vec2 vUv;
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform vec2 texel;
  uniform float cameraNear;
  uniform float cameraFar;
  uniform float focus;
  uniform float radius;
  uniform float start;
  uniform float strength;

  // rayon du cercle de flou (px de la cible) : nul derrière le plan du
  // produit, croissant devant lui
  float coc(vec2 uv) {
    float z = -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, cameraNear, cameraFar);
    return clamp((focus / z - 1.0 - start) * strength, 0.0, 1.0) * radius;
  }

  void main() {
    vec4 sum = texture2D(tColor, vUv);
    float total = 1.0;
    if (radius >= 0.5) {
      // disque de Vogel : échantillons répartis régulièrement
      for (int i = 0; i < TAPS; i++) {
        float r = sqrt((float(i) + 0.5) / float(TAPS)) * radius;
        float a = float(i) * 2.39996323;
        vec2 uv = vUv + vec2(cos(a), sin(a)) * r * texel;
        // compte si son cercle de flou couvre ce pixel
        float w = smoothstep(r - 1.0, r + 1.0, coc(uv));
        sum += texture2D(tColor, uv) * w;
        total += w;
      }
    }
    gl_FragColor = sum / total;
    #include <colorspace_fragment>
  }
`;
