import type { NextConfig } from 'next';

// CSP is owned by middleware.ts (per-request nonce on restricted paths);
// no static headers() here.
// The Aimee asset CDN, plus any HTTPS origins in NEXT_PUBLIC_IMAGE_ORIGINS
// (the same setting middleware.ts adds to CSP img-src).
const imageOrigins = [
  'https://assets.aimee.shop',
  ...(process.env.NEXT_PUBLIC_IMAGE_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
];

const nextConfig: NextConfig = {
  images: {
    remotePatterns: imageOrigins.map((origin) => ({
      protocol: 'https',
      hostname: new URL(origin).hostname,
      pathname: '/**',
    })),
  },
  // Tree-shake lucide-react icon imports into per-icon modules.
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
};

export default nextConfig;
