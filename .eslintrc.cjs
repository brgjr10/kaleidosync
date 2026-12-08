module.exports = {
  env: {
    browser: true,
    es2022: true,
    node: true
  },
  extends: [
    'eslint:recommended'
  ],
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module'
  },
  rules: {
    'no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    'no-console': 'off',
    'complexity': ['warn', 10],
    'max-lines': ['warn', 300],
    'max-lines-per-function': ['warn', 50],
    'prefer-const': 'error',
    'no-var': 'error',
    'require-await': 'warn',
    'no-constant-condition': 'warn',
    'no-duplicate-imports': 'error',
    'no-unreachable': 'error',
    'eqeqeq': ['error', 'smart']
  },
  ignorePatterns: ['dist/', 'node_modules/', '*.cjs', 'app/*.bundle.js', 'phase-1-js-testing/', '*.d.ts'],
};
