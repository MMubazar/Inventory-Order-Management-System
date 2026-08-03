/** @type {import('next').NextConfig} */
const apiOrigin = process.env.API_ORIGIN ?? 'http://localhost:4000';

/**
 * Next rewrites cannot proxy a WebSocket upgrade, so the realtime client has to
 * dial the API host directly. Bake it in at build time from the same value the
 * HTTP proxy uses, so there is only one thing to configure.
 */
const wsHost = process.env.NEXT_PUBLIC_WS_ORIGIN ?? new URL(apiOrigin).host;

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  eslint: { ignoreDuringBuilds: true },
  env: { NEXT_PUBLIC_WS_ORIGIN: wsHost },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**.amazonaws.com' },
      { protocol: 'https', hostname: '**.cloudfront.net' },
      { protocol: 'http', hostname: 'localhost' },
    ],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
  // Proxy the API through Next in development so the browser sees one origin
  // (no CORS preflight, cookies work) without hardcoding the API host in the client.
  async rewrites() {
    return [{ source: '/api/proxy/:path*', destination: `${apiOrigin}/api/v1/:path*` }];
  },
};

export default nextConfig;
