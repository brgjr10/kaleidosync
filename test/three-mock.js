/**
 * Three.js Mock for Node.js testing
 * Provides minimal Three.js API needed by Renderer tests
 */

export class Vector2 {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
    this.isVector2 = true;
  }
  set(x, y) {
    this.x = x;
    this.y = y;
    return this;
  }
}

export class Vector3 {
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.isVector3 = true;
  }
  set(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
}

export class BufferGeometry {
  constructor() {
    this.attributes = {};
    this.index = null;
  }
  setAttribute(name, attribute) {
    this.attributes[name] = attribute;
    return this;
  }
  setIndex(index) {
    this.index = index;
    return this;
  }
  dispose() {}
}

export class Float32BufferAttribute {
  constructor(array, itemSize) {
    this.array = array;
    this.itemSize = itemSize;
  }
  dispose() {}
}

export class ShaderMaterial {
  constructor(params = {}) {
    this.vertexShader = params.vertexShader || '';
    this.fragmentShader = params.fragmentShader || '';
    this.uniforms = params.uniforms || {};
    this.needsUpdate = false;
    this.glslVersion = params.glslVersion || 1;
  }
  dispose() {}
}

export class Mesh {
  constructor(geometry, material) {
    this.geometry = geometry;
    this.material = material;
  }
}

export class Scene {
  constructor() {
    this.children = [];
  }
  add(object) {
    this.children.push(object);
  }
}

export class OrthographicCamera {
  constructor(left, right, top, bottom, near, far) {
    this.left = left;
    this.right = right;
    this.top = top;
    this.bottom = bottom;
    this.near = near;
    this.far = far;
  }
}

export class WebGLRenderer {
  constructor(params = {}) {
    this.canvas = params.canvas;
    this.pixelRatio = 1;
    this.size = { width: 0, height: 0 };
    this.domElement = params.canvas;
  }
  setPixelRatio(ratio) {
    this.pixelRatio = ratio;
  }
  setSize(width, height, updateStyle = true) {
    this.size.width = width;
    this.size.height = height;
    if (this.canvas) {
      this.canvas.width = width * this.pixelRatio;
      this.canvas.height = height * this.pixelRatio;
      this.canvas.style.width = width + 'px';
      this.canvas.style.height = height + 'px';
    }
  }
  render(scene, camera) {
    // No-op for testing
  }
  dispose() {}
}

export const GLSL1 = 1;
export const GLSL3 = 2;

// Mock the entire three module
export default {
  Vector2,
  Vector3,
  BufferGeometry,
  Float32BufferAttribute,
  ShaderMaterial,
  Mesh,
  Scene,
  OrthographicCamera,
  WebGLRenderer,
  GLSL1,
  GLSL3
};
