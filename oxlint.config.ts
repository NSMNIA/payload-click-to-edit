import { defineConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";

export default defineConfig({
  extends: [core, react],
  ignorePatterns: [...(core.ignorePatterns ?? []), "dist/**"],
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
