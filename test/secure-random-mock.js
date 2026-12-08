/**
 * Secure Random Mock for Node.js testing
 * Provides deterministic random values for testing
 */

let mockValue = 0.5;
let callCount = 0;

export function secureRandom() {
  callCount++;
  return mockValue;
}

export function __setMockValue(value) {
  mockValue = value;
}

export function __resetCallCount() {
  callCount = 0;
}

export function __getCallCount() {
  return callCount;
}

export default { secureRandom };
