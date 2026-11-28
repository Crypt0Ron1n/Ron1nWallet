import { defineConfig } from 'vitest/config';

// New - this repo had no unit-test runner before native ETH swap support
// (docs/native-eth-swap-plan.md) needed one. Scoped to pure-logic files
// only (config validation, gas reserve math, idempotency keys) - nothing
// here imports react-native, so no RN-specific transform/mock setup is
// needed.
export default defineConfig({
  test: {
    exclude: ['node_modules/**'],
  },
});
