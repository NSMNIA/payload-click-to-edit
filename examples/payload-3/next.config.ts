import path from "node:path";
import { fileURLToPath } from "node:url";

import { withPayload } from "@payloadcms/next/withPayload";
import type { NextConfig } from "next";

const dirname = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  // The repository root has its own lockfile.
  turbopack: { root: dirname },
  // Don't let `next dev` write agent instruction files into the example.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default withPayload(nextConfig, { devBundleServerPackages: false });
