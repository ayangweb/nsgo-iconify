import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  {
    files: ["src/**/*.{js,jsx,ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name='className'] TemplateLiteral",
          message: "Use cn(...) arguments instead of template strings.",
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "public/data/**",
    "playwright-report/**",
    "test-results/**",
    "next-env.d.ts",
  ]),
]);
