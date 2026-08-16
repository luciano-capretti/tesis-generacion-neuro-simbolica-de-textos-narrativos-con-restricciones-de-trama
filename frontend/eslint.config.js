// For more info, see https://github.com/storybookjs/eslint-plugin-storybook#configuration-flat-config-format
import storybook from "eslint-plugin-storybook";

import js from "@eslint/js";
import globals from "globals";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores(["dist"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs["recommended-latest"],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: "latest",
      globals: globals.browser,
    },
    plugins: { "jsx-a11y": jsxA11y },
    rules: {
      // Anti-regresión (PR FE-5): la capa `lib/api` legacy fue eliminada. Nadie
      // debe volver a importar de ahí; todo va por @/api/client (transporte),
      // @/api/queries|mutations (hooks) y @/types/api (tipos OpenAPI).
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/lib/api", "@/lib/api.legacy", "**/lib/api", "**/lib/api.legacy"],
              message:
                "lib/api(.legacy) fue eliminado. Usá @/api/client, @/api/queries|mutations o @/types/api.",
            },
          ],
        },
      ],
      // PR 4 sube las reglas core de a11y a error (en PR 1 estaban en warn).
      // Pasan en todo el repo actual; futuros archivos rompen lint si las
      // violan en vez de quedar como warning ignorable.
      "jsx-a11y/alt-text": "error",
      "jsx-a11y/anchor-has-content": "error",
      "jsx-a11y/aria-props": "error",
      "jsx-a11y/aria-role": "error",
      "jsx-a11y/label-has-associated-control": "error",
      "jsx-a11y/role-has-required-aria-props": "error",
      "jsx-a11y/no-redundant-roles": "error",
    },
  },
]);
