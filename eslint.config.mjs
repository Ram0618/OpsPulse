import js from '@eslint/js';
import globals from 'globals';
import hooks from 'eslint-plugin-react-hooks';
export default [
  { ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**', '.code0/**'] },
  { files: ['**/*.{js,mjs,jsx}'], rules: js.configs.recommended.rules },
  {
    files: ['server/**/*.js'],
    ignores: ['server/tests/fixtures/journey-driver.js'],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
  },
  {
    files: ['**/*.mjs', 'client/vite.config.js'],
    languageOptions: { globals: globals.nodeBuiltin },
  },
  {
    files: ['client/**/*.{jsx,js}', 'server/tests/fixtures/journey-driver.js'],
    ignores: ['client/vite.config.js'],
    languageOptions: { globals: globals.browser, parserOptions: { ecmaFeatures: { jsx: true } } },
  },
  {
    files: ['client/src/**/*.{jsx,js}'],
    plugins: { 'react-hooks': hooks },
    rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error' },
  },
];
