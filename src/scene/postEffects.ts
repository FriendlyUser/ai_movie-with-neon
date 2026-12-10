import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/**
 * Custom subtle tilt-shift miniature depth-of-field + cozy warm film grading shader.
 * Gives the terraced diorama a tactile handcrafted stop-motion / Pixar lens feel.
 */
const TiltShiftFilmShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1440, 900) },
    uFocusY: { value: 0.5 },
    uBlurAmount: { value: 1.0 },
    uGoldenWarmth: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uFocusY;
    uniform float uBlurAmount;
    uniform float uGoldenWarmth;
    varying vec2 vUv;

    void main() {
      // Subtle tilt-shift blur band: crisp in middle focal plane, gently softened at top/bottom
      float distFromBand = abs(vUv.y - uFocusY);
      float coc = smoothstep(0.16, 0.52, distFromBand) * uBlurAmount;
      vec2 texel = (1.0 / uResolution) * (1.2 + coc * 3.4);

      vec4 sum = texture2D(tDiffuse, vUv) * 0.28;
      if (coc > 0.01) {
        sum += texture2D(tDiffuse, vUv + vec2( texel.x,  texel.y)) * 0.09;
        sum += texture2D(tDiffuse, vUv + vec2(-texel.x,  texel.y)) * 0.09;
        sum += texture2D(tDiffuse, vUv + vec2( texel.x, -texel.y)) * 0.09;
        sum += texture2D(tDiffuse, vUv + vec2(-texel.x, -texel.y)) * 0.09;
        sum += texture2D(tDiffuse, vUv + vec2( texel.x * 1.6, 0.0)) * 0.09;
        sum += texture2D(tDiffuse, vUv + vec2(-texel.x * 1.6, 0.0)) * 0.09;
        sum += texture2D(tDiffuse, vUv + vec2(0.0,  texel.y * 1.6)) * 0.09;
        sum += texture2D(tDiffuse, vUv + vec2(0.0, -texel.y * 1.6)) * 0.09;
      } else {
        sum = texture2D(tDiffuse, vUv);
      }

      vec3 col = sum.rgb;

      // Subtle warm golden-hour push in Act 6
      vec3 warmTint = vec3(1.06, 1.01, 0.93);
      col = mix(col, col * warmTint, uGoldenWarmth * 0.65);

      // Gentle storybook sunny vignette (soft warm edge, never muddy dark)
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * 0.22;
      col *= vig;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export interface CinemaPostPipeline {
  composer: EffectComposer;
  setSize: (width: number, height: number) => void;
  setGoldenWarmth: (warmth: number) => void;
  setTiltShiftEnabled: (enabled: boolean) => void;
  render: () => void;
  dispose: () => void;
}

export function createCinemaPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number
): CinemaPostPipeline {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  // Very gentle pastel bloom so sunlit speculars & golden berry glow warmly
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
    0.2,
    0.55,
    0.88
  );
  composer.addPass(bloomPass);

  // Subtle miniature tilt-shift DOF & warm vignette
  const tiltShiftPass = new ShaderPass(TiltShiftFilmShader);
  tiltShiftPass.uniforms.uResolution.value.set(width, height);
  composer.addPass(tiltShiftPass);

  // Proper ACES tone-mapping + sRGB output pass
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    composer,
    setSize: (w, h) => {
      composer.setSize(w, h);
      bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
      tiltShiftPass.uniforms.uResolution.value.set(w, h);
    },
    setGoldenWarmth: (warmth) => {
      tiltShiftPass.uniforms.uGoldenWarmth.value = warmth;
    },
    setTiltShiftEnabled: (enabled) => {
      tiltShiftPass.uniforms.uBlurAmount.value = enabled ? 1.0 : 0.0;
    },
    render: () => composer.render(),
    dispose: () => {
      composer.dispose();
    },
  };
}
