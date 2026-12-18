import js from "@eslint/js";
import prettierConfig from "eslint-config-prettier";
import importPlugin from "eslint-plugin-import";
import unusedImports from "eslint-plugin-unused-imports";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // Ignore build output
  {
    ignores: ["dist/", "node_modules/", "tsp/dist/", "tsp-output/", "src/sdk/"],
  },
  // Base recommended
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // Strict configs — раскомментируй для более строгого линтинга
  // ...tseslint.configs.strict,
  // ...tseslint.configs.stylistic,
  // Отключает правила, конфликтующие с Prettier (дублирование prettier)
  prettierConfig,
  {
    plugins: {
      import: importPlugin,
      "unused-imports": unusedImports,
    },
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
      parserOptions: {
        projectService: false,
      },
    },
    rules: {
      // Сортировка импортов
      "import/order": [
        "error",
        {
          groups: [
            "builtin",
            "external",
            "internal",
            "parent",
            "sibling",
            "index",
          ],
          "newlines-between": "always",
          alphabetize: { order: "asc", caseInsensitive: true },
        },
      ],
      "import/no-duplicates": "error",
      // Удаление неиспользуемых импортов
      "unused-imports/no-unused-imports": "error",
      "unused-imports/no-unused-vars": [
        "warn",
        {
          vars: "all",
          varsIgnorePattern: "^_",
          args: "after-used",
          argsIgnorePattern: "^_",
        },
      ],
      // Совместимость с TS
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": "off",
    },
    settings: {
      "import/resolver": {
        typescript: true,
        node: true,
      },
    },
  },
);
