import { resolve } from 'node:path'

import eslint from '@eslint/js'
import markdown from '@eslint/markdown'
import vitest from '@vitest/eslint-plugin'
import { defineConfig, globalIgnores, includeIgnoreFile } from 'eslint/config'
import eslintConfigLove from 'eslint-config-love'
import importPlugin from 'eslint-plugin-import'
import { jsdoc } from 'eslint-plugin-jsdoc'
import globals from 'globals'
import * as tseslint from 'typescript-eslint'

const TS_JS_FILES = '**/*.{ts,tsx,js,jsx,cjs,mts,mjs}'
const LANG_OPTS_JS_GLOBALS = { globals: { ...globals.browser, ...globals.node } }

export default defineConfig(
  includeIgnoreFile(resolve('.gitignore')),
  globalIgnores(['**/auto-imports.d.ts', 'packages/nextgraph-video-editor/src/shapes/orm']),
  {
    files: [TS_JS_FILES],
    extends: [eslint.configs.recommended],
    languageOptions: {},
  },
  {
    files: [TS_JS_FILES],
    ignores: ['**/*.md/*'],
    extends: [
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      /** @type {any} */ (eslintConfigLove),
      jsdoc({
        config: 'flat/recommended-typescript',
        settings: {
          ignorePrivate: true,
          ignoreInternal: true,
          structuredTags: {
            see: {
              name: 'namepath-referencing',
              required: ['name'],
            },
          },
        },
      }),
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    settings: {
      'import/resolver': { typescript: { project: '.' } },
      'import/internal-regex':
        '^(webgl-media-editor|webgl-video-editor|reactive-effects|webgl-effects|shared)/',
      node: {
        typescriptExtensionMap: [
          ['.ts', '.ts'],
          ['.cts', '.cts'],
          ['.mts', '.mts'],
          ['.tsx', '.jsx'],
        ],
      },
    },
    rules: {
      ...importPlugin.flatConfigs.recommended.rules,
      ...importPlugin.flatConfigs.warnings.rules,
      ...importPlugin.flatConfigs.typescript.rules,
      '@typescript-eslint/class-methods-use-this': 'off',
      '@typescript-eslint/no-magic-numbers': [
        'error',
        { ignore: [-2, -1, 0, 1, 2, 3, 4, 5, 10, 16, 60, 90, 180, 270, 360, 1e3, 1e6, 1e9] },
      ],
      '@typescript-eslint/prefer-destructuring': [
        'error',
        { object: true, array: false },
        { enforceForRenamedProperties: false },
      ],

      '@typescript-eslint/promise-function-async': ['error', { checkArrowFunctions: false }],
      '@typescript-eslint/no-unused-vars': ['error', { args: 'all', argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-confusing-void-expression': [
        'error',
        { ignoreArrowShorthand: true, ignoreVoidOperator: true },
      ],
      '@typescript-eslint/strict-boolean-expressions': [
        'error',
        {
          allowNullableNumber: false,
          allowNullableBoolean: true,
          allowNullableObject: true,
          allowNullableString: true,
        },
      ],
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        { allowBoolean: true, allowNumber: true },
      ],
      'import/order': [
        'error',
        {
          alphabetize: { order: 'asc', caseInsensitive: true },
          'newlines-between': 'always',
          groups: ['builtin', 'external', 'internal', 'parent', 'index'],
        },
      ],
      'import/no-cycle': 'error',
      'import/no-unresolved': ['error', { ignore: ['^https:', '^virtual:.*css$'] }],
      'import/no-useless-path-segments': 'error',
      '@typescript-eslint/explicit-function-return-type': 'warn',
      '@typescript-eslint/naming-convention': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-non-null-assertion': 'warn',
      '@typescript-eslint/no-unnecessary-type-parameters': 'off',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      '@typescript-eslint/no-unsafe-assignment': 'warn',
      '@typescript-eslint/no-unsafe-class-instance-assignment': 'warn',
      '@typescript-eslint/no-unsafe-member-access': 'warn',
      '@typescript-eslint/no-unsafe-return': 'warn',
      '@typescript-eslint/no-unsafe-type-assertion': 'warn',
      '@typescript-eslint/only-throw-error': 'warn',
      '@typescript-eslint/array-type': 'off',
      '@typescript-eslint/no-namespace': 'off',
      '@typescript-eslint/init-declarations': 'off',
      'import/default': 'off',
      'n/file-extension-in-import': ['error', 'always'],
      'promise/avoid-new': 'off',
      'promise/param-names': 'off',
      'require-unicode-regexp': ['error', { requireFlag: 'u' }],
      'sort-imports': ['error', { ignoreCase: true, ignoreDeclarationSort: true }],
      'no-console': 'off',
      'no-multi-assign': 'off',
      'no-param-reassign': ['error', { props: false }],
      'no-plusplus': ['error', { allowForLoopAfterthoughts: true }],
      'no-void': 'off',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      complexity: 'off',
      curly: 'off',
    },
  },
  {
    files: [`packages/${TS_JS_FILES}`],
    ignores: ['**/*.md/*'],
    rules: {
      'import/no-extraneous-dependencies': 'error',
      'no-console': 'error',
      'import/no-relative-packages': 'error',
      'jsdoc/no-undefined-types': 'error',
      'jsdoc/tag-lines': 'off',
    },
  },
  {
    files: ['**/*.?(c|m)js?(x)'],
    ignores: ['**/*.md/*'],
    languageOptions: LANG_OPTS_JS_GLOBALS,
    rules: {
      'jsdoc/check-tag-names': ['error', { typed: false }],
      'jsdoc/no-types': 'off',
    },
  },
  {
    files: [`packages/webgl-video-editor/${TS_JS_FILES}`],
    ignores: ['**/*.md/*'],
    rules: {
      '@typescript-eslint/no-unsafe-declaration-merging': 'off',
    },
  },
  {
    files: ['packages/*/tests/**', '**/*.test.{ts,tsx,js,jsx}'],
    plugins: { vitest },
    rules: {
      ...vitest.configs.recommended.rules,
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-magic-numbers': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-type-assertion': 'off',
      '@typescript-eslint/strict-void-return': 'off',
      '@typescript-eslint/unbound-method': 'off',
      'import/no-extraneous-dependencies': 'off',
    },
  },

  // markdown
  {
    files: ['**/*.md'],
    ignores: ['**/CHANGELOG.md'],
    extends: [markdown.configs.processor],
    language: 'markdown/gfm',
    languageOptions: LANG_OPTS_JS_GLOBALS,
  },
  {
    files: [`**/*.md/${TS_JS_FILES}`],
    languageOptions: LANG_OPTS_JS_GLOBALS,
  },
)
