import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";
import { withSentryConfig } from "@sentry/nextjs";
import { criticalFonts } from "./src/lib/critical-fonts";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  typedRoutes: true,
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // Keep the routes warmed by Playwright available for the full browser suite.
  ...(process.env.RUDO_E2E === "1"
    ? { onDemandEntries: { maxInactiveAge: 15 * 60 * 1000, pagesBufferLength: 100 } }
    : {}),
  experimental: {
    // Keep the large authenticated E2E surface within the dev server's memory
    // envelope while retaining full typechecking and source maps.
    webpackMemoryOptimizations: true,
    preloadEntriesOnStart: false,
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/fonts/:name-v1.woff2",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(self), geolocation=(), payment=(), usb=(), browsing-topics=()",
          },
        ],
      },
    ];
  },
};

const withSerwist = withSerwistInit({
  // Providers owns update prompts and reconnects without discarding open forms.
  register: false,
  reloadOnOnline: false,
  // Other routes already cache their hashed chunks on demand in sw.ts.
  exclude: [
    /\.map$/,
    ({ asset, compilation }) => {
      if (!asset.name.endsWith(".js")) return false;
      if (asset.name.startsWith("static/chunks/polyfills-")) return false;
      const entries = compilation.entrypoints;
      if (!entries.has("app/offline/page")) return false;
      return ![
        "main-app",
        "app/layout",
        "app/offline/page",
        "app/global-error",
        "app/page",
      ].some((name) => entries.get(name)?.getFiles().includes(asset.name));
    },
  ],
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV !== "production",
  additionalPrecacheEntries: [
    // Keep the offline document paired with the hashed assets from its own build.
    {
      url: "/offline",
      revision: process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now()),
    },
    // The URL already includes the revision. Reuse the browser's first download.
    ...criticalFonts.map((url) => ({ url, revision: null })),
  ],
});

const appConfig = withSerwist(nextConfig);
const enableSentryBuild = Boolean(
  process.env.NEXT_PUBLIC_SENTRY_DSN && process.env.SENTRY_AUTH_TOKEN,
);

export default enableSentryBuild
  ? withSentryConfig(appConfig, {
      silent: !process.env.CI,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      widenClientFileUpload: true,
    })
  : appConfig;
