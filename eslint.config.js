// Minimal config from the scaffold. Codex extends it in task A1 (WORK-SPLIT §3, Tooling).
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules/**', 'bench/results/**', '.forge/**', 'dist/**'] },
  ...tseslint.configs.recommended,
  {
    // Engine purity (§5.2, invariant I-8): the engine never imports the Forge runtime.
    files: ['src/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['@forge/*'], message: 'src/engine is pure TypeScript: no @forge/* imports (I-8).' }] },
      ],
    },
  },
);
