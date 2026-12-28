import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

export default defineConfig({
  ...ultracite,
  ignorePatterns: [
    "dist/**",
    "**/pnpm-lock.yaml",
    // Written by Payload or Next.js in the example apps.
    "examples/*/.next/**",
    "examples/*/next-env.d.ts",
    "examples/*/src/app/(payload)/**",
    "examples/*/src/payload-types.ts",
  ],
});
