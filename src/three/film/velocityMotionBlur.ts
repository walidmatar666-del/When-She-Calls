import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { FilmCutVersion } from '../../data/shotList';

const MAX_UV_VEL = 0.25;
const TARGET_FRAME_SEC = 1 / 24;
const MAX_CONTINUOUS_TIME_JUMP_SEC = 0.25;

// 0.5 encoded with 65534 steps: 32767 = 127 * 256 + 255 -> exact zero velocity
const ZERO_VEL_R = 127 / 255;
const ZERO_VEL_G = 1.0;
const ZERO_VEL_B = 127 / 255;
const ZERO_VEL_A = 1.0;

const VELOCITY_VERTEX_SHADER = /* glsl */ `
varying vec4 vCurrClip;
varying vec4 vPrevClip;

uniform mat4 uCurrViewProj;
uniform mat4 uPrevViewProj;
uniform mat4 uPrevModelMatrix;

#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>

#ifdef USE_SKINNING
  uniform float uHasPrevBoneTexture;
  uniform highp sampler2D uPrevBoneTexture;
  uniform mat4 uPrevBindMatrix;
  uniform mat4 uPrevBindMatrixInverse;

  mat4 getPrevBoneMatrix( const in float i ) {
    int size = textureSize( uPrevBoneTexture, 0 ).x;
    int j = int( i ) * 4;
    int x = j % size;
    int y = j / size;
    vec4 v1 = texelFetch( uPrevBoneTexture, ivec2( x, y ), 0 );
    vec4 v2 = texelFetch( uPrevBoneTexture, ivec2( x + 1, y ), 0 );
    vec4 v3 = texelFetch( uPrevBoneTexture, ivec2( x + 2, y ), 0 );
    vec4 v4 = texelFetch( uPrevBoneTexture, ivec2( x + 3, y ), 0 );
    return mat4( v1, v2, v3, v4 );
  }
#endif

void main() {
  vec3 transformed = vec3( position );
  #include <morphtarget_vertex>

  vec3 currLocal = transformed;
  vec3 prevLocal = transformed;

  #ifdef USE_SKINNING
    mat4 boneMatX = getBoneMatrix( skinIndex.x );
    mat4 boneMatY = getBoneMatrix( skinIndex.y );
    mat4 boneMatZ = getBoneMatrix( skinIndex.z );
    mat4 boneMatW = getBoneMatrix( skinIndex.w );

    vec4 skinVertex = bindMatrix * vec4( currLocal, 1.0 );
    vec4 skinned = vec4( 0.0 );
    skinned += boneMatX * skinVertex * skinWeight.x;
    skinned += boneMatY * skinVertex * skinWeight.y;
    skinned += boneMatZ * skinVertex * skinWeight.z;
    skinned += boneMatW * skinVertex * skinWeight.w;
    currLocal = ( bindMatrixInverse * skinned ).xyz;

    if ( uHasPrevBoneTexture > 0.5 ) {
      mat4 pBoneMatX = getPrevBoneMatrix( skinIndex.x );
      mat4 pBoneMatY = getPrevBoneMatrix( skinIndex.y );
      mat4 pBoneMatZ = getPrevBoneMatrix( skinIndex.z );
      mat4 pBoneMatW = getPrevBoneMatrix( skinIndex.w );

      vec4 pSkinVertex = uPrevBindMatrix * vec4( prevLocal, 1.0 );
      vec4 pSkinned = vec4( 0.0 );
      pSkinned += pBoneMatX * pSkinVertex * skinWeight.x;
      pSkinned += pBoneMatY * pSkinVertex * skinWeight.y;
      pSkinned += pBoneMatZ * pSkinVertex * skinWeight.z;
      pSkinned += pBoneMatW * pSkinVertex * skinWeight.w;
      prevLocal = ( uPrevBindMatrixInverse * pSkinned ).xyz;
    } else {
      prevLocal = currLocal;
    }
  #endif

  vec4 currInstanced = vec4( currLocal, 1.0 );
  vec4 prevInstanced = vec4( prevLocal, 1.0 );
  #ifdef USE_INSTANCING
    currInstanced = instanceMatrix * currInstanced;
    prevInstanced = instanceMatrix * prevInstanced;
  #endif

  vec4 currWorld = modelMatrix * currInstanced;
  vec4 prevWorld = uPrevModelMatrix * prevInstanced;

  vCurrClip = uCurrViewProj * currWorld;
  vPrevClip = uPrevViewProj * prevWorld;
  gl_Position = vCurrClip;
}
`;

const VELOCITY_FRAGMENT_SHADER = /* glsl */ `
varying vec4 vCurrClip;
varying vec4 vPrevClip;

const float MAX_UV_VEL = 0.25;

vec2 pack16( float normalized ) {
  float q = floor( clamp( normalized, 0.0, 1.0 ) * 65534.0 + 0.5 );
  float hi = floor( q / 256.0 );
  float lo = q - hi * 256.0;
  return vec2( hi / 255.0, lo / 255.0 );
}

void main() {
  float currW = abs( vCurrClip.w ) > 1e-5 ? vCurrClip.w : ( vCurrClip.w >= 0.0 ? 1e-5 : -1e-5 );
  float prevW = abs( vPrevClip.w ) > 1e-5 ? vPrevClip.w : ( vPrevClip.w >= 0.0 ? 1e-5 : -1e-5 );
  vec2 currNdc = vCurrClip.xy / currW;
  vec2 prevNdc = vPrevClip.xy / prevW;
  vec2 velUv = ( currNdc - prevNdc ) * 0.5;
  vec2 norm = velUv / ( 2.0 * MAX_UV_VEL ) + 0.5;
  gl_FragColor = vec4( pack16( norm.x ), pack16( norm.y ) );
}
`;

const MOTION_BLUR_SHADER = {
  name: 'Cinema180MotionBlurShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tVelocity: { value: null as THREE.Texture | null },
    uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 540) },
    uShutterScale: { value: 0.5 }, // 180-degree film shutter
    uVelocityTimeScale: { value: 1.0 },
    uMaxBlurUv: { value: 0.018 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tVelocity;
    uniform vec2 uTexelSize;
    uniform float uShutterScale;
    uniform float uVelocityTimeScale;
    uniform float uMaxBlurUv;

    varying vec2 vUv;

    const float MAX_UV_VEL = 0.25;

    float unpack16( float hi, float lo ) {
      float q = floor( hi * 255.0 + 0.5 ) * 256.0 + floor( lo * 255.0 + 0.5 );
      return q / 65534.0;
    }

    vec2 decodeVelocity( vec2 uv ) {
      vec4 packed = texture2D( tVelocity, clamp( uv, vec2( 0.0005 ), vec2( 0.9995 ) ) );
      float nx = unpack16( packed.r, packed.g );
      float ny = unpack16( packed.b, packed.a );
      vec2 raw = vec2( ( nx - 0.5 ) * ( 2.0 * MAX_UV_VEL ), ( ny - 0.5 ) * ( 2.0 * MAX_UV_VEL ) );
      vec2 scaled = raw * uShutterScale * uVelocityTimeScale;
      float mag = length( scaled );
      if ( mag > uMaxBlurUv && mag > 1e-6 ) {
        scaled *= uMaxBlurUv / mag;
      }
      return scaled;
    }

    void main() {
      vec4 center = texture2D( tDiffuse, vUv );
      vec2 vCenter = decodeVelocity( vUv );
      float centerSpeed = length( vCenter );

      vec2 blurVel = vCenter;
      bool centerStatic = centerSpeed < 0.00035;

      if ( centerStatic ) {
        vec2 nOffset = uTexelSize * 2.25;
        vec2 vN0 = decodeVelocity( vUv + vec2(  nOffset.x,  nOffset.y ) );
        vec2 vN1 = decodeVelocity( vUv + vec2( -nOffset.x,  nOffset.y ) );
        vec2 vN2 = decodeVelocity( vUv + vec2(  nOffset.x, -nOffset.y ) );
        vec2 vN3 = decodeVelocity( vUv + vec2( -nOffset.x, -nOffset.y ) );

        vec2 maxNeighbor = vN0;
        float maxLen = length( vN0 );
        if ( length( vN1 ) > maxLen ) { maxNeighbor = vN1; maxLen = length( vN1 ); }
        if ( length( vN2 ) > maxLen ) { maxNeighbor = vN2; maxLen = length( vN2 ); }
        if ( length( vN3 ) > maxLen ) { maxNeighbor = vN3; maxLen = length( vN3 ); }

        if ( maxLen < 0.00085 ) {
          gl_FragColor = center;
          return;
        }
        blurVel = maxNeighbor * 0.75;
      }

      float blurSpeed = length( blurVel );
      if ( blurSpeed < 0.00035 ) {
        gl_FragColor = center;
        return;
      }

      vec3 accum = center.rgb;
      float totalWeight = 1.0;

      // 8 symmetric offsets across [-0.5 .. +0.5] of the 180-degree shutter vector
      for ( int i = -4; i <= 4; i++ ) {
        if ( i == 0 ) continue;
        float frac = float( i ) / 8.0; // -0.5 .. +0.5
        vec2 sampleUv = clamp( vUv + blurVel * frac, vec2( 0.0005 ), vec2( 0.9995 ) );
        vec2 vTap = decodeVelocity( sampleUv );
        float tapSpeed = length( vTap );

        float sampleWeight = 1.0 - abs( frac ) * 0.65;
        if ( centerStatic ) {
          // On static boundary pixels, only pull moving foreground samples sweeping over this border
          if ( tapSpeed < 0.00055 ) {
            continue;
          }
          sampleWeight *= 0.65;
        } else if ( tapSpeed < centerSpeed * 0.25 ) {
          // Soften bleed from static background onto moving silhouette interiors
          sampleWeight *= 0.42;
        }

        vec3 sampleColor = texture2D( tDiffuse, sampleUv ).rgb;
        accum += sampleColor * sampleWeight;
        totalWeight += sampleWeight;
      }

      gl_FragColor = vec4( accum / max( totalWeight, 1e-4 ), center.a );
    }
  `,
};

interface PrevSkeletonRecord {
  data: Float32Array;
  texture: THREE.DataTexture;
  width: number;
  height: number;
  valid: boolean;
}

interface PrevBindRecord {
  bindMatrix: THREE.Matrix4;
  bindMatrixInverse: THREE.Matrix4;
  valid: boolean;
}

function shouldSkipVelocityMesh(mesh: THREE.Mesh): boolean {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  let hasDepthWrite = false;
  for (const mat of mats) {
    if (mat && mat.depthWrite !== false) {
      hasDepthWrite = true;
      break;
    }
  }
  return !hasDepthWrite;
}

export function computeVelocityTimeScale(timeDeltaSec: number): number {
  if (!(timeDeltaSec > 0)) return 0;
  const clampedDt = Math.max(1 / 144, Math.min(0.1, timeDeltaSec));
  return Math.max(0.35, Math.min(2.5, TARGET_FRAME_SEC / clampedDt));
}

export function shouldResetVelocityHistory(params: {
  hasHistory: boolean;
  prevShotCode: string | null;
  nextShotCode: string;
  prevCutVersion: FilmCutVersion | null;
  nextCutVersion: FilmCutVersion;
  prevTimeSec: number;
  nextTimeSec: number;
}): boolean {
  if (!params.hasHistory) return true;
  if (params.prevShotCode !== params.nextShotCode) return true;
  if (params.prevCutVersion !== params.nextCutVersion) return true;
  const dt = params.nextTimeSec - params.prevTimeSec;
  if (dt < 0 || dt > MAX_CONTINUOUS_TIME_JUMP_SEC) return true;
  return false;
}

export interface VelocityMotionBlurController {
  pass: ShaderPass;
  velocityTarget: THREE.WebGLRenderTarget;
  prepareAndRenderVelocity: (params: {
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.Camera;
    shotCode: string;
    cutVersion: FilmCutVersion;
    timeSec: number;
    enabled: boolean;
  }) => boolean;
  captureFrameHistory: (params: {
    scene: THREE.Scene;
    camera: THREE.Camera;
    shotCode: string;
    cutVersion: FilmCutVersion;
    timeSec: number;
  }) => void;
  resetHistory: () => void;
  resize: (width: number, height: number, pixelRatio: number) => void;
  dispose: () => void;
}

export function createVelocityMotionBlurController(
  width: number,
  height: number,
  pixelRatio: number,
): VelocityMotionBlurController {
  const targetWidth = Math.max(1, Math.round(width * pixelRatio));
  const targetHeight = Math.max(1, Math.round(height * pixelRatio));

  const velocityTarget = new THREE.WebGLRenderTarget(targetWidth, targetHeight, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: true,
    stencilBuffer: false,
    generateMipmaps: false,
  });
  velocityTarget.texture.name = 'CinemaVelocityBuffer';

  const fallbackBoneData = new Float32Array(16);
  const fallbackBoneTexture = new THREE.DataTexture(
    fallbackBoneData,
    4,
    1,
    THREE.RGBAFormat,
    THREE.FloatType,
  );
  fallbackBoneTexture.minFilter = THREE.NearestFilter;
  fallbackBoneTexture.magFilter = THREE.NearestFilter;
  fallbackBoneTexture.needsUpdate = true;

  const currViewProj = new THREE.Matrix4();
  const prevViewProj = new THREE.Matrix4();
  const clearColorSaved = new THREE.Color();
  const zeroClearColor = new THREE.Color(ZERO_VEL_R, ZERO_VEL_G, ZERO_VEL_B);

  const prevModelMatrices = new WeakMap<THREE.Object3D, THREE.Matrix4>();
  const prevSkeletons = new Map<THREE.Skeleton, PrevSkeletonRecord>();
  const prevBinds = new WeakMap<THREE.SkinnedMesh, PrevBindRecord>();

  let hasHistory = false;
  let prevShotCode: string | null = null;
  let prevCutVersion: FilmCutVersion | null = null;
  let prevTimeSec = 0;

  const velocityMaterial = new THREE.ShaderMaterial({
    name: 'CinemaVelocityOverrideMaterial',
    vertexShader: VELOCITY_VERTEX_SHADER,
    fragmentShader: VELOCITY_FRAGMENT_SHADER,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: true,
    transparent: false,
    uniforms: {
      uCurrViewProj: { value: currViewProj },
      uPrevViewProj: { value: prevViewProj },
      uPrevModelMatrix: { value: new THREE.Matrix4() },
      uHasPrevBoneTexture: { value: 0 },
      uPrevBoneTexture: { value: fallbackBoneTexture },
      uPrevBindMatrix: { value: new THREE.Matrix4() },
      uPrevBindMatrixInverse: { value: new THREE.Matrix4() },
    },
  });

  velocityMaterial.onBeforeRender = (_renderer, _scene, _camera, _geometry, object) => {
    const prevMat = prevModelMatrices.get(object) ?? object.matrixWorld;
    velocityMaterial.uniforms.uPrevModelMatrix.value.copy(prevMat);

    if (object instanceof THREE.SkinnedMesh) {
      const skelRec = prevSkeletons.get(object.skeleton);
      const bindRec = prevBinds.get(object);
      if (skelRec && skelRec.valid && bindRec && bindRec.valid) {
        velocityMaterial.uniforms.uHasPrevBoneTexture.value = 1;
        velocityMaterial.uniforms.uPrevBoneTexture.value = skelRec.texture;
        velocityMaterial.uniforms.uPrevBindMatrix.value.copy(bindRec.bindMatrix);
        velocityMaterial.uniforms.uPrevBindMatrixInverse.value.copy(
          bindRec.bindMatrixInverse,
        );
      } else {
        velocityMaterial.uniforms.uHasPrevBoneTexture.value = 0;
        velocityMaterial.uniforms.uPrevBoneTexture.value =
          skelRec?.texture ?? fallbackBoneTexture;
        velocityMaterial.uniforms.uPrevBindMatrix.value.copy(object.bindMatrix);
        velocityMaterial.uniforms.uPrevBindMatrixInverse.value.copy(
          object.bindMatrixInverse,
        );
      }
    } else {
      velocityMaterial.uniforms.uHasPrevBoneTexture.value = 0;
    }

    velocityMaterial.uniformsNeedUpdate = true;
  };

  const pass = new ShaderPass(MOTION_BLUR_SHADER);
  pass.uniforms.tVelocity.value = velocityTarget.texture;
  pass.uniforms.uTexelSize.value.set(1 / targetWidth, 1 / targetHeight);
  pass.enabled = false;

  const hiddenMeshesForVelocity: THREE.Mesh[] = [];
  const activeSkeletonsInScene = new Set<THREE.Skeleton>();

  const resetHistory = () => {
    hasHistory = false;
    prevShotCode = null;
    prevCutVersion = null;
    prevTimeSec = 0;
    for (const rec of prevSkeletons.values()) {
      rec.valid = false;
    }
  };

  const prepareAndRenderVelocity: VelocityMotionBlurController['prepareAndRenderVelocity'] = ({
    renderer,
    scene,
    camera,
    shotCode,
    cutVersion,
    timeSec,
    enabled,
  }) => {
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);

    const needsReset = shouldResetVelocityHistory({
      hasHistory,
      prevShotCode,
      nextShotCode: shotCode,
      prevCutVersion,
      nextCutVersion: cutVersion,
      prevTimeSec,
      nextTimeSec: timeSec,
    });

    const dt = timeSec - prevTimeSec;
    const timeScale = needsReset ? 0 : computeVelocityTimeScale(dt);

    if (!enabled || needsReset || timeScale <= 0) {
      pass.enabled = false;
      pass.uniforms.uVelocityTimeScale.value = 0;
      return false;
    }

    activeSkeletonsInScene.clear();
    scene.traverseVisible((obj) => {
      if (obj instanceof THREE.SkinnedMesh && obj.skeleton) {
        activeSkeletonsInScene.add(obj.skeleton);
      }
    });
    for (const skel of activeSkeletonsInScene) {
      skel.update();
      if (skel.boneTexture === null) {
        skel.computeBoneTexture();
      }
    }

    currViewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

    hiddenMeshesForVelocity.length = 0;
    scene.traverseVisible((obj) => {
      if (obj instanceof THREE.Mesh && shouldSkipVelocityMesh(obj)) {
        hiddenMeshesForVelocity.push(obj);
        obj.visible = false;
      }
    });

    const prevTarget = renderer.getRenderTarget();
    const prevOverride = scene.overrideMaterial;
    const prevAutoClear = renderer.autoClear;
    const prevBackground = scene.background;
    const prevFog = scene.fog;
    renderer.getClearColor(clearColorSaved);
    const prevClearAlpha = renderer.getClearAlpha();

    try {
      scene.background = null;
      scene.fog = null;
      scene.overrideMaterial = velocityMaterial;

      renderer.setRenderTarget(velocityTarget);
      renderer.autoClear = true;
      renderer.setClearColor(zeroClearColor, ZERO_VEL_A);
      renderer.clear(true, true, false);
      renderer.render(scene, camera);
    } finally {
      for (const mesh of hiddenMeshesForVelocity) {
        mesh.visible = true;
      }
      hiddenMeshesForVelocity.length = 0;
      scene.overrideMaterial = prevOverride;
      scene.background = prevBackground;
      scene.fog = prevFog;
      renderer.autoClear = prevAutoClear;
      renderer.setClearColor(clearColorSaved, prevClearAlpha);
      renderer.setRenderTarget(prevTarget);
    }

    pass.uniforms.tVelocity.value = velocityTarget.texture;
    pass.uniforms.uVelocityTimeScale.value = timeScale;
    pass.enabled = true;
    return true;
  };

  const captureFrameHistory: VelocityMotionBlurController['captureFrameHistory'] = ({
    scene,
    camera,
    shotCode,
    cutVersion,
    timeSec,
  }) => {
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    prevViewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

    activeSkeletonsInScene.clear();
    scene.traverseVisible((obj) => {
      if (obj instanceof THREE.Mesh) {
        let stored = prevModelMatrices.get(obj);
        if (!stored) {
          stored = new THREE.Matrix4();
          prevModelMatrices.set(obj, stored);
        }
        stored.copy(obj.matrixWorld);

        if (obj instanceof THREE.SkinnedMesh && obj.skeleton) {
          activeSkeletonsInScene.add(obj.skeleton);
          let bindRec = prevBinds.get(obj);
          if (!bindRec) {
            bindRec = {
              bindMatrix: new THREE.Matrix4(),
              bindMatrixInverse: new THREE.Matrix4(),
              valid: false,
            };
            prevBinds.set(obj, bindRec);
          }
          bindRec.bindMatrix.copy(obj.bindMatrix);
          bindRec.bindMatrixInverse.copy(obj.bindMatrixInverse);
          bindRec.valid = true;
        }
      }
    });

    for (const skel of activeSkeletonsInScene) {
      skel.update();
      if (skel.boneTexture === null) {
        skel.computeBoneTexture();
      }
      const tex = skel.boneTexture;
      if (!tex || !tex.image) continue;
      const srcData = tex.image.data as Float32Array | undefined;
      const texWidth = tex.image.width as number;
      const texHeight = tex.image.height as number;
      if (!srcData || !texWidth || !texHeight) continue;

      let rec = prevSkeletons.get(skel);
      if (!rec || rec.width !== texWidth || rec.height !== texHeight) {
        if (rec) {
          rec.texture.dispose();
        }
        const data = new Float32Array(srcData.length);
        const cloneTex = new THREE.DataTexture(
          data,
          texWidth,
          texHeight,
          THREE.RGBAFormat,
          THREE.FloatType,
        );
        cloneTex.minFilter = THREE.NearestFilter;
        cloneTex.magFilter = THREE.NearestFilter;
        cloneTex.generateMipmaps = false;
        rec = {
          data,
          texture: cloneTex,
          width: texWidth,
          height: texHeight,
          valid: false,
        };
        prevSkeletons.set(skel, rec);
      }

      rec.data.set(srcData);
      rec.texture.needsUpdate = true;
      rec.valid = true;
    }

    hasHistory = true;
    prevShotCode = shotCode;
    prevCutVersion = cutVersion;
    prevTimeSec = timeSec;
  };

  const resize = (nextW: number, nextH: number, nextPixelRatio: number) => {
    const rw = Math.max(1, Math.round(nextW * nextPixelRatio));
    const rh = Math.max(1, Math.round(nextH * nextPixelRatio));
    velocityTarget.setSize(rw, rh);
    pass.uniforms.uTexelSize.value.set(1 / rw, 1 / rh);
  };

  const dispose = () => {
    pass.dispose();
    velocityMaterial.dispose();
    velocityTarget.dispose();
    fallbackBoneTexture.dispose();
    for (const rec of prevSkeletons.values()) {
      rec.texture.dispose();
    }
    prevSkeletons.clear();
  };

  return {
    pass,
    velocityTarget,
    prepareAndRenderVelocity,
    captureFrameHistory,
    resetHistory,
    resize,
    dispose,
  };
}
