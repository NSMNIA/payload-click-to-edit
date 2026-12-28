import { defineConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";

/** Written by Payload or Next.js in the example apps. */
const generated = [
  "examples/*/.next/**",
  "examples/*/next-env.d.ts",
  "examples/*/src/app/(payload)/**",
  "examples/*/src/payload-types.ts",
];

export default defineConfig({
  extends: [core, react],
  ignorePatterns: [...(core.ignorePatterns ?? []), "dist/**", ...generated],
  overrides: [
    {
      // Payload's config and Next.js bundle these, where `import.meta.dirname`
      // isn't set.
      files: ["examples/**"],
      rules: { "unicorn/prefer-import-meta-properties": "off" },
    },
  ],
  rules: {
    // Same conventions as the app this package grew out of.
    "func-style": "off",
    "no-use-before-define": "off",
    "sort-keys": "off",
    "no-inline-comments": "off",
    "no-plusplus": "off",
    "prefer-destructuring": "off",
    "no-await-in-loop": "off",
    "promise/avoid-new": "off",
    complexity: "off",
    "require-await": "off",
  },
});
