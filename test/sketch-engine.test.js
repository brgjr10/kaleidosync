/**
 * SketchEngine Unit Tests
 */

import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';

// Mock secureRandom
let mockSecureRandomValue = 0.5;
let secureRandomCallCount = 0;

function secureRandom() {
  secureRandomCallCount++;
  return mockSecureRandomValue;
}

function __setSecureRandomValue(value) {
  mockSecureRandomValue = value;
}

function __resetSecureRandomCallCount() {
  secureRandomCallCount = 0;
}

function __getSecureRandomCallCount() {
  return secureRandomCallCount;
}

// Mock performance.now
const originalPerformanceNow = performance.now;
let mockTime = 0;
performance.now = () => mockTime;

// Mock window.kaleidosync IPC
global.window = {
  kaleidosync: {
    sketches: {
      getCatalog: async () => ({
        count: 3,
        sketches: [
          {
            id: 'sketch1',
            shader: 'void main() { gl_FragColor = vec4(1.0); }',
            variants: [
              { color: [1.0, 0.0, 0.0], speed: 1.0, warp: true },
              { color: [0.0, 1.0, 0.0], speed: 2.0, warp: false },
              { color: [0.0, 0.0, 1.0], speed: 0.5, warp: true }
            ]
          },
          {
            id: 'sketch2',
            shader: 'void mainImage(out vec4 fragColor, in vec2 fragCoord) { fragColor = vec4(0.0, 1.0, 0.0, 1.0); }',
            variants: [
              { radius: 0.5, sides: 6, glow: true },
              { radius: 1.0, sides: 8, glow: false }
            ]
          },
          {
            id: 'sketch3',
            shader: 'void main() { gl_FragColor = vec4(0.0, 0.0, 1.0, 1.0); }',
            variants: [
              { contrast: 1.0, brightness: 1.0 },
              { contrast: 2.0, brightness: 0.5 }
            ]
          }
        ]
      })
    }
  }
};

// Import variant-utils functions (inline for testing)
const INTEGER_KEYS = ['sides'];
const LOW_KEYS = ['contrast', 'ballSize', 'orbSize', 'multiplier', 'brightness', 'colorSpread', 'glow'];
const MED_KEYS = ['iterator'];
const HIGH_KEYS = ['radius', 'zoom', 'colorMultiplier', 'colorSpread'];

function getTemp(key, temp = 0.7) {
  if (LOW_KEYS.includes(key)) return temp / 8;
  if (MED_KEYS.includes(key)) return temp / 3;
  if (HIGH_KEYS.includes(key)) return temp / 1.5;
  return temp;
}

function isIntegerKey(key) {
  return INTEGER_KEYS.includes(key);
}

function getMin(key, n, temp = 0.7) {
  if (isIntegerKey(key)) return 1;
  return n - getTemp(key, temp) * n;
}

function getMax(key, n, temp = 0.7) {
  if (isIntegerKey(key)) return 12;
  return n + getTemp(key, temp) * n;
}

function getStep(key, _n) {
  return isIntegerKey(key) ? 1 : 0;
}

function toPrecision(val, precision = 5) {
  return Number(val.toFixed(precision));
}

function randomNumber(min, max) {
  return min + secureRandom() * (max - min);
}

function generateVariant(source, temp = 0.7) {
  const result = {};
  for (const [key, value] of Object.entries(source)) {
    const val = value;
    switch (typeof val) {
      case 'object':
        if (Array.isArray(val)) {
          result[key] = [
            toPrecision(secureRandom(), 3),
            toPrecision(secureRandom(), 3),
            toPrecision(secureRandom(), 3)
          ];
        } else {
          result[key] = val;
        }
        break;
      case 'boolean':
        result[key] = val;
        break;
      case 'number':
        if (getStep(key, val) === 1) {
          result[key] = val;
        } else {
          const min = getMin(key, val, temp);
          const max = getMax(key, val, temp);
          const newVal = randomNumber(min, max);
          result[key] = toPrecision(newVal, 5);
        }
        break;
      default:
        result[key] = val;
    }
  }
  return result;
}

function interpolateNumber(a, b) {
  return (t) => a + (b - a) * t;
}

const TWEEN_KEY_PATTERN = /(Tween|TweenProgress)$/;

function buildVariantInterpolator(from, to) {
  const fromKeys = Object.keys(from);
  const toKeys = Object.keys(to);
  if (fromKeys.length !== toKeys.length || !fromKeys.every((key, i) => key === toKeys[i])) {
    console.warn('[VariantUtils] TWEEN ERROR - Both variants must have the same keys.');
  }
  const interpolators = {};
  for (const key of fromKeys) {
    const fromVal = from[key];
    const toVal = to[key];
    if (Array.isArray(fromVal) && Array.isArray(toVal)) {
      const interpolatorsArr = fromVal.map((v, i) => interpolateNumber(v, toVal[i]));
      interpolators[key] = (t) => interpolatorsArr.map(interp => toPrecision(interp(t)));
    } else if (typeof fromVal === 'number' && typeof toVal === 'number') {
      const interp = interpolateNumber(fromVal, toVal);
      interpolators[key] = (t) => toPrecision(interp(t));
    } else if (typeof fromVal === 'boolean') {
      interpolators[key] = (t) => t >= 1 ? toVal : fromVal;
    } else {
      interpolators[key] = (t) => t >= 1 ? toVal : fromVal;
    }
  }
  for (const key of fromKeys) {
    const fromVal = from[key];
    if (typeof fromVal === 'boolean') {
      const tweenKey = `${key}Tween`;
      const progressKey = `${key}TweenProgress`;
      if (tweenKey in from && tweenKey in to) {
        interpolators[tweenKey] = (t) => t >= 1 ? to[tweenKey] : from[tweenKey];
      }
      if (progressKey in from && progressKey in to) {
        const interp = interpolateNumber(from[progressKey], to[progressKey]);
        interpolators[progressKey] = (t) => toPrecision(interp(t));
      }
    }
  }
  return (progress) => {
    const result = {};
    for (const key of fromKeys) {
      if (interpolators[key]) {
        result[key] = interpolators[key](progress);
      }
    }
    return result;
  };
}

function interpolateVariants(from, to, progress) {
  const interpolator = buildVariantInterpolator(from, to);
  return interpolator(progress);
}

class TestSketchEngine {
  constructor() {
    this.catalog = null;
    this.currentSketch = null;
    this.currentVariantIndex = 0;
    this.currentUniforms = {};
    this.tweening = false;
    this.tweenInterpolator = null;
    this.tweenStartTime = 0;
    this.tweenDuration = 1000;
    this.shuffleVariants = false;
    this.shuffleInterval = null;
    this.magicInterval = null;
  }

  async loadCatalog() {
    this.catalog = await window.kaleidosync.sketches.getCatalog();
  }

  getCatalog() {
    return this.catalog;
  }

  getSketches() {
    return this.catalog?.sketches || [];
  }

  selectSketch(index) {
    const sketches = this.getSketches();
    if (index < 0 || index >= sketches.length) return false;
    const sketch = sketches[index];
    this.currentSketch = sketch;
    this.currentVariantIndex = 0;
    this.currentUniforms = this.cloneVariant(sketch.variants[0]);
    this.tweening = false;
    this.augmentUniformsWithTweens();
    return true;
  }

  selectSketchById(id) {
    const sketches = this.getSketches();
    const index = sketches.findIndex(s => s.id === id);
    if (index !== -1) {
      return this.selectSketch(index);
    }
    return false;
  }

  selectNextSketch() {
    if (!this.currentSketch) return false;
    const sketches = this.getSketches();
    const currentIndex = sketches.findIndex(s => s.id === this.currentSketch.id);
    const nextIndex = (currentIndex + 1) % sketches.length;
    return this.selectSketch(nextIndex);
  }

  selectPreviousSketch() {
    if (!this.currentSketch) return false;
    const sketches = this.getSketches();
    const currentIndex = sketches.findIndex(s => s.id === this.currentSketch.id);
    const prevIndex = (currentIndex - 1 + sketches.length) % sketches.length;
    return this.selectSketch(prevIndex);
  }

  selectRandomSketch() {
    const sketches = this.getSketches();
    const randomIndex = Math.floor(secureRandom() * sketches.length);
    return this.selectSketch(randomIndex);
  }

  selectVariant(variantIndex) {
    if (!this.currentSketch) return false;
    const variants = this.currentSketch.variants;
    if (variantIndex < 0 || variantIndex >= variants.length) return false;
    const targetVariant = this.cloneVariant(variants[variantIndex]);
    this.tweenTo(targetVariant);
    this.currentVariantIndex = variantIndex;
    return true;
  }

  selectNextVariant() {
    if (!this.currentSketch) return false;
    const variants = this.currentSketch.variants;
    const nextIndex = (this.currentVariantIndex + 1) % variants.length;
    return this.selectVariant(nextIndex);
  }

  selectPreviousVariant() {
    if (!this.currentSketch) return false;
    const variants = this.currentSketch.variants;
    const prevIndex = (this.currentVariantIndex - 1 + variants.length) % variants.length;
    return this.selectVariant(prevIndex);
  }

  tweenTo(targetVariant, duration = 1000) {
    for (const [key, value] of Object.entries(this.currentUniforms)) {
      if (typeof value !== 'boolean' || TWEEN_KEY_PATTERN.test(key)) continue;
      const tweenKey = `${key}Tween`;
      const progressKey = `${key}TweenProgress`;
      this.currentUniforms[tweenKey] = value;
      this.currentUniforms[progressKey] = 0;
      if (targetVariant[key] !== undefined) {
        targetVariant[tweenKey] = targetVariant[key];
        targetVariant[progressKey] = 1;
      }
    }
    this.tweenInterpolator = buildVariantInterpolator(this.currentUniforms, targetVariant);
    this.tweening = true;
    this.tweenStartTime = performance.now();
    this.tweenDuration = duration;
  }

  updateTween(now) {
    if (!this.tweening || !this.tweenInterpolator) return null;
    const elapsed = now - this.tweenStartTime;
    const progress = Math.min(1, elapsed / this.tweenDuration);
    const nextUniforms = this.tweenInterpolator(progress);
    this.currentUniforms = nextUniforms;
    for (const [key, value] of Object.entries(this.currentUniforms)) {
      if (typeof value === 'boolean' && !TWEEN_KEY_PATTERN.test(key)) {
        const progressKey = `${key}TweenProgress`;
        if (this.currentUniforms[progressKey] !== undefined) {
          this.currentUniforms[progressKey] = progress;
        }
      }
    }
    if (progress >= 1) {
      this.tweening = false;
      this.tweenInterpolator = null;
    }
    return this.getCurrentUniforms();
  }

  augmentUniformsWithTweens() {
    for (const [key, value] of Object.entries(this.currentUniforms)) {
      if (typeof value === 'boolean' && !TWEEN_KEY_PATTERN.test(key)) {
        if (this.currentUniforms[`${key}Tween`] === undefined) {
          this.currentUniforms[`${key}Tween`] = value;
        }
        if (this.currentUniforms[`${key}TweenProgress`] === undefined) {
          this.currentUniforms[`${key}TweenProgress`] = 0;
        }
      }
    }
  }

  magicTween(duration = 500, temp = 0.7) {
    if (!this.currentSketch) return;
    const source = this.currentSketch.variants[this.currentVariantIndex];
    const target = generateVariant(source, temp);
    this.tweenTo(target, duration);
  }

  startMagicInterval() {
    this.stopMagicInterval();
    this.magicInterval = setInterval(() => {
      this.magicTween(3000, 0.25);
    }, 3100);
  }

  stopMagicInterval() {
    if (this.magicInterval) {
      clearInterval(this.magicInterval);
      this.magicInterval = null;
    }
  }

  toggleShuffleVariants() {
    this.shuffleVariants = !this.shuffleVariants;
    if (this.shuffleVariants) {
      this.startShuffleInterval();
    } else {
      this.stopShuffleInterval();
    }
    return this.shuffleVariants;
  }

  startShuffleInterval() {
    this.stopShuffleInterval();
    this.shuffleInterval = setInterval(() => {
      this.selectNextVariant();
    }, 3050);
  }

  stopShuffleInterval() {
    if (this.shuffleInterval) {
      clearInterval(this.shuffleInterval);
      this.shuffleInterval = null;
    }
  }

  getCurrentShader() {
    return this.currentSketch ? this.currentSketch.shader : '';
  }

  getCurrentUniforms() {
    const result = {};
    for (const [key, value] of Object.entries(this.currentUniforms)) {
      result[key] = { value };
    }
    return result;
  }

  getCurrentVariantIndex() {
    return this.currentVariantIndex;
  }

  getCurrentSketch() {
    return this.currentSketch;
  }

  getVariantList() {
    return this.currentSketch ? this.currentSketch.variants : [];
  }

  isTweening() {
    return this.tweening;
  }

  cloneVariant(variant) {
    const result = {};
    for (const [key, value] of Object.entries(variant)) {
      if (Array.isArray(value)) {
        result[key] = [...value];
      } else {
        result[key] = value;
      }
    }
    return result;
  }

  getSketchList() {
    return this.getSketches().map((s, i) => ({
      index: i,
      id: s.id,
      variantCount: s.variants.length
    }));
  }
}

describe('SketchEngine', () => {
  let engine;

  beforeEach(async () => {
    engine = new TestSketchEngine();
    await engine.loadCatalog();
    mockTime = 0;
    __resetSecureRandomCallCount();
  });

  afterEach(() => {
    engine.stopMagicInterval();
    engine.stopShuffleInterval();
  });

  describe('selectSketch()', () => {
    test('should select sketch by index', () => {
      assert.strictEqual(engine.selectSketch(0), true);
      assert.strictEqual(engine.currentSketch.id, 'sketch1');
      assert.strictEqual(engine.currentVariantIndex, 0);
    });

    test('should return false for invalid index', () => {
      assert.strictEqual(engine.selectSketch(-1), false);
      assert.strictEqual(engine.selectSketch(999), false);
    });

    test('should reset variant index and tweening', () => {
      engine.selectSketch(0);
      engine.selectVariant(1);
      engine.tweenTo({ ...engine.currentUniforms, speed: 2.0 });
      assert.strictEqual(engine.isTweening(), true);
      engine.selectSketch(1);
      assert.strictEqual(engine.currentVariantIndex, 0);
      assert.strictEqual(engine.isTweening(), false);
    });

    test('should clone first variant uniforms', () => {
      engine.selectSketch(0);
      assert.deepStrictEqual(engine.currentUniforms.color, [1.0, 0.0, 0.0]);
      assert.strictEqual(engine.currentUniforms.speed, 1.0);
      assert.strictEqual(engine.currentUniforms.warp, true);
    });

    test('should augment uniforms with tween helpers for bools', () => {
      engine.selectSketch(0);
      assert.ok('warpTween' in engine.currentUniforms);
      assert.ok('warpTweenProgress' in engine.currentUniforms);
      assert.strictEqual(engine.currentUniforms.warpTween, true);
      assert.strictEqual(engine.currentUniforms.warpTweenProgress, 0);
    });
  });

  describe('selectSketchById()', () => {
    test('should select sketch by ID', () => {
      assert.strictEqual(engine.selectSketchById('sketch2'), true);
      assert.strictEqual(engine.currentSketch.id, 'sketch2');
    });

    test('should return false for unknown ID', () => {
      assert.strictEqual(engine.selectSketchById('nonexistent'), false);
    });
  });

  describe('selectNextSketch()', () => {
    test('should cycle to next sketch', () => {
      engine.selectSketch(0);
      assert.strictEqual(engine.selectNextSketch(), true);
      assert.strictEqual(engine.currentSketch.id, 'sketch2');
    });

    test('should wrap around to first sketch', () => {
      engine.selectSketch(2);
      assert.strictEqual(engine.selectNextSketch(), true);
      assert.strictEqual(engine.currentSketch.id, 'sketch1');
    });

    test('should return false if no current sketch', async () => {
      const newEngine = new TestSketchEngine();
      await newEngine.loadCatalog();
      assert.strictEqual(newEngine.selectNextSketch(), false);
    });
  });

  describe('selectPreviousSketch()', () => {
    test('should cycle to previous sketch', () => {
      engine.selectSketch(1);
      assert.strictEqual(engine.selectPreviousSketch(), true);
      assert.strictEqual(engine.currentSketch.id, 'sketch1');
    });

    test('should wrap around to last sketch', () => {
      engine.selectSketch(0);
      assert.strictEqual(engine.selectPreviousSketch(), true);
      assert.strictEqual(engine.currentSketch.id, 'sketch3');
    });
  });

  describe('selectRandomSketch()', () => {
    test('should select a random sketch', () => {
      __setSecureRandomValue(0.1); // Should pick index 0
      assert.strictEqual(engine.selectRandomSketch(), true);
      assert.strictEqual(engine.currentSketch.id, 'sketch1');
      
      __setSecureRandomValue(0.5); // Should pick index 1
      assert.strictEqual(engine.selectRandomSketch(), true);
      assert.strictEqual(engine.currentSketch.id, 'sketch2');
      
      __setSecureRandomValue(0.9); // Should pick index 2
      assert.strictEqual(engine.selectRandomSketch(), true);
      assert.strictEqual(engine.currentSketch.id, 'sketch3');
    });
  });

  describe('selectVariant()', () => {
    beforeEach(() => {
      engine.selectSketch(0);
    });

    test('should select variant by index and start tween', () => {
      assert.strictEqual(engine.selectVariant(1), true);
      assert.strictEqual(engine.currentVariantIndex, 1);
      assert.strictEqual(engine.isTweening(), true);
    });

    test('should return false for invalid variant index', () => {
      assert.strictEqual(engine.selectVariant(-1), false);
      assert.strictEqual(engine.selectVariant(999), false);
    });

    test('should return false if no current sketch', async () => {
      const newEngine = new TestSketchEngine();
      await newEngine.loadCatalog();
      assert.strictEqual(newEngine.selectVariant(0), false);
    });
  });

  describe('selectNextVariant()', () => {
    beforeEach(() => {
      engine.selectSketch(0);
    });

    test('should cycle to next variant', () => {
      assert.strictEqual(engine.selectNextVariant(), true);
      assert.strictEqual(engine.currentVariantIndex, 1);
      assert.strictEqual(engine.isTweening(), true);
    });

    test('should wrap around to first variant', () => {
      engine.currentVariantIndex = 2;
      assert.strictEqual(engine.selectNextVariant(), true);
      assert.strictEqual(engine.currentVariantIndex, 0);
    });
  });

  describe('selectPreviousVariant()', () => {
    beforeEach(() => {
      engine.selectSketch(0);
    });

    test('should cycle to previous variant', () => {
      engine.currentVariantIndex = 1;
      assert.strictEqual(engine.selectPreviousVariant(), true);
      assert.strictEqual(engine.currentVariantIndex, 0);
      assert.strictEqual(engine.isTweening(), true);
    });

    test('should wrap around to last variant', () => {
      assert.strictEqual(engine.selectPreviousVariant(), true);
      assert.strictEqual(engine.currentVariantIndex, 2);
    });
  });

  describe('tweenTo() and updateTween()', () => {
    beforeEach(() => {
      engine.selectSketch(0);
      mockTime = 1000;
    });

    test('should initialize tween for boolean uniforms', () => {
      engine.tweenTo({ ...engine.currentUniforms, warp: false });
      assert.strictEqual(engine.isTweening(), true);
      assert.ok('warpTween' in engine.currentUniforms);
      assert.ok('warpTweenProgress' in engine.currentUniforms);
      assert.strictEqual(engine.currentUniforms.warpTween, true);
      assert.strictEqual(engine.currentUniforms.warpTweenProgress, 0);
    });

    test('should interpolate number uniforms over time', () => {
      const initialSpeed = engine.currentUniforms.speed;
      engine.tweenTo({ ...engine.currentUniforms, speed: 2.0 }, 1000);
      
      // At 50% progress
      mockTime = 1500;
      engine.updateTween(1500);
      assert.ok(engine.currentUniforms.speed > initialSpeed && engine.currentUniforms.speed < 2.0);
      
      // At 100% progress
      mockTime = 2000;
      const result = engine.updateTween(2000);
      assert.strictEqual(engine.currentUniforms.speed, 2.0);
      assert.strictEqual(engine.isTweening(), false);
    });

    test('should interpolate vec3 (color) uniforms', () => {
      engine.tweenTo({ ...engine.currentUniforms, color: [0.0, 1.0, 0.0] }, 1000);
      
      mockTime = 1500;
      engine.updateTween(1500);
      assert.ok(engine.currentUniforms.color[0] > 0.0 && engine.currentUniforms.color[0] < 1.0);
      assert.ok(engine.currentUniforms.color[1] > 0.0 && engine.currentUniforms.color[1] < 1.0);
      assert.strictEqual(engine.currentUniforms.color[2], 0.0);
      
      mockTime = 2000;
      engine.updateTween(2000);
      assert.deepStrictEqual(engine.currentUniforms.color, [0.0, 1.0, 0.0]);
    });

    test('should update TweenProgress for bool uniforms during tween', () => {
      engine.tweenTo({ ...engine.currentUniforms, warp: false }, 1000);
      
      mockTime = 1500;
      engine.updateTween(1500);
      assert.strictEqual(engine.currentUniforms.warpTweenProgress, 0.5);
      
      mockTime = 2000;
      engine.updateTween(2000);
      assert.strictEqual(engine.currentUniforms.warpTweenProgress, 1);
    });

    test('should return interpolated uniforms from updateTween', () => {
      engine.tweenTo({ ...engine.currentUniforms, speed: 2.0 }, 1000);
      mockTime = 1500;
      const uniforms = engine.updateTween(1500);
      assert.ok('speed' in uniforms);
      assert.strictEqual(uniforms.speed.value, engine.currentUniforms.speed);
    });

    test('should return null when not tweening', () => {
      const result = engine.updateTween(1000);
      assert.strictEqual(result, null);
    });
  });

  describe('magicTween()', () => {
    beforeEach(() => {
      engine.selectSketch(0);
      mockTime = 1000;
    });

    test('should generate random variant and tween to it', () => {
      __setSecureRandomValue(0.3);
      engine.magicTween(500, 0.7);
      assert.strictEqual(engine.isTweening(), true);
      assert.ok(__getSecureRandomCallCount() > 0);
    });

    test('should use provided duration and temp', () => {
      __setSecureRandomValue(0.5);
      engine.magicTween(2000, 0.5);
      assert.strictEqual(engine.tweenDuration, 2000);
    });
  });

  describe('startMagicInterval() / stopMagicInterval()', () => {
    beforeEach(() => {
      engine.selectSketch(0);
    });

    test('should start interval that calls magicTween', () => {
      engine.startMagicInterval();
      assert.ok(engine.magicInterval !== null);
      engine.stopMagicInterval();
      assert.strictEqual(engine.magicInterval, null);
    });

    test('should clear existing interval on start', () => {
      engine.startMagicInterval();
      const firstInterval = engine.magicInterval;
      engine.startMagicInterval();
      assert.notStrictEqual(engine.magicInterval, firstInterval);
    });
  });

  describe('toggleShuffleVariants()', () => {
    beforeEach(() => {
      engine.selectSketch(0);
    });

    test('should toggle shuffle state', () => {
      assert.strictEqual(engine.shuffleVariants, false);
      assert.strictEqual(engine.toggleShuffleVariants(), true);
      assert.strictEqual(engine.shuffleVariants, true);
      assert.strictEqual(engine.toggleShuffleVariants(), false);
      assert.strictEqual(engine.shuffleVariants, false);
    });

    test('should start shuffle interval when enabled', () => {
      engine.toggleShuffleVariants();
      assert.ok(engine.shuffleInterval !== null);
    });

    test('should stop shuffle interval when disabled', () => {
      engine.toggleShuffleVariants();
      engine.toggleShuffleVariants();
      assert.strictEqual(engine.shuffleInterval, null);
    });
  });

  describe('startShuffleInterval() / stopShuffleInterval()', () => {
    beforeEach(() => {
      engine.selectSketch(0);
    });

    test('should start interval that calls selectNextVariant', () => {
      engine.startShuffleInterval();
      assert.ok(engine.shuffleInterval !== null);
      engine.stopShuffleInterval();
      assert.strictEqual(engine.shuffleInterval, null);
    });
  });

  describe('augmentUniformsWithTweens()', () => {
    test('should add Tween and TweenProgress for boolean uniforms', () => {
      engine.currentUniforms = { warp: true, glow: false, speed: 1.0 };
      engine.augmentUniformsWithTweens();
      assert.strictEqual(engine.currentUniforms.warpTween, true);
      assert.strictEqual(engine.currentUniforms.warpTweenProgress, 0);
      assert.strictEqual(engine.currentUniforms.glowTween, false);
      assert.strictEqual(engine.currentUniforms.glowTweenProgress, 0);
    });

    test('should not add tween helpers for non-boolean uniforms', () => {
      engine.currentUniforms = { speed: 1.0, color: [1,0,0] };
      engine.augmentUniformsWithTweens();
      assert.strictEqual(engine.currentUniforms.speedTween, undefined);
      assert.strictEqual(engine.currentUniforms.colorTween, undefined);
    });

    test('should not duplicate tween helpers if already present', () => {
      engine.currentUniforms = { warp: true, warpTween: false, warpTweenProgress: 0.5 };
      engine.augmentUniformsWithTweens();
      assert.strictEqual(engine.currentUniforms.warpTween, false);
      assert.strictEqual(engine.currentUniforms.warpTweenProgress, 0.5);
    });

    test('should skip generated tween helper keys', () => {
      engine.currentUniforms = { warp: true, warpTween: true, warpTweenProgress: 0 };
      engine.augmentUniformsWithTweens();
      // Should not add warpTweenTween or warpTweenProgressTween
      assert.strictEqual(engine.currentUniforms.warpTweenTween, undefined);
    });
  });

  describe('getCurrentUniforms()', () => {
    test('should convert uniforms to {value: ...} format', () => {
      engine.selectSketch(0);
      const uniforms = engine.getCurrentUniforms();
      assert.strictEqual(uniforms.color.value[0], 1.0);
      assert.strictEqual(uniforms.speed.value, 1.0);
      assert.strictEqual(uniforms.warp.value, true);
      assert.strictEqual(uniforms.warpTween.value, true);
      assert.strictEqual(uniforms.warpTweenProgress.value, 0);
    });

    test('should return empty object when no sketch selected', async () => {
      const newEngine = new TestSketchEngine();
      await newEngine.loadCatalog();
      const uniforms = newEngine.getCurrentUniforms();
      assert.deepStrictEqual(uniforms, {});
    });
  });

  describe('getVariantList()', () => {
    test('should return variants for current sketch', () => {
      engine.selectSketch(0);
      const variants = engine.getVariantList();
      assert.strictEqual(variants.length, 3);
    });

    test('should return empty array when no sketch selected', async () => {
      const newEngine = new TestSketchEngine();
      await newEngine.loadCatalog();
      const variants = newEngine.getVariantList();
      assert.deepStrictEqual(variants, []);
    });
  });

  describe('getSketchList()', () => {
    test('should return list of all sketches with metadata', () => {
      const list = engine.getSketchList();
      assert.strictEqual(list.length, 3);
      assert.strictEqual(list[0].id, 'sketch1');
      assert.strictEqual(list[0].variantCount, 3);
      assert.strictEqual(list[1].id, 'sketch2');
      assert.strictEqual(list[1].variantCount, 2);
    });
  });

  describe('cloneVariant()', () => {
    test('should deep clone arrays', () => {
      const variant = { color: [1, 2, 3], items: [4, 5] };
      const cloned = engine.cloneVariant(variant);
      assert.deepStrictEqual(cloned.color, [1, 2, 3]);
      assert.deepStrictEqual(cloned.items, [4, 5]);
      cloned.color[0] = 99;
      assert.strictEqual(variant.color[0], 1);
    });

    test('should copy primitive values', () => {
      const variant = { speed: 1.5, enabled: true, name: 'test' };
      const cloned = engine.cloneVariant(variant);
      assert.strictEqual(cloned.speed, 1.5);
      assert.strictEqual(cloned.enabled, true);
      assert.strictEqual(cloned.name, 'test');
    });
  });
});
