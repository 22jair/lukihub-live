import type { NextConfig } from 'next';
const config: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: '/overlays/:path*',
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      },
    ];
  },
  async redirects() {
    return [{ source: '/live.html', destination: '/live', permanent: false }];
  },
};
export default config;
