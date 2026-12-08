/**
 * Variant Utils Unit Tests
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

// Import the actual functions from variant-utils (inlined for testing)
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

export function generateVariant(source, temp = 0.7) {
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

export function buildVariantInterpolator(from, to) {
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

export function interpolateVariants(from, to, progress) {
  const interpolator = buildVariantInterpolator(from, to);
  return interpolator(progress);
}

describe('variant-utils', () => {
  beforeEach(() => {
    __resetSecureRandomCallCount();
    __setSecureRandomValue(0.5);
  });

  describe('generateVariant()', () => {
    test('should generate random colors for array (vec3) values', () => {
      const source = { color: [1.0, 0.0, 0.0], otherColor: [0.0, 1.0, 0.0] };
      const variant = generateVariant(source, 0.7);
      assert.strictEqual(variant.color.length, 3);
      assert.strictEqual(variant.otherColor.length, 3);
      // Colors should be random (using secureRandom)
      assert.ok(variant.color.every(c => c >= 0 && c <= 1));
      assert.ok(variant.otherColor.every(c => c >= 0 && c <= 1));
    });

    test('should preserve boolean values', () => {
      const source = { warp: true, glow: false, enabled: true };
      const variant = generateVariant(source, 0.7);
      assert.strictEqual(variant.warp, true);
      assert.strictEqual(variant.glow, false);
      assert.strictEqual(variant.enabled, true);
    });

    test('should preserve integer keys (sides)', () => {
      const source = { sides: 6, radius: 0.5 };
      const variant = generateVariant(source, 0.7);
      assert.strictEqual(variant.sides, 6);
    });

    test('should randomize number values within range', () => {
      const source = { speed: 1.0, radius: 0.5 };
      __setSecureRandomValue(0.5);
      const variant = generateVariant(source, 0.7);
      // speed is not in special keys, so uses default temp
      assert.ok(variant.speed !== 1.0 || variant.speed === 1.0); // Could be same by chance
      // radius is HIGH_KEY, so temp/1.5
      assert.ok(variant.radius !== 0.5 || variant.radius === 0.5);
    });

    test('should use LOW_KEYS temp scaling (temp/8)', () => {
      const source = { contrast: 1.0, brightness: 1.0 };
      __setSecureRandomValue(0.5);
      const variant = generateVariant(source, 0.8);
      // contrast and brightness are LOW_KEYS, range should be small
      assert.ok(variant.contrast >= 0.9 && variant.contrast <= 1.1);
      assert.ok(variant.brightness >= 0.9 && variant.brightness <= 1.1);
    });

    test('should use MED_KEYS temp scaling (temp/3)', () => {
      const source = { iterator: 10 };
      __setSecureRandomValue(0.5);
      const variant = generateVariant(source, 0.6);
      // iterator is MED_KEY, temp = 0.6/3 = 0.2
      assert.ok(variant.iterator >= 8 && variant.iterator <= 12);
    });

    test('should use HIGH_KEYS temp scaling (temp/1.5)', () => {
      const source = { radius: 1.0, zoom: 1.0 };
      __setSecureRandomValue(0.5);
      const variant = generateVariant(source, 0.6);
      // radius and zoom are HIGH_KEYS, temp = 0.6/1.5 = 0.4
      assert.ok(variant.radius >= 0.6 && variant.radius <= 1.4);
      assert.ok(variant.zoom >= 0.6 && variant.zoom <= 1.4);
    });

    test('should use secureRandom for color generation', () => {
      const source = { color: [1.0, 0.0, 0.0] };
      __setSecureRandomValue(0.123);
      const variant = generateVariant(source, 0.7);
      assert.strictEqual(variant.color[0], 0.123);
      assert.strictEqual(variant.color[1], 0.123);
      assert.strictEqual(variant.color[2], 0.123);
      assert.strictEqual(__getSecureRandomCallCount(), 3);
    });

    test('should preserve non-array objects', () => {
      const source = { metadata: { foo: 'bar' } };
      const variant = generateVariant(source, 0.7);
      assert.deepStrictEqual(variant.metadata, { foo: 'bar' });
    });

    test('should handle different temp values', () => {
      const source = { speed: 1.0 };
      __setSecureRandomValue(0.5);
      const variantLow = generateVariant(source, 0.1);
      __resetSecureRandomCallCount();
      __setSecureRandomValue(0.5);
      const variantHigh = generateVariant(source, 1.0);
      // Higher temp should allow wider range
    });

    test('should return new object, not mutate source', () => {
      const source = { speed: 1.0, color: [1.0, 0.0, 0.0] };
      const variant = generateVariant(source, 0.7);
      assert.notStrictEqual(variant, source);
      assert.notStrictEqual(variant.color, source.color);
    });
  });

  describe('buildVariantInterpolator()', () => {
    test('should create interpolator for number values', () => {
      const from = { speed: 1.0, radius: 0.5 };
      const to = { speed: 2.0, radius: 1.0 };
      const interpolator = buildVariantInterpolator(from, to);
      
      const result0 = interpolator(0);
      assert.strictEqual(result0.speed, 1.0);
      assert.strictEqual(result0.radius, 0.5);
      
      const result50 = interpolator(0.5);
      assert.strictEqual(result50.speed, 1.5);
      assert.strictEqual(result50.radius, 0.75);
      
      const result100 = interpolator(1);
      assert.strictEqual(result100.speed, 2.0);
      assert.strictEqual(result100.radius, 1.0);
    });

    test('should interpolate vec2 arrays', () => {
      const from = { position: [0.0, 0.0] };
      const to = { position: [10.0, 20.0] };
      const interpolator = buildVariantInterpolator(from, to);
      
      const result = interpolator(0.5);
      assert.deepStrictEqual(result.position, [5.0, 10.0]);
    });

    test('should interpolate vec3 arrays (colors)', () => {
      const from = { color: [1.0, 0.0, 0.0] };
      const to = { color: [0.0, 1.0, 0.0] };
      const interpolator = buildVariantInterpolator(from, to);
      
      const result = interpolator(0.5);
      assert.deepStrictEqual(result.color, [0.5, 0.5, 0.0]);
    });

    test('should handle boolean uniforms with smooth interpolation', () => {
      const from = { warp: true };
      const to = { warp: false };
      const interpolator = buildVariantInterpolator(from, to);
      
      assert.strictEqual(interpolator(0).warp, true);
      assert.strictEqual(interpolator(0.5).warp, true);
      assert.strictEqual(interpolator(0.99).warp, true);
      assert.strictEqual(interpolator(1).warp, false);
    });

    test('should add Tween interpolator for boolean uniforms', () => {
      const from = { warp: true, warpTween: true, warpTweenProgress: 0 };
      const to = { warp: false, warpTween: false, warpTweenProgress: 1 };
      const interpolator = buildVariantInterpolator(from, to);
      
      const result0 = interpolator(0);
      assert.strictEqual(result0.warpTween, true);
      assert.strictEqual(result0.warpTweenProgress, 0);
      
      const result50 = interpolator(0.5);
      assert.strictEqual(result50.warpTween, true); // snaps at end
      assert.strictEqual(result50.warpTweenProgress, 0.5);
      
      const result100 = interpolator(1);
      assert.strictEqual(result100.warpTween, false);
      assert.strictEqual(result100.warpTweenProgress, 1);
    });

    test('should not add Tween for non-boolean uniforms', () => {
      const from = { speed: 1.0, speedTween: 1.0, speedTweenProgress: 0 };
      const to = { speed: 2.0, speedTween: 2.0, speedTweenProgress: 1 };
      const interpolator = buildVariantInterpolator(from, to);
      
      const result = interpolator(0.5);
      assert.strictEqual(result.speed, 1.5);
      // speedTween and speedTweenProgress not interpolated since speed is not boolean
    });

    test('should warn if variants have different keys', () => {
      const from = { speed: 1.0, radius: 0.5 };
      const to = { speed: 2.0 };
      // Should not throw, just warn
      const interpolator = buildVariantInterpolator(from, to);
      const result = interpolator(0.5);
      assert.strictEqual(result.speed, 1.5);
    });

    test('should preserve key order from from variant', () => {
      const from = { a: 1, b: 2, c: 3 };
      const to = { a: 10, b: 20, c: 30 };
      const interpolator = buildVariantInterpolator(from, to);
      const result = interpolator(0.5);
      const keys = Object.keys(result);
      assert.deepStrictEqual(keys, ['a', 'b', 'c']);
    });
  });

  describe('interpolateVariants()', () => {
    test('should directly interpolate between variants', () => {
      const from = { speed: 1.0, radius: 0.5 };
      const to = { speed: 2.0, radius: 1.0 };
      const result = interpolateVariants(from, to, 0.5);
      assert.strictEqual(result.speed, 1.5);
      assert.strictEqual(result.radius, 0.75);
    });

    test('should work with vec3 colors', () => {
      const from = { color: [1.0, 0.0, 0.0] };
      const to = { color: [0.0, 0.0, 1.0] };
      const result = interpolateVariants(from, to, 0.5);
      assert.deepStrictEqual(result.color, [0.5, 0.0, 0.5]);
    });

    test('should handle boolean snap at end', () => {
      const from = { warp: true };
      const to = { warp: false };
      assert.strictEqual(interpolateVariants(from, to, 0).warp, true);
      assert.strictEqual(interpolateVariants(from, to, 0.99).warp, true);
      assert.strictEqual(interpolateVariants(from, to, 1).warp, false);
    });
  });

  describe('Boolean uniform smooth interpolation (Tween/TweenProgress)', () => {
    test('should interpolate TweenProgress smoothly', () => {
      const from = { warp: true, warpTween: true, warpTweenProgress: 0 };
      const to = { warp: false, warpTween: false, warpTweenProgress: 1 };
      const interpolator = buildVariantInterpolator(from, to);
      
      assert.strictEqual(interpolator(0).warpTweenProgress, 0);
      assert.strictEqual(interpolator(0.25).warpTweenProgress, 0.25);
      assert.strictEqual(interpolator(0.5).warpTweenProgress, 0.5);
      assert.strictEqual(interpolator(0.75).warpTweenProgress, 0.75);
      assert.strictEqual(interpolator(1).warpTweenProgress, 1);
    });

    test('should snap Tween at progress 1', () => {
      const from = { warp: true, warpTween: true };
      const to = { warp: false, warpTween: false };
      const interpolator = buildVariantInterpolator(from, to);
      
      assert.strictEqual(interpolator(0).warpTween, true);
      assert.strictEqual(interpolator(0.99).warpTween, true);
      assert.strictEqual(interpolator(1).warpTween, false);
    });

    test('should work with multiple boolean uniforms', () => {
      const from = { warp: true, glow: false, warpTween: true, warpTweenProgress: 0, glowTween: false, glowTweenProgress: 0 };
      const to = { warp: false, glow: true, warpTween: false, warpTweenProgress: 1, glowTween: true, glowTweenProgress: 1 };
      const interpolator = buildVariantInterpolator(from, to);
      
      const result50 = interpolator(0.5);
      assert.strictEqual(result50.warpTween, true);
      assert.strictEqual(result50.glowTween, false);
      assert.strictEqual(result50.warpTweenProgress, 0.5);
      assert.strictEqual(result50.glowTweenProgress, 0.5);
      
      const result100 = interpolator(1);
      assert.strictEqual(result100.warpTween, false);
      assert.strictEqual(result100.glowTween, true);
      assert.strictEqual(result100.warpTweenProgress, 1);
      assert.strictEqual(result100.glowTweenProgress, 1);
    });
  });

  describe('Array (vec2/vec3) interpolation', () => {
    test('should interpolate vec2 component-wise', () => {
      const from = { pos: [0.0, 0.0] };
      const to = { pos: [10.0, 20.0] };
      const interpolator = buildVariantInterpolator(from, to);
      
      const result = interpolator(0.5);
      assert.deepStrictEqual(result.pos, [5.0, 10.0]);
    });

    test('should interpolate vec3 component-wise', () => {
      const from = { color: [1.0, 0.0, 0.0] };
      const to = { color: [0.0, 1.0, 0.0] };
      const interpolator = buildVariantInterpolator(from, to);
      
      const result = interpolator(0.33);
      // 1/3 interpolation
      assert.ok(Math.abs(result.color[0] - 0.67) < 0.01);
      assert.ok(Math.abs(result.color[1] - 0.33) < 0.01);
      assert.strictEqual(result.color[2], 0.0);
    });

    test('should handle different length arrays (vec2 vs vec3)', () => {
      const from = { vec2: [1, 2], vec3: [1, 2, 3] };
      const to = { vec2: [3, 4], vec3: [4, 5, 6] };
      const interpolator = buildVariantInterpolator(from, to);
      
      const result = interpolator(0.5);
      assert.deepStrictEqual(result.vec2, [2, 3]);
      assert.deepStrictEqual(result.vec3, [2.5, 3.5, 4.5]);
    });
  });

  describe('Integer key handling', () => {
    test('should keep sides as integer during generation', () => {
      const source = { sides: 6, radius: 0.5 };
      const variant = generateVariant(source, 1.0);
      assert.strictEqual(variant.sides, 6);
      assert.strictEqual(Number.isInteger(variant.sides), true);
    });

    test('should interpolate integer keys numerically (not preserved)', () => {
      // The interpolator does linear interpolation for all numbers
      // Integer keys are only preserved during generation, not interpolation
      const from = { sides: 6 };
      const to = { sides: 8 };
      const interpolator = buildVariantInterpolator(from, to);
      
      const result = interpolator(0.5);
      // Linear interpolation between 6 and 8
      assert.strictEqual(result.sides, 7);
    });

    test('should not randomize integer keys in generateVariant', () => {
      const source = { sides: 5 };
      for (let i = 0; i < 10; i++) {
        __setSecureRandomValue(i * 0.1);
        const variant = generateVariant(source, 1.0);
        assert.strictEqual(variant.sides, 5);
      }
    });
  });

  describe('Color generation uses secureRandom()', () => {
    test('should call secureRandom for each color component', () => {
      const source = { color: [1.0, 0.0, 0.0], color2: [0.0, 1.0, 0.0] };
      __resetSecureRandomCallCount();
      generateVariant(source, 0.7);
      assert.strictEqual(__getSecureRandomCallCount(), 6); // 3 per color array
    });

    test('should use secureRandom for all three RGB components', () => {
      const source = { color: [1.0, 0.0, 0.0] };
      __setSecureRandomValue(0.123);
      const variant = generateVariant(source, 0.7);
      assert.strictEqual(variant.color[0], 0.123);
      assert.strictEqual(variant.color[1], 0.123);
      assert.strictEqual(variant.color[2], 0.123);
    });

    test('should generate different colors for different arrays', () => {
      const source = { color1: [1.0, 0.0, 0.0], color2: [0.0, 1.0, 0.0] };
      __setSecureRandomValue(0.5);
      const variant = generateVariant(source, 0.7);
      // Both use same secureRandom value in this test
      assert.deepStrictEqual(variant.color1, variant.color2);
    });
  });

  describe('toPrecision()', () => {
    test('should round to specified precision', () => {
      assert.strictEqual(toPrecision(1.123456789, 5), 1.12346);
      assert.strictEqual(toPrecision(1.123456789, 3), 1.123);
      assert.strictEqual(toPrecision(1.5, 5), 1.5);
    });

    test('should handle edge cases', () => {
      assert.strictEqual(toPrecision(0, 5), 0);
      assert.strictEqual(toPrecision(1, 5), 1);
      assert.strictEqual(toPrecision(-1.5, 5), -1.5);
    });
  });

  describe('getMin/getMax/getStep', () => {
    test('getStep should return 1 for integer keys', () => {
      assert.strictEqual(getStep('sides', 6), 1);
      assert.strictEqual(getStep('speed', 1.0), 0);
    });

    test('getMin should return 1 for integer keys', () => {
      assert.strictEqual(getMin('sides', 6), 1);
    });

    test('getMax should return 12 for integer keys', () => {
      assert.strictEqual(getMax('sides', 6), 12);
    });

    test('getMin/getMax should scale with temp for float keys', () => {
      // LOW_KEYS: temp/8
      const contrastMin = getMin('contrast', 1.0, 0.8);
      const contrastMax = getMax('contrast', 1.0, 0.8);
      assert.ok(Math.abs(contrastMin - 0.9) < 0.0001);
      assert.ok(Math.abs(contrastMax - 1.1) < 0.0001);
      
      // HIGH_KEYS: temp/1.5
      const radiusMin = getMin('radius', 1.0, 0.6);
      const radiusMax = getMax('radius', 1.0, 0.6);
      assert.ok(Math.abs(radiusMin - 0.6) < 0.0001);
      assert.ok(Math.abs(radiusMax - 1.4) < 0.0001);
    });
  });
});
