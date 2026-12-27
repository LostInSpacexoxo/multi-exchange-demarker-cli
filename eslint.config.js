import js from '@eslint/js';
import ts from 'typescript-eslint';

export default [
  { ignores: ["dist/**", ".scratch/**"] },
  js.configs.recommended,
  ...ts.configs.recommended,
  { files: ['scripts/*.mjs'], languageOptions: { globals: { console: 'readonly', process: 'readonly' } } },
];
