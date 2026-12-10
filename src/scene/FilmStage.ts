import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  evaluateFilmTimeline,
  FILM_DURATION,
  IMPACT_EVENTS,
  quantizeFilmTime,
  type FilmFrameState,
} from '../film/choreography';
import { createMaterialLibrary, type MaterialLibrary } from './materials';
import { buildDiorama, type AnimatedDioramaRefs } from './dioramaBuilder';
import { buildCast, type CastBundle } from './characterBuilder';
import { createCinemaPostPipeline, type CinemaPostPipeline } from './postEffects';
import { CinemaAudioEngine } from './audioEngine';

export type CameraMode = 'director' | 'orbit' | 'poko' | 'mochi' | 'bloop' | 'diorama';

export interface FilmUiSnapshot {
  time: number;
  actIndex: number;
  actTitle: string;
  actSubtitle: string;
  isPlaying: boolean;
  fps: 24 | 60;
  cameraMode: CameraMode;
  soundEnabled: boolean;
}

const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _skySunWarm = new THREE.Color('#fff2db');
const _skySunGolden = new THREE.Color('#ffd394');
const _rimWarm = new THREE.Color('#ffd6aa');
const _rimGolden = new THREE.Color('#ffaa70');

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Builds a cohesive pastel-warm sunlit sky dome matching horizon fog */
function createPastelSkyDome(): { mesh: THREE.Mesh; material: THREE.ShaderMaterial } {
  const geo = new THREE.SphereGeometry(110, 28, 20);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#8ecae6') },
      uMidColor: { value: new THREE.Color('#d8eff7') },
      uHorizonColor: { value: new THREE.Color('#ffeed8') },
      uGoldenWarmth: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPosition = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform float uGoldenWarmth;
      varying vec3 vWorldPosition;

      void main() {
        float h = normalize(vWorldPosition).y;
        vec3 horizon = mix(uHorizonColor, vec3(1.0, 0.85, 0.68), uGoldenWarmth);
        vec3 mid = mix(uMidColor, vec3(1.0, 0.91, 0.80), uGoldenWarmth * 0.65);
        vec3 top = mix(uTopColor, vec3(0.58, 0.77, 0.90), uGoldenWarmth * 0.5);

        vec3 col = mix(horizon, mid, smoothstep(-0.02, 0.24, h));
        col = mix(col, top, smoothstep(0.24, 0.72, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  return { mesh, material };
}

export class FilmStage {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private mats: MaterialLibrary;
  private diorama: AnimatedDioramaRefs;
  private cast: CastBundle;
  private postPipeline: CinemaPostPipeline | null = null;
  private skyDome: { mesh: THREE.Mesh; material: THREE.ShaderMaterial };
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private berryLight: THREE.PointLight;
  private audio = new CinemaAudioEngine();

  private isPlaying = true;
  private rawFilmTime = 0.0;
  private lastEvaluatedTime = -1;
  private fps: 24 | 60 = 24;
  private cameraMode: CameraMode = 'director';
  private extraPopBoost = 0;
  private lastFrameTs = 0;
  private lastUiSyncTs = 0;
  private frameId = 0;
  private disposed = false;
  private latestFrame: FilmFrameState;
  private onUiUpdate: (snap: FilmUiSnapshot) => void;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, onUiUpdate: (snap: FilmUiSnapshot) => void) {
    this.container = container;
    this.onUiUpdate = onUiUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    // 1. Calibrated ACES Filmic WebGLRenderer with Software-WebGL guard
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'film-canvas');
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Pastel Horizon Fog & Mandatory Studio RoomEnvironment GI
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#ffebd2');
    this.scene.fog = new THREE.FogExp2('#ffebd2', 0.0105);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.045).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.38;
    pmrem.dispose();

    // 3. Cinema Perspective Camera & Smooth OrbitControls
    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.25, 220);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 5.0;
    this.controls.maxDistance = 34.0;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minPolarAngle = 0.25;

    // Hand over smoothly to Free Orbit when the viewer drags the 3D scene directly
    this.controls.addEventListener('start', () => {
      if (this.cameraMode !== 'orbit') {
        this.cameraMode = 'orbit';
        this.emitUiSnapshot();
      }
    });

    // 4. Pixar-Grade Warm Diffused Sunlight + Rich Sky/Earth GI + Peach Rim Rig
    const hemiLight = new THREE.HemisphereLight('#8dc9f5', '#ad7246', 0.64);
    hemiLight.position.set(0, 35, 0);
    this.scene.add(hemiLight);

    this.keyLight = new THREE.DirectionalLight('#ffe6be', 1.72);
    this.keyLight.position.set(14, 22, 13);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 52;
    const d = 14.5;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.radius = 4;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    // Subtle warm sunlit bounce fill from opposite low angle (preserves 3D form contrast)
    const bounceFill = new THREE.DirectionalLight('#ffddb8', 0.24);
    bounceFill.position.set(-14, 7, 10);
    this.scene.add(bounceFill);

    // Peach back-rim light to carve crisp bright silhouettes on rounded vinyl characters
    this.rimLight = new THREE.DirectionalLight('#ffc285', 0.82);
    this.rimLight.position.set(-10, 14, -18);
    this.scene.add(this.rimLight);

    // 3 Warm Pixar Storytelling Accent PointLights (within budget, unshadowed):
    // 1) Cozy Cottage porch lantern warm amber glow
    const cottageLanternLight = new THREE.PointLight('#ffc86b', 2.0, 8.0, 1.9);
    cottageLanternLight.position.set(-2.9, 4.1, 1.2);
    this.scene.add(cottageLanternLight);

    // 2) Village plaza garden lantern warm accent
    const plazaLanternLight = new THREE.PointLight('#ffd27a', 1.6, 7.0, 1.9);
    plazaLanternLight.position.set(3.15, 3.45, -0.45);
    this.scene.add(plazaLanternLight);

    // 3) Dynamic Golden Berry aura light that travels with the Hero Berry!
    this.berryLight = new THREE.PointLight('#ffca4a', 2.2, 6.8, 1.9);
    this.scene.add(this.berryLight);

    // 5. Pastel Sky Dome, Diorama World & Articulated Vinyl Cast
    this.skyDome = createPastelSkyDome();
    this.scene.add(this.skyDome.mesh);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.mats = createMaterialLibrary(maxAniso);
    this.diorama = buildDiorama(this.mats);
    this.scene.add(this.diorama.root);

    this.cast = buildCast(this.mats);
    this.scene.add(this.cast.root);

    // 6. Subtle Tilt-Shift DOF & Soft Film Bloom Post-Processing (GPU path only)
    if (!this.isSoftwareGl) {
      this.postPipeline = createCinemaPostPipeline(
        this.renderer,
        this.scene,
        this.camera,
        width,
        height
      );
    }

    // Apply initial frame immediately so first paint is never empty or misframed
    this.latestFrame = evaluateFilmTimeline(0.0);
    this.applyFilmFrame(this.latestFrame, 0.016, true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Responsive ResizeObserver
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // WebGL context loss resilience
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.emitUiSnapshot();
    this.lastFrameTs = performance.now();
    this.tick();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.postPipeline) {
      this.postPipeline.setSize(width, height);
    }
  }

  public setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    this.emitUiSnapshot();
  }

  public togglePlay(): void {
    this.isPlaying = !this.isPlaying;
    this.emitUiSnapshot();
  }

  public seekTo(seconds: number): void {
    this.rawFilmTime = ((seconds % FILM_DURATION) + FILM_DURATION) % FILM_DURATION;
    this.lastEvaluatedTime = this.rawFilmTime;
    const snapTime = quantizeFilmTime(this.rawFilmTime, this.fps);
    this.latestFrame = evaluateFilmTimeline(snapTime);
    this.applyFilmFrame(this.latestFrame, 0.016, this.cameraMode === 'director');
    this.emitUiSnapshot();
  }

  public setFps(fps: 24 | 60): void {
    this.fps = fps;
    this.emitUiSnapshot();
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.emitUiSnapshot();
  }

  public setSoundEnabled(enabled: boolean): void {
    this.audio.setEnabled(enabled);
    if (enabled) {
      this.audio.playFoley('sparkle');
    }
    this.emitUiSnapshot();
  }

  /** Interactive slapstick trigger: launches a cheerful puff-star burst + bouncy foliage pop */
  public triggerBoing(): void {
    this.extraPopBoost = 1.0;
    this.cast.particles.emit(this.latestFrame.poko.position, 'confetti');
    this.cast.particles.emit(this.latestFrame.berry.position, 'sparkle');
    this.audio.playFoley('boing');
  }

  private emitUiSnapshot(): void {
    const f = this.latestFrame;
    this.onUiUpdate({
      time: this.rawFilmTime,
      actIndex: f.act.index,
      actTitle: f.act.title,
      actSubtitle: f.act.subtitle,
      isPlaying: this.isPlaying,
      fps: this.fps,
      cameraMode: this.cameraMode,
      soundEnabled: this.audio.isEnabled(),
    });
  }

  private checkImpactTriggers(prevTime: number, currTime: number): void {
    if (prevTime < 0 || !this.isPlaying) return;
    // Detect wrap-around safely
    const wrapped = currTime < prevTime;
    for (const ev of IMPACT_EVENTS) {
      const crossed = wrapped
        ? ev.time > prevTime || ev.time <= currTime
        : ev.time > prevTime && ev.time <= currTime;
      if (crossed) {
        this.cast.particles.emit(ev.position, ev.kind);
        this.audio.playFoley(ev.kind);
      }
    }
  }

  private applyFilmFrame(frame: FilmFrameState, dt: number, snapCamera: boolean): void {
    // 1. Update articulated characters & Hero Golden Berry
    this.cast.poko.applyPose(frame.poko);
    this.cast.mochi.applyPose(frame.mochi);
    this.cast.bloop.applyPose(frame.bloop);
    this.cast.pip.applyPose(frame.pip);
    this.cast.berry.applyPose(frame.berry);

    // 2. Update living miniature diorama animations
    this.diorama.windmillBlades.rotation.z = -frame.windmillAngle;
    this.diorama.seesawPlank.rotation.z = frame.seesawTilt;
    this.diorama.mushroomCap.scale.set(
      1 / Math.sqrt(frame.mushroomSquash),
      frame.mushroomSquash,
      1 / Math.sqrt(frame.mushroomSquash)
    );
    this.diorama.berryCart.scale.set(
      1 / Math.sqrt(frame.cartBounce),
      frame.cartBounce,
      1 / Math.sqrt(frame.cartBounce)
    );
    this.diorama.waterMaterial.uniforms.uTime.value = frame.time;
    this.diorama.waterfallMaterial.uniforms.uTime.value = frame.time;
    this.diorama.sunbeamMaterial.uniforms.uTime.value = frame.time;
    this.diorama.sunbeamMaterial.uniforms.uWarmth.value = frame.goldenWarmth;
    this.diorama.updatePopInAndSway(frame.time, frame.popInWave, this.extraPopBoost);

    // Dynamic golden glow tracks the Giant Golden Berry!
    this.berryLight.position.set(
      frame.berry.position.x,
      frame.berry.position.y + 0.35,
      frame.berry.position.z
    );
    this.berryLight.intensity = 1.8 + frame.berry.glow * 1.6;

    // 3. Update warm sunlight / golden hour atmosphere
    this.skyDome.material.uniforms.uGoldenWarmth.value = frame.goldenWarmth;
    this.keyLight.color.lerpColors(_skySunWarm, _skySunGolden, frame.goldenWarmth * 0.72);
    this.rimLight.color.lerpColors(_rimWarm, _rimGolden, frame.goldenWarmth * 0.75);
    if (this.postPipeline) {
      this.postPipeline.setGoldenWarmth(frame.goldenWarmth);
    }

    // 4. Camera Choreography vs Character Focus vs Free Orbit
    if (this.cameraMode !== 'orbit') {
      let desiredFov = frame.camera.fov;
      if (this.cameraMode === 'director') {
        _camTargetPos.set(frame.camera.position.x, frame.camera.position.y, frame.camera.position.z);
        _camTargetLook.set(frame.camera.target.x, frame.camera.target.y, frame.camera.target.z);
      } else if (this.cameraMode === 'poko') {
        _camTargetLook.set(frame.poko.position.x, frame.poko.position.y + 0.9, frame.poko.position.z);
        _camTargetPos.set(
          frame.poko.position.x + 3.4,
          frame.poko.position.y + 2.6,
          frame.poko.position.z + 5.6
        );
        desiredFov = 32;
      } else if (this.cameraMode === 'mochi') {
        _camTargetLook.set(frame.mochi.position.x, frame.mochi.position.y + 0.7, frame.mochi.position.z);
        _camTargetPos.set(
          frame.mochi.position.x - 2.6,
          frame.mochi.position.y + 2.3,
          frame.mochi.position.z + 4.8
        );
        desiredFov = 32;
      } else if (this.cameraMode === 'bloop') {
        _camTargetLook.set(frame.bloop.position.x, frame.bloop.position.y + 0.75, frame.bloop.position.z);
        _camTargetPos.set(
          frame.bloop.position.x - 2.8,
          frame.bloop.position.y + 2.3,
          frame.bloop.position.z + 4.9
        );
        desiredFov = 32;
      } else {
        // Panoramic Diorama overview
        _camTargetPos.set(-10.2, 11.4, 18.8);
        _camTargetLook.set(0.0, 2.0, -0.3);
        desiredFov = 34;
      }

      if (snapCamera) {
        this.camera.position.copy(_camTargetPos);
        this.controls.target.copy(_camTargetLook);
        this.camera.fov = desiredFov;
        this.camera.updateProjectionMatrix();
      } else {
        const dampAlpha = 1 - Math.exp(-5.5 * dt);
        this.camera.position.lerp(_camTargetPos, dampAlpha);
        this.controls.target.lerp(_camTargetLook, dampAlpha);
        if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
          this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, desiredFov, dampAlpha);
          this.camera.updateProjectionMatrix();
        }
      }
      this.camera.lookAt(this.controls.target);
    }

    this.controls.update();
  }

  /** Software-WebGL friendly pacing via WebGL2 fenceSync (never raw setTimeout after render) */
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 6);
    } else {
      this.frameId = window.setTimeout(cb, 90);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.min(0.1, Math.max(0.001, (now - this.lastFrameTs) / 1000));
    this.lastFrameTs = now;

    if (this.isPlaying) {
      const prevTime = this.rawFilmTime;
      this.rawFilmTime = (this.rawFilmTime + rawDt) % FILM_DURATION;
      this.checkImpactTriggers(prevTime, this.rawFilmTime);
      this.audio.syncScore(this.rawFilmTime, true);
    }

    if (this.extraPopBoost > 0.001) {
      this.extraPopBoost = Math.max(0, this.extraPopBoost - rawDt * 1.8);
    }

    // Smooth 24fps film cadence (or 60fps continuous)
    const quantizedTime = quantizeFilmTime(this.rawFilmTime, this.fps);
    if (quantizedTime !== this.lastEvaluatedTime || this.extraPopBoost > 0) {
      this.lastEvaluatedTime = quantizedTime;
      this.latestFrame = evaluateFilmTimeline(quantizedTime);
    }

    this.cast.particles.update(rawDt);
    this.applyFilmFrame(this.latestFrame, rawDt, false);

    if (this.postPipeline && !this.isSoftwareGl) {
      this.postPipeline.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Throttle React HUD updates to <= 8Hz so React never slows down WebGL
    if (now - this.lastUiSyncTs > 125) {
      this.lastUiSyncTs = now;
      this.emitUiSnapshot();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.diorama.dispose();
    this.cast.dispose();
    this.mats.dispose();
    this.skyDome.mesh.geometry.dispose();
    this.skyDome.material.dispose();
    this.postPipeline?.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
