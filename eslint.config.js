// Offline checks and engine import boundary (I-8).
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules/**', 'bench/results/**', '.forge/**', 'dist/**'] },
  ...tseslint.configs.recommended,
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] } },
  {
    // Engine purity (§5.2, invariant I-8): the engine never imports the Forge runtime.
    files: ['src/engine/**/*.{ts,tsx,js,jsx,mts,cts,mjs,cjs}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportExpression[source.value=/^@forge\\//]',
          message: 'No dynamic Forge imports in the engine (I-8).',
        },
        {
          selector: 'CallExpression[callee.name="require"] > Literal.arguments[value=/^@forge\\//]',
          message: 'No Forge require calls in the engine (I-8).',
        },
      ],
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['@forge/*'], message: 'src/engine is pure TypeScript: no @forge/* imports (I-8).' }] },
      ],
    },
  },
);
