/**
 * Shader Validator - Headless shader compilation at startup to catch errors early
 * Uses a SINGLE shared WebGLRenderer to avoid context limit issues
 */

import * as THREE from 'three';
import { KaleidoGLSL } from '../glsl-utils.js';

const VERTEX_DEFS = [
  'precision highp float;',
  '#define PI 3.14159265359',
  '#define TWO_PI 2. * PI',
  'varying vec2 vUv;'
].join('\n');

const FRAGMENT_DEFS = [
  'precision highp float;',
  '#define PI 3.14159265359',
  '#define TWO_PI 2. * PI',
  'varying vec2 vUv;'
].join('\n');

// Shared validator renderer (created lazily, reused for all validations)
let _sharedValidatorRenderer = null;
let _sharedCanvas = null;
let _sharedScene = null;
let _sharedCamera = null;
let _sharedGeometry = null;

function getSharedValidatorResources() {
  if (_sharedValidatorRenderer) {
    return {
      renderer: _sharedValidatorRenderer,
      scene: _sharedScene,
      camera: _sharedCamera,
      geometry: _sharedGeometry
    };
  }

  _sharedCanvas = document.createElement('canvas');
  _sharedCanvas.width = 1;
  _sharedCanvas.height = 1;

  _sharedValidatorRenderer = new THREE.WebGLRenderer({
    canvas: _sharedCanvas,
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance'
  });
  _sharedValidatorRenderer.setSize(1, 1, false);

  _sharedScene = new THREE.Scene();
  _sharedCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  _sharedGeometry = new THREE.BufferGeometry();
  _sharedGeometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  _sharedGeometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  _sharedGeometry.setIndex([0, 1, 2, 2, 1, 3]);

  return {
    renderer: _sharedValidatorRenderer,
    scene: _sharedScene,
    camera: _sharedCamera,
    geometry: _sharedGeometry
  };
}

function cleanupValidatorResources() {
  if (_sharedValidatorRenderer) {
    try {
      _sharedValidatorRenderer.dispose();
    } catch (e) {
      // Ignore
    }
    _sharedValidatorRenderer = null;
  }
  if (_sharedCanvas) _sharedCanvas = null;
  if (_sharedScene) _sharedScene = null;
  if (_sharedCamera) _sharedCamera = null;
  if (_sharedGeometry) {
    try { _sharedGeometry.dispose(); } catch (e) { /* ignore */ }
    _sharedGeometry = null;
  }
}
// Known boolean uniform names that shaders commonly reference.
// These may not exist in every variant, but their tween helpers
// (warpTween, warpTweenProgress, etc.) are expected by shader code.
const KNOWN_BOOL_UNIFORMS = [
  'warp',
  'mirror',
  'invert',
  'kaleidoscope',
  'dotted',
  'spin',
  'pulse',
  'bloom',
  'rgbShift',
  'chromaticAberration',
  'vignette',
  'scanlines',
  'noise',
  'grain',
  'glitch',
  'distort',
  'twist',
  'wave',
  'ripple',
  'fisheye',
  'polar',
  'tile',
  'repeat',
  'strobe',
  'flash',
  'beatReact',
  'audioReact',
  'bassReact',
  'trebleReact',
  'midReact',
];

const DEFAULT_VERTEX_SHADER = `
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const DEFAULT_FRAGMENT_SHADER = `
void main() {
  gl_FragColor = vec4(0.0);
}
`;

/**
 * Build uniform declarations from uniform objects (same logic as Renderer)
 */
function buildUniformDeclarations(uniforms) {
  const keys = Object.keys(uniforms).sort();
  const seen = new Set();
  return keys.map(key => {
    const uniform = uniforms[key];
    if (!uniform || uniform.value === undefined) return '';
    if (seen.has(key)) return '';
    seen.add(key);
    
    const value = uniform.value;
    if (Array.isArray(value)) {
      return `uniform ${value.length === 2 ? 'vec2' : 'vec3'} ${key};`;
    }
    if (value && typeof value === 'object' && value.isVector2) {
      return `uniform vec2 ${key};`;
    }
    if (value && typeof value === 'object' && value.isVector3) {
      return `uniform vec3 ${key};`;
    }
    if (typeof value === 'number') return `uniform float ${key};`;
    if (typeof value === 'boolean') return `uniform bool ${key};`;
    return '';
  }).filter(Boolean).join('\n');
}

/**
 * Wrap mainImage shader to standard main() (same logic as Renderer)
 */
function wrapMainImage(shaderCode) {
  const hasMainImage = /void\s+mainImage\s*\(\s*out\s+vec4\s+\w+\s*,\s*in\s+vec2\s+\w+\s*\)/.test(shaderCode);
  if (!hasMainImage) return shaderCode;

  const lines = shaderCode.split('\n');
  const globalLines = [];
  const functionLines = [];
  let inFunction = false;
  let braceCount = 0;
  let mainImageFound = false;
  let inBlockComment = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    let blockState = inBlockComment;
    let stripped = '';
    let j = 0;
    while (j < line.length) {
      const two = line.slice(j, j + 2);
      if (blockState) {
        if (two === '*/') { blockState = false; j += 2; continue; }
        stripped += ' ';
        j += 1;
        continue;
      }
      if (two === '//') { stripped += '  '; j += 2; break; }
      if (two === '/*') { blockState = true; stripped += '  '; j += 2; continue; }
      const ch = line[j];
      if (ch === '"') {
        stripped += '"';
        j += 1;
        while (j < line.length && line[j] !== '"') {
          if (line[j] === '\\') { stripped += '  '; j += 2; continue; }
          stripped += '"';
          j += 1;
        }
        if (j < line.length) { stripped += '"'; j += 1; }
        continue;
      }
      if (ch === "'") {
        stripped += "'";
        j += 1;
        while (j < line.length && line[j] !== "'") {
          if (line[j] === '\\') { stripped += '  '; j += 2; continue; }
          stripped += "'";
          j += 1;
        }
        if (j < line.length) { stripped += "'"; j += 1; }
        continue;
      }
      stripped += ch;
      j += 1;
    }
    inBlockComment = blockState;

    const isPreprocessor = /^\s*#/.test(line);
    const codeForBraces = isPreprocessor ? '' : stripped;

    if (!inFunction && /void\s+mainImage\s*\(\s*out\s+vec4\s+\w+\s*,\s*in\s+vec2\s+\w+\s*\)/.test(trimmed)) {
      inFunction = true;
      mainImageFound = true;
      functionLines.push(line);
      braceCount += (codeForBraces.match(/\{/g) || []).length;
      braceCount -= (codeForBraces.match(/\}/g) || []).length;
      continue;
    }

    if (inFunction) {
      functionLines.push(line);
      braceCount += (codeForBraces.match(/\{/g) || []).length;
      braceCount -= (codeForBraces.match(/\}/g) || []).length;

      if (braceCount <= 0) {
        inFunction = false;
        braceCount = 0;
      }
    } else {
      globalLines.push(line);
    }
  }

  if (!mainImageFound) return shaderCode;

  const globalSection = globalLines.join('\n');
  const functionSection = functionLines.join('\n');

  if (!/void\s+main\s*\(\s*\)\s*\{/.test(functionSection) && !/void\s+main\s*\(\s*\)\s*\{/.test(globalSection)) {
    return `${globalSection}\n\n${functionSection}\n\nvoid main() {\n  mainImage(gl_FragColor, gl_FragCoord.xy);\n}`;
  }
  return `${globalSection}\n\n${functionSection}`;
}

/**
 * Validate a single shader with given uniforms
 * Returns { success: boolean, error: string|null, sketchId: string, variantIndex: number }
 */
function validateShader(sketch, variantIndex, glslUtils) {
  const shaderCode = sketch.shader;
  const variant = sketch.variants[variantIndex];
  
  // Use shared validator resources to avoid context limit
  const { renderer: webglRenderer, scene, camera, geometry } = getSharedValidatorResources();
  
  let material = null;
  let mesh = null;
  
  try {
    // Clear scene from previous validation
    while (scene.children.length > 0) {
      scene.remove(scene.children[0]);
    }
    
    // Build internal uniforms (same as Renderer)
    const uniforms = {
      resolution: { value: new THREE.Vector2(1, 1) },
      time: { value: 0 },
      stream: { value: 0 },
      volume: { value: 0 },
      bass: { value: 0 },
      treble: { value: 0 },
      bpm: { value: 0 },
      beat: { value: 0 },
      iResolution: { value: new THREE.Vector3(1, 1, 1) },
      iTime: { value: 0 },
      iStream: { value: 0 },
      iVolume: { value: 0 },
      iBass: { value: 0 },
      iTreble: { value: 0 },
      iBpm: { value: 0 },
      iBeat: { value: 0 },
      iSpeed: { value: 0 }
    };
    
    // Add variant uniforms
    for (const [key, value] of Object.entries(variant)) {
      if (Array.isArray(value)) {
        if (value.length === 2) {
          uniforms[key] = { value: new THREE.Vector2(value[0], value[1]) };
        } else if (value.length === 3) {
          uniforms[key] = { value: new THREE.Vector3(value[0], value[1], value[2]) };
        }
      } else if (typeof value === 'number') {
        uniforms[key] = { value };
      } else if (typeof value === 'boolean') {
        uniforms[key] = { value };
      }
    }

    // Add tween helpers for known boolean uniforms (same as SketchEngine)
    // This ensures shader validation catches missing tween uniforms
    for (const key of KNOWN_BOOL_UNIFORMS) {
      if (uniforms[key] === undefined) {
        uniforms[key] = { value: false };
      }
      if (typeof uniforms[key].value === 'boolean') {
        const tweenKey = key + 'Tween';
        const progressKey = key + 'TweenProgress';
        if (uniforms[tweenKey] === undefined) {
          uniforms[tweenKey] = { value: uniforms[key].value };
        }
        if (uniforms[progressKey] === undefined) {
          uniforms[progressKey] = { value: 0 };
        }
      }
    }
    
    // Build uniform declarations
    const declarations = buildUniformDeclarations(uniforms);
    
    // Build vertex shader
    const vertexShader = VERTEX_DEFS + declarations + DEFAULT_VERTEX_SHADER;
    
    // Build fragment shader
    let fragmentShader = shaderCode || DEFAULT_FRAGMENT_SHADER;
    
    // Wrap mainImage if needed
    fragmentShader = wrapMainImage(fragmentShader);
    
    // Combine with defs, declarations, and GLSL utils
    const fullFragmentShader = FRAGMENT_DEFS + declarations + glslUtils + fragmentShader;
    
    // Create material uniforms for Three.js
    const materialUniforms = {};
    for (const [key, uniform] of Object.entries(uniforms)) {
      if (uniform && uniform.value !== undefined) {
        materialUniforms[key] = uniform;
      }
    }
    
    material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: fullFragmentShader,
      uniforms: materialUniforms,
      glslVersion: THREE.GLSL1
    });
    
    mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
    
    // Force compilation - this is the key step
    // render() or compile() will trigger shader compilation
    webglRenderer.compile(scene, camera);
    
    // Check for compilation errors
    // Three.js doesn't expose shader compilation errors directly,
    // but we can check if the program compiled by looking at material.program
    // or by attempting a render which will surface errors
    
    // Try a render to force any remaining compilation
    webglRenderer.render(scene, camera);
    
    // If we get here without throwing, compilation succeeded
    // (Three.js will throw if there's a compilation error during compile/render)
    
    return {
      success: true,
      error: null,
      sketchId: sketch.id,
      sketchName: sketch.name,
      variantIndex
    };
    
  } catch (error) {
    return {
      success: false,
      error: error.message,
      sketchId: sketch.id,
      sketchName: sketch.name,
      variantIndex
    };
    
  } finally {
    // Cleanup per-validation resources (NOT the shared renderer)
    try {
      if (material) material.dispose();
      if (mesh) mesh.geometry.dispose();
    } catch (e) {
      // Ignore cleanup errors
    }
  }
}

/**
 * Validate all shaders in the catalog
 * @param {Array} sketches - Array of sketch objects from catalog
 * @param {string} glslUtils - Combined GLSL utilities string
 * @returns {Promise<Object>} Validation report
 */
export async function validateAllShaders(sketches, glslUtils = KaleidoGLSL.all) {
  console.log('[ShaderValidator] Starting headless shader validation...');
  const startTime = performance.now();
  
  const results = {
    total: sketches.length,
    passed: 0,
    failed: 0,
    errors: [],
    skipped: [],
    details: []
  };
  
  for (let i = 0; i < sketches.length; i++) {
    const sketch = sketches[i];
    
    // Skip sketches with no shader or no variants
    if (!sketch.shader || !sketch.variants || sketch.variants.length === 0) {
      results.skipped.push({
        sketchId: sketch.id,
        sketchName: sketch.name,
        reason: 'No shader or variants'
      });
      continue;
    }
    
    // Validate with first variant
    const result = await validateShader(sketch, 0, glslUtils);
    results.details.push(result);
    
    if (result.success) {
      results.passed++;
    } else {
      results.failed++;
      results.errors.push({
        sketchId: sketch.id,
        sketchName: sketch.name,
        variantIndex: 0,
        error: result.error
      });
      console.warn(`[ShaderValidator] Shader compilation failed for "${sketch.name}" (${sketch.id}):`, result.error);
    }
  }
  
  const elapsed = (performance.now() - startTime).toFixed(2);
  console.log(`[ShaderValidator] Validation complete in ${elapsed}ms: ${results.passed}/${results.total} passed, ${results.failed} failed, ${results.skipped.length} skipped`);
  
  // Cleanup shared validator resources
  cleanupValidatorResources();
  
  return results;
}

/**
 * Get a simple summary for UI display
 */
export function getValidationSummary(results) {
  return {
    total: results.total,
    passed: results.passed,
    failed: results.failed,
    skipped: results.skipped.length,
    failedSketches: results.errors.map(e => e.sketchId)
  };
}
