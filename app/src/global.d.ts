// Type declarations for window.kaleidosync API exposed via preload script

interface AudioAnalytics {
  volume: number;
  stream: number;
  level: number;
  tapped: boolean;
  source: string;
  bass: number;
  treble: number;
  bpm: number;
  beat: number;
  beatProgress: number;
}

interface AudioSource {
  id: string;
  name: string;
  type: 'application' | 'monitor';
  isDefault?: boolean;
}

interface AudioBackendStatus {
  id: string;
  label: string;
  supportsMetadata: boolean;
  supportsProcessAudio: boolean;
  available: boolean;
  detail?: string;
  hint?: string;
}

interface MprisMetadata {
  'xesam:title': string;
  'xesam:artist': string[];
  'xesam:album': string;
  'xesam:albumArtist': string[];
  'mpris:trackid': string;
  status: string;
  pid: number;
  backend: string;
}

interface SketchCatalog {
  count: number;
  sketches: Sketch[];
}

interface Sketch {
  id: string;
  name: string;
  shader: string;
  variants: Variant[];
}

interface Variant {
  [key: string]: number | boolean | number[];
}

interface KaleidosyncAPI {
  audio: {
    enumerateDevices: () => Promise<AudioSource[]>;
    startCapture: (deviceId: string) => Promise<{ success: boolean; source: AudioSource }>;
    stopCapture: () => Promise<{ success: boolean }>;
    getAnalytics: () => Promise<AudioAnalytics>;
    getMprisMetadata: () => Promise<{ status: string; metadata: MprisMetadata | null; playing: boolean; mprisId: string | null; backend: string }>;
    refreshDevices: (retries: number, intervalMs: number) => Promise<AudioSource[]>;
    getBackend: () => Promise<AudioBackendStatus | null>;
    sendMprisCommand: (cmd: string) => Promise<boolean>;
    onAnalyticsUpdate: (callback: (data: AudioAnalytics) => void) => () => void;
    onError: (callback: (data: { message: string }) => void) => () => void;
  };
  sketches: {
    getCatalog: () => Promise<SketchCatalog>;
  };
  app: {
    getVersion: () => Promise<string>;
    quit: () => Promise<{ success: boolean }>;
  };
  settings: {
    get: (key: string) => Promise<any>;
    set: (key: string, value: any) => Promise<{ success: boolean }>;
  };
}

declare global {
  interface Window {
    kaleidosync: KaleidosyncAPI;
  }
}

export {};
