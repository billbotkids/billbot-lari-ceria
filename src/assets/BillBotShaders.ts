import * as THREE from 'three';

export type VisorExpression = 'normal' | 'joy' | 'sad' | 'surprised';

export interface BillBotShaderController {
  setExpression: (expr: VisorExpression) => void;
  update: (time: number, originY: number, lookX?: number, lookY?: number) => void;
  dispose: () => void;
}

interface VisorUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uCenter: { value: number };
  uFit: { value: THREE.Vector2 };
  uPuppy: { value: number };
  uMouth: { value: THREE.Vector4 };
  uMood: { value: THREE.Vector4 };
  uGaze: { value: THREE.Vector4 };
  uBoost: { value: number };
}

/**
 * Exact Three.js GLSL port of Master V4.5 `wajah.gdshader` and `wajah_astro.gdshader`.
 * Preserves curved LED screen gradient, glowing cyan eyes, blinking, rosy cheeks,
 * animated tears, and interpolated LED mouth/teeth with subtle HDR boost for selective bloom.
 */
function createVisorMaterial(
  variant: 'classic' | 'puppy' | 'astro',
  centerY: number,
): { material: THREE.ShaderMaterial; uniforms: VisorUniforms } {
  const isAstro = variant === 'astro';
  const isPuppy = variant === 'puppy';
  const fit = isPuppy ? new THREE.Vector2(1.04, 1.09) : new THREE.Vector2(1.02, 1.04);

  const uniforms: VisorUniforms = {
    uCenter: { value: centerY },
    uFit: { value: fit },
    uPuppy: { value: isPuppy ? 1.0 : 0.0 },
    uMouth: { value: new THREE.Vector4(0.068, 0.026, 0.021, 0.0) },
    uMood: { value: new THREE.Vector4(0.0, 0.0, 0.0, 0.0) },
    uGaze: { value: new THREE.Vector4(1.0, 1.0, 0.0, 0.0) },
    uBoost: { value: 1.05 },
  };

  const vertexShader = /* glsl */ `
    #include <common>
    #include <skinning_pars_vertex>
    uniform float uCenter;
    uniform vec2 uFit;
    varying vec2 vPos;
    varying vec3 vNormalView;
    varying vec3 vViewDir;

    void main() {
      ${
        isAstro
          ? 'vPos = vec2(position.x, position.y - uCenter);'
          : 'vPos = vec2(uv.x - 0.5, 0.5 - uv.y) * uFit;'
      }
      vec3 objectNormal = vec3(normal);
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      vec3 transformed = vec3(position);
      #include <skinning_vertex>
      vec4 mvPos = modelViewMatrix * vec4(transformed, 1.0);
      vNormalView = normalize(normalMatrix * objectNormal);
      vViewDir = normalize(-mvPos.xyz);
      gl_Position = projectionMatrix * mvPos;
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform float uPuppy;
    uniform vec4 uMouth;
    uniform vec4 uMood;
    uniform vec4 uGaze;
    uniform float uBoost;
    varying vec2 vPos;
    varying vec3 vNormalView;
    varying vec3 vViewDir;

    float paint(float d) {
      float w = max(0.0014, fwidth(d) * 0.65);
      return 1.0 - smoothstep(-w, w, d);
    }

    float oval(vec2 p, vec2 r) {
      return (length(p / r) - 1.0) * min(r.x, r.y);
    }

    void main() {
      vec2 p = vPos;
      float ang = uMood.x;
      float sad = uMood.y;
      float grin = uMood.z;
      float isAstro = ${isAstro ? '1.0' : '0.0'};

      float edge = 1.0 - max(0.0, dot(normalize(vNormalView), normalize(vViewDir)));
      vec3 c = mix(vec3(0.025, 0.055, 0.16), vec3(0.035, 0.21, 0.36), 1.0 - smoothstep(-0.23, 0.14, p.y));
      c += vec3(0.06, 0.26, 0.36) * edge * edge + vec3(0.13, 0.20, 0.28) * smoothstep(0.115, 0.25, p.y);
      c += 0.065 * smoothstep(0.127, 0.13, p.y - 0.58 * p.x * p.x) * (1.0 - smoothstep(0.132, 0.22, p.y - 0.58 * p.x * p.x));

      vec2 eyes = p - vec2(uGaze.z, uGaze.w);
      float s = eyes.x >= 0.0 ? 1.0 : -1.0;
      float eyeSepX = isAstro > 0.5 ? 0.124 : mix(0.13, 0.14, uPuppy);
      float eyeSepY = isAstro > 0.5 ? 0.036 : mix(0.045, 0.047, uPuppy);
      vec2 q = vec2(abs(eyes.x) - eyeSepX, eyes.y - eyeSepY);

      vec3 led = mix(vec3(0.20, 1.0, 1.0), vec3(1.0, 0.72, 0.36), smoothstep(0.36, 0.74, ang));
      float open = mix(uGaze.x, uGaze.y, step(0.0, s));
      float lidBase = isAstro > 0.5 ? 0.076 : 0.069;
      float lid = lidBase * open * (1.0 - 0.29 * ang - 0.13 * sad) + 0.002;
      float dist = oval(q, vec2(0.052, lid));
      dist = max(dist, (q.y - 0.077 + ang * (0.050 - 0.60 * q.x) + sad * (0.041 + 0.65 * q.x)));
      float smile = length(vec2(max(abs(q.x) - 0.051, 0.0), q.y - 0.016 + min(q.x * q.x, 0.0026) * 10.5)) - 0.013;
      dist = mix(dist, smile, max(grin, 1.0 - smoothstep(0.03, 0.34, open)));

      c += 0.38 * led * exp(-max(dist, 0.0) * 54.0);
      vec3 ir = mix(led * 0.85, led * uBoost, 1.0 - smoothstep(-0.07, 0.035, q.y));
      ir += 0.09 * smoothstep(0.02, 0.065, q.y);
      float spec = paint(length(q - vec2(-s * 0.015, 0.029)) - 0.016) + paint(length(q - vec2(0.013 * s, -0.013)) - 0.006);
      ir = mix(ir, vec3(1.25), min(1.0, spec) * (1.0 - grin) * open);
      c = mix(c, ir, paint(dist));

      float cheekX = isAstro > 0.5 ? 0.186 : mix(0.186, 0.203, uPuppy);
      float cheekY = isAstro > 0.5 ? 0.052 : 0.062;
      float cheek = oval(vec2(abs(p.x) - cheekX, p.y + cheekY), vec2(0.038, 0.018));
      c = mix(c, vec3(1.0, 0.40, 0.60), 0.95 * paint(cheek) + 0.14 * exp(-max(cheek, 0.0) * 80.0));

      vec2 tear = vec2(q.x - 0.019, p.y + 0.045 + 0.056 * fract(uMood.w));
      float drop = oval(tear, vec2(0.014, 0.022));
      float water = paint(drop) * smoothstep(0.0, 0.15, fract(uMood.w)) * (1.0 - smoothstep(0.71, 1.0, fract(uMood.w))) * sad * step(0.001, uMood.w);
      c = mix(c, vec3(0.38, 0.76, 1.0) + 0.28 * paint(length(tear - vec2(-0.003, 0.008)) - 0.005), water);

      if (uPuppy < 0.5 || isAstro > 0.5) {
        vec2 m = p + vec2(0.0, isAstro > 0.5 ? 0.064 : 0.076);
        float x = clamp(m.x / max(uMouth.x, 0.001), -1.0, 1.0);
        float h = uMouth.y;
        float y = m.y - uMouth.z * (x * x - 0.42) + h * 0.13;
        float lip = oval(vec2(m.x, y), vec2(uMouth.x, max(0.002, h)));
        float line = length(vec2(max(abs(m.x) - uMouth.x, 0.0), y)) - 0.008;
        float border = mix(line, lip - 0.007, smoothstep(0.002, 0.014, h));
        vec3 light = vec3(0.58, 1.0, 1.0) * (uBoost * 0.92);
        c += 0.22 * vec3(0.15, 0.94, 1.0) * exp(-max(0.0, border) * 77.0);
        c = mix(c, light, paint(border));
        vec3 inside = mix(vec3(0.35, 0.084, 0.25), vec3(0.09, 0.03, 0.16), smoothstep(-h, h, y));
        inside = mix(inside, vec3(1.0, 0.4, 0.52), paint(y + h * (0.22 + 0.60 * x * x)));
        inside = mix(inside, vec3(0.98, 1.0, 1.0), paint(h * (1.0 - uMouth.w) - y) * smoothstep(0.01, 0.12, uMouth.w));
        c = mix(c, inside, paint(lip + 0.004) * smoothstep(0.006, 0.018, h));
      }

      // Convert sRGB-authored Master V4.5 visor colors to linear space so EffectComposer OutputPass
      // and direct renderer output match identically with deep navy screen & glowing cyan LEDs!
      vec3 linearCol = pow(max(c, vec3(0.0)), vec3(2.2));
      gl_FragColor = vec4(linearCol, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide,
    toneMapped: true,
  });
  return { material, uniforms };
}

/**
 * Exact Three.js GLSL port of Master V4.5 `air.gdshader` for Billy's living aquarium goggles.
 */
function createAquariumMaterial(layer: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uLayer: { value: layer },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec3 objectNormal = vec3(normal);
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        vec3 transformed = vec3(position);
        #include <skinning_vertex>
        vec4 mvPos = modelViewMatrix * vec4(transformed, 1.0);
        vNormalView = normalize(normalMatrix * objectNormal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform int uLayer;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 e = normalize(vViewDir);
        float fresnel = pow(1.0 - clamp(abs(dot(n, e)), 0.0, 1.0), 3.0);
        float x = vUv.x;
        float y = 1.0 - vUv.y;
        float t = uTime;
        float sheen = pow(max(0.0, dot(reflect(-e, n), normalize(vec3(-0.47, 0.76, 0.38)))), 11.0);
        vec3 c = vec3(0.88, 1.0, 1.0);

        if (uLayer == 0) {
          c = mix(vec3(0.094, 0.688, 0.968), vec3(0.69, 0.977, 1.0), smoothstep(0.38, 1.0, y));
          c += 0.075 * cos(x * 5.4 + 0.25 * sin(0.9 * t)) + 0.15 * sheen;
          c += 0.087 * smoothstep(0.28, 0.93, y);
        } else if (uLayer == 1) {
          c = mix(vec3(0.02, 0.57, 0.88), vec3(0.045, 0.91, 0.966), smoothstep(0.35, 1.0, y));
        } else if (uLayer == 2) {
          c = mix(vec3(0.009, 0.245, 0.881), vec3(0.018, 0.748, 0.956), smoothstep(0.11, 1.02, y));
          float p = 6.2831853 * x;
          float l1 = sin(p * 3.7 + 1.62 * t + y * 3.8);
          float l2 = sin(p * 4.3 - 2.1 * t - y * 4.74);
          float l3 = sin(p * 5.2 + 0.9 * t + y * 4.1);
          float caustic = pow(1.0 - abs(0.41 * l1 + 0.33 * l2 + 0.26 * l3), 9.0);
          c += vec3(0.04, 0.24, 0.15) * caustic * (1.0 - smoothstep(0.24, 1.0, y));
          c += vec3(0.06, 0.20, 0.13) * pow(1.0 - y, 3.0);
          c += 0.16 * pow(max(0.0, y), 9.0) + 0.12 * sheen;
        } else if (uLayer == 3) {
          c = vec3(0.28, 0.94, 1.0);
        } else if (uLayer == 4) {
          c = vec3(0.873, 1.0, 1.0);
        } else if (uLayer == 5) {
          c = vec3(0.996, 1.0, 1.0);
        } else if (uLayer == 6) {
          c = vec3(0.575, 0.995, 1.0);
        } else {
          c = vec3(0.074, 0.61, 0.989) + 0.185 * max(n.y, 0.0) + vec3(0.34, 0.36, 0.12) * fresnel;
        }
        vec3 finalSrgb = c + fresnel * vec3(0.16, 0.18, 0.05);
        gl_FragColor = vec4(pow(max(finalSrgb, vec3(0.0)), vec3(2.2)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    side: THREE.DoubleSide,
    toneMapped: true,
  });
}

function createAuroraCandyMaterial(
  lowHex: string,
  midHex: string,
  highHex: string,
  gloss: number,
  hasStripe: boolean,
  stripeHex: string,
  hasUv1: boolean,
  offsetYUniform: { value: number },
): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(`#${midHex}`),
    metalness: 0.05,
    roughness: Math.max(0.12, 0.38 - gloss * 0.24),
    // Balanced glossy vinyl clearcoat (keeps authentic Master V4.5 Aurora color richness)
    clearcoat: Math.min(0.95, gloss * 0.98),
    clearcoatRoughness: Math.max(0.08, 0.18 - gloss * 0.09),
    envMapIntensity: 0.78,
  });

  const lowColor = new THREE.Color(`#${lowHex}`);
  const midColor = new THREE.Color(`#${midHex}`);
  const highColor = new THREE.Color(`#${highHex}`);
  const stripeColor = new THREE.Color(`#${stripeHex}`);
  const useStripe = hasStripe && hasUv1;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uAuroraLow = { value: lowColor };
    shader.uniforms.uAuroraMid = { value: midColor };
    shader.uniforms.uAuroraHigh = { value: highColor };
    shader.uniforms.uOffsetY = offsetYUniform;
    shader.uniforms.uStripeColor = { value: stripeColor };
    shader.uniforms.uHasStripe = { value: useStripe ? 1.0 : 0.0 };

    shader.vertexShader =
      `varying vec3 vBillBotWorldPos;\nvarying vec3 vBillBotWorldNormal;\n${
        useStripe ? 'varying vec2 vBillBotUv2;\n' : ''
      }` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vec4 bbWp = vec4( transformed, 1.0 );
         #ifdef USE_INSTANCING
           bbWp = instanceMatrix * bbWp;
         #endif
         bbWp = modelMatrix * bbWp;
         vBillBotWorldPos = bbWp.xyz;
         vec3 bbWn = objectNormal;
         #ifdef USE_INSTANCING
           bbWn = mat3( instanceMatrix ) * bbWn;
         #endif
         vBillBotWorldNormal = normalize( mat3( modelMatrix ) * bbWn );
         ${useStripe ? 'vBillBotUv2 = uv1;' : ''}`,
      );

    shader.fragmentShader =
      `uniform vec3 uAuroraLow;\nuniform vec3 uAuroraMid;\nuniform vec3 uAuroraHigh;\nuniform float uOffsetY;\nuniform vec3 uStripeColor;\nuniform float uHasStripe;\nvarying vec3 vBillBotWorldPos;\nvarying vec3 vBillBotWorldNormal;\n${
        useStripe ? 'varying vec2 vBillBotUv2;\n' : ''
      }` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float bbAbove = smoothstep(0.55, 1.48, vBillBotWorldPos.y - uOffsetY);
         float bbLift = smoothstep(-0.78, 0.90, vBillBotWorldNormal.y - 0.26 * vBillBotWorldNormal.x);
         float bbRibbon = clamp(0.58 * bbAbove + 0.42 * bbLift, 0.0, 1.0);
         vec3 bbBase = mix(uAuroraLow, uAuroraMid, smoothstep(0.02, 0.48, bbRibbon));
         vec3 bbCol = mix(bbBase, uAuroraHigh, smoothstep(0.54, 1.0, bbRibbon));
         ${
           useStripe
             ? `if (uHasStripe > 0.5) {
                  float dline = abs(vBillBotUv2.x - 0.5);
                  float aa = clamp(0.64 * fwidth(vBillBotUv2.x), 0.001, 0.025);
                  float band = (1.0 - smoothstep(0.154 - aa, 0.154 + aa, dline)) * smoothstep(0.533, 0.612, vBillBotUv2.y);
                  bbCol = mix(bbCol, uStripeColor, band);
                }`
             : ''
         }
         diffuseColor.rgb = bbCol;`,
      );
  };
  mat.customProgramCacheKey = () => `billbot-aurora-v45-${useStripe ? 'stripe' : 'solid'}`;
  return mat;
}

function createCandyMaterial(
  hex: string,
  gloss: number,
  lightness: number,
  hasStripe: boolean,
  stripeHex: string,
  hasUv1: boolean,
): THREE.Material {
  const color = new THREE.Color(`#${hex}`);
  if (lightness > 0.35) {
    return new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.55,
      roughness: 0.25,
      metalness: 0.0,
      toneMapped: false,
    });
  }
  if (gloss < 0.48) {
    return new THREE.MeshStandardMaterial({
      color,
      roughness: 0.78,
      metalness: 0.06,
      envMapIntensity: 0.6,
    });
  }

  const mat = new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.04,
    roughness: Math.max(0.14, 0.36 - gloss * 0.2),
    clearcoat: Math.min(0.92, gloss * 0.95),
    clearcoatRoughness: Math.max(0.08, 0.17 - gloss * 0.08),
    envMapIntensity: 0.78,
  });

  if (hasStripe && hasUv1) {
    const stripeColor = new THREE.Color(`#${stripeHex}`);
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uStripeColor = { value: stripeColor };
      shader.vertexShader =
        'varying vec2 vBillBotUv2;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBillBotUv2 = uv1;');
      shader.fragmentShader =
        'uniform vec3 uStripeColor;\nvarying vec2 vBillBotUv2;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float dline = abs(vBillBotUv2.x - 0.5);
           float aa = clamp(0.64 * fwidth(vBillBotUv2.x), 0.001, 0.025);
           float band = (1.0 - smoothstep(0.154 - aa, 0.154 + aa, dline)) * smoothstep(0.533, 0.612, vBillBotUv2.y);
           diffuseColor.rgb = mix(diffuseColor.rgb, uStripeColor, band);`,
        );
    };
    mat.customProgramCacheKey = () => 'billbot-candy-stripe-v45';
  }
  return mat;
}

/**
 * Traverses an exported `Base.scn` Master V4.5 robot GLB and upgrades every material
 * to its Astro Bot-grade PBR clearcoat / Aurora / Aquarium / animated LED Visor finish.
 */
export function applyBillBotV45Materials(root: THREE.Object3D): BillBotShaderController {
  const offsetYUniform = { value: 0 };
  const airMats: THREE.ShaderMaterial[] = [];
  const visorEntries: VisorUniforms[] = [];
  const createdMats: THREE.Material[] = [];
  const matCache = new Map<string, THREE.Material>();

  let expression: VisorExpression = 'normal';

  const getOrCreate = (key: string, factory: () => THREE.Material): THREE.Material => {
    const hit = matCache.get(key);
    if (hit) return hit;
    const mat = factory();
    matCache.set(key, mat);
    createdMats.push(mat);
    return mat;
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const meshName = obj.name || '';
    if (meshName.includes('_Eye_') || meshName.endsWith('_Blush') || meshName.includes('Visor_Glass')) {
      obj.visible = false;
      return;
    }

    const geom = obj.geometry;
    const hasUv1 = Boolean(geom?.getAttribute('uv1'));
    const origMats = Array.isArray(obj.material) ? obj.material : [obj.material];

    const newMats = origMats.map((orig) => {
      const mname = (orig?.name || '').trim();

      if (
        mname.startsWith('v45_visor_') ||
        mname === 'Mat_Visor_Dark' ||
        mname === 'Mat_Visor_Screen' ||
        meshName.includes('Face_Display')
      ) {
        const variant: 'classic' | 'puppy' | 'astro' = mname.includes('astro')
          ? 'astro'
          : mname.includes('puppy')
            ? 'puppy'
            : 'classic';
        if (!geom.boundingBox) geom.computeBoundingBox();
        const centerY = geom.boundingBox ? (geom.boundingBox.min.y + geom.boundingBox.max.y) * 0.5 : 0.95;
        const { material, uniforms } = createVisorMaterial(variant, centerY);
        visorEntries.push(uniforms);
        createdMats.push(material);
        return material;
      }

      if (mname.startsWith('v45_air_')) {
        const layer = Number.parseInt(mname.replace('v45_air_', ''), 10) || 0;
        const key = `air_${layer}`;
        return getOrCreate(key, () => {
          const mat = createAquariumMaterial(layer);
          airMats.push(mat);
          return mat;
        });
      }

      if (mname === 'v45_glove' || mname === 'Mat_Billy_Glove') {
        return getOrCreate('glove', () =>
          new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#fffaf2'),
            roughness: 0.28,
            metalness: 0.02,
            clearcoat: 0.55,
            clearcoatRoughness: 0.18,
            envMapIntensity: 1.0,
          }),
        );
      }

      if (mname.startsWith('v45_aurora_')) {
        const parts = mname.split('_');
        // v45_aurora_<low>_<mid>_<high>_g<gloss>_s<0|1>_<stripe>
        if (parts.length >= 8) {
          const lowHex = parts[2];
          const midHex = parts[3];
          const highHex = parts[4];
          const gloss = (Number.parseInt(parts[5].slice(1), 10) || 76) / 100;
          const hasStripe = parts[6] === 's1';
          const stripeHex = parts[7];
          const key = `aurora_${lowHex}_${midHex}_${highHex}_${gloss}_${hasStripe && hasUv1}_${stripeHex}`;
          return getOrCreate(key, () =>
            createAuroraCandyMaterial(lowHex, midHex, highHex, gloss, hasStripe, stripeHex, hasUv1, offsetYUniform),
          );
        }
      }

      if (mname.startsWith('v45_candy_')) {
        const parts = mname.split('_');
        // v45_candy_<hex>_g<gloss>_l<light>_s<0|1>_<stripe>
        if (parts.length >= 7) {
          const hex = parts[2];
          const gloss = (Number.parseInt(parts[3].slice(1), 10) || 85) / 100;
          const light = (Number.parseInt(parts[4].slice(1), 10) || 0) / 100;
          const hasStripe = parts[5] === 's1';
          const stripeHex = parts[6];
          const key = `candy_${hex}_${gloss}_${light}_${hasStripe && hasUv1}_${stripeHex}`;
          return getOrCreate(key, () => createCandyMaterial(hex, gloss, light, hasStripe, stripeHex, hasUv1));
        }
      }

      // Preserve fallback StandardMaterial upgraded with glossy clearcoat feel
      if (orig instanceof THREE.MeshStandardMaterial) {
        return getOrCreate(`fallback_${orig.uuid}`, () =>
          new THREE.MeshPhysicalMaterial({
            color: orig.color.clone(),
            map: orig.map,
            roughness: Math.max(0.18, orig.roughness * 0.72),
            metalness: orig.metalness,
            clearcoat: 0.75,
            clearcoatRoughness: 0.14,
            envMapIntensity: 1.1,
          }),
        );
      }
      return orig;
    });

    obj.material = Array.isArray(obj.material) ? newMats : newMats[0];
  });

  const smoothstep = (edge0: number, edge1: number, x: number): number => {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };

  return {
    setExpression: (expr: VisorExpression) => {
      expression = expr;
    },
    update: (time: number, originY: number, lookX = 0, lookY = 0) => {
      offsetYUniform.value = originY;
      for (const air of airMats) {
        air.uniforms.uTime.value = time;
      }

      const phase = ((time % 3.6) + 3.6) % 3.6;
      const blink = smoothstep(0.015, 0.095, Math.abs(phase - 1.55));
      const autoGrin = 1.0 - smoothstep(0.14, 0.34, Math.abs((((time % 4.5) + 4.5) % 4.5) - 2.1));

      for (const v of visorEntries) {
        if (expression === 'joy') {
          v.uMood.value.set(0, 0, 1, 0);
          v.uMouth.value.set(0.082, 0.048, 0.028, 0.18);
          v.uGaze.value.set(1, 1, lookX * 0.022, lookY * 0.012);
        } else if (expression === 'sad') {
          v.uMood.value.set(0, 1, 0, (time * 0.65) % 1 + 0.01);
          v.uMouth.value.set(0.052, 0.008, -0.022, 0);
          v.uGaze.value.set(blink, blink, lookX * 0.015, -0.008);
        } else if (expression === 'surprised') {
          v.uMood.value.set(0.25, 0, 0, 0);
          v.uMouth.value.set(0.046, 0.042, 0.005, 0);
          v.uGaze.value.set(1.12, 1.12, 0, 0.008);
        } else {
          v.uMood.value.set(0, 0, autoGrin * 0.55, 0);
          v.uMouth.value.set(0.070, 0.025 + autoGrin * 0.010, 0.023, 0.06 * autoGrin);
          v.uGaze.value.set(blink, blink, lookX * 0.022, lookY * 0.012);
        }
      }
    },
    dispose: () => {
      for (const m of createdMats) m.dispose();
    },
  };
}
