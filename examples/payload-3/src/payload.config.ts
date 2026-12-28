import path from "node:path";
import { fileURLToPath } from "node:url";

import { clickToEditPlugin } from "@nsmnia/payload-click-to-edit";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import { lexicalEditor } from "@payloadcms/richtext-lexical";
import { buildConfig } from "payload";

import { Pages } from "./collections/pages";
import { Users } from "./collections/users";
import { Header } from "./globals/header";
import { demoUser, seed } from "./seed";

const dirname = path.dirname(fileURLToPath(import.meta.url));

const isDevelopment = process.env.NODE_ENV === "development";

const getSecret = (): string => {
  if (process.env.PAYLOAD_SECRET) {
    return process.env.PAYLOAD_SECRET;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("PAYLOAD_SECRET is not set. See .env.example.");
  }
  return "insecure-development-only-secret";
};

export default buildConfig({
  admin: {
    // Logs the fake demo user in, in development only.
    autoLogin: isDevelopment ? demoUser : false,
    importMap: { baseDir: dirname },
    user: Users.slug,
  },
  collections: [Users, Pages],
  // Cookies are shared between ports on localhost, so each example has its own.
  cookiePrefix: "example3",
  db: sqliteAdapter({
    client: { url: process.env.DATABASE_URL || "file:./example.db" },
  }),
  editor: lexicalEditor(),
  globals: [Header],
  onInit: async (payload) => {
    if (isDevelopment) {
      await seed(payload);
    }
  },
  // Keep it last.
  plugins: [clickToEditPlugin()],
  secret: getSecret(),
  typescript: { outputFile: path.resolve(dirname, "payload-types.ts") },
});
