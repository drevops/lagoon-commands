const js = require('@eslint/js');
const html = require('eslint-plugin-html');

const browserGlobals = Object.fromEntries(['window', 'document', 'localStorage', 'navigator', 'location', 'URLSearchParams', 'URL', 'Event', 'alert', 'confirm', 'setTimeout', 'clearTimeout', 'console'].map((name) => [name, 'readonly']));
const nodeGlobals = Object.fromEntries(['require', 'module', '__dirname', 'process', 'console'].map((name) => [name, 'readonly']));

module.exports = [
  js.configs.recommended,
  {
    files: ['**/*.html'],
    plugins: { html },
    languageOptions: { sourceType: 'script', globals: browserGlobals },
  },
  {
    files: ['**/*.js'],
    languageOptions: { sourceType: 'commonjs', globals: nodeGlobals },
  },
  {
    // Playwright runs these callbacks in the page, where the app's functions
    // and 'state' are globals.
    files: ['tests/**/*.js'],
    languageOptions: { globals: { ...browserGlobals, state: 'readonly', safeEnvName: 'readonly', sshEnvName: 'readonly', isValidUrlParam: 'readonly', appendEnvLabel: 'readonly' } },
  },
  {
    files: ['**/*.js', '**/*.html'],
    rules: {
      'no-unused-vars': ['error', { 'varsIgnorePattern': '^_', 'argsIgnorePattern': '^_', 'caughtErrorsIgnorePattern': '^_' }],
      'eqeqeq': 'error',
      // localStorage writes fail when storage is full or disabled, and the
      // page keeps working without them.
      'no-empty': ['error', { 'allowEmptyCatch': true }],
    },
  },
];
