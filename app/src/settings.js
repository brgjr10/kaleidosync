import Store from 'electron-store';

const store = new Store({
  name: 'kaleidosync-settings',
  encryptionKey: 'kaleidosync-encryption-key',
  schema: {
    lastSketchIndex: {
      type: 'number',
      default: 0,
      minimum: 0
    },
    lastVariantIndex: {
      type: 'number',
      default: 0,
      minimum: 0
    },
    lastAudioDeviceId: {
      type: 'string',
      default: ''
    },
    windowBounds: {
      type: 'object',
      properties: {
        x: { type: 'number' },
        y: { type: 'number' },
        width: { type: 'number', minimum: 800 },
        height: { type: 'number', minimum: 600 }
      },
      default: {}
    }
  }
});

export function getLastSketchIndex() {
  return store.get('lastSketchIndex');
}

export function setLastSketchIndex(index) {
  store.set('lastSketchIndex', index);
}

export function getLastVariantIndex() {
  return store.get('lastVariantIndex');
}

export function setLastVariantIndex(index) {
  store.set('lastVariantIndex', index);
}

export function getLastAudioDeviceId() {
  return store.get('lastAudioDeviceId');
}

export function setLastAudioDeviceId(deviceId) {
  store.set('lastAudioDeviceId', deviceId);
}

export function getWindowBounds() {
  return store.get('windowBounds');
}

export function setWindowBounds(bounds) {
  store.set('windowBounds', bounds);
}

export function clearSettings() {
  store.clear();
}

export { store };
