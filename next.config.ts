import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // The desktop app serves its own bundled images to one machine, so there is
  // nothing to gain from optimizing them, and skipping it means the native
  // image library (sharp) doesn't have to ship for each CPU type.
  images: { unoptimized: process.env.KT_DESKTOP_BUILD === "1" },
  // PGlite (the desktop app's embedded database) loads its WebAssembly and
  // data files from its own package folder at runtime, so it has to stay a
  // real node_modules package, not be bundled, and those files must be copied
  // into the standalone build.
  serverExternalPackages: ["@electric-sql/pglite", "pglite-prisma-adapter"],
  outputFileTracingIncludes: {
    "/**": [
      "./node_modules/@electric-sql/pglite/dist/*.wasm",
      "./node_modules/@electric-sql/pglite/dist/*.data",
    ],
  },
};

export default nextConfig;
