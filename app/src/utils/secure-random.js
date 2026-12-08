/**
 * Cryptographically secure random number in [0, 1)
 * Uses Web Crypto API for visual variant generation (not security-critical but avoids CodeQL warnings)
 */
export function secureRandom() {
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  return array[0] / 0x100000000;
}
