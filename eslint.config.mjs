import next from "@next/eslint-plugin-next";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

/** Catches mistakes, not style: unused code, forgotten hook dependencies, conditions that are always true. */
export default tseslint.config(
  { ignores: ["**/node_modules/**", "**/.next/**", "**/.expo/**", "**/dist/**", "apps/mobile/android/**", "apps/mobile/ios/**", "**/*.d.ts"] },
  { files: ["**/*.{ts,tsx,mjs}"], extends: [tseslint.configs.recommended] },
  {
    files: ["**/*.{ts,tsx,mjs}"],
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", caughtErrors: "none", ignoreRestSiblings: true }],
      "eqeqeq": ["error", "always", { null: "ignore" }],
      "no-constant-binary-expression": "error",
      "no-self-compare": "error",
      "no-template-curly-in-string": "error",
    },
  },
  {
    files: ["apps/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: { "react-hooks/rules-of-hooks": "error", "react-hooks/exhaustive-deps": "error" },
  },
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    plugins: { "@next/next": next },
    settings: { next: { rootDir: "apps/web" } },
    rules: { ...next.configs.recommended.rules, ...next.configs["core-web-vitals"].rules },
  },
  // Metro and Expo load pictures and fonts this way.
  { files: ["apps/mobile/**/*.{ts,tsx}"], rules: { "@typescript-eslint/no-require-imports": "off" } },
);
