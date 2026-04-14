import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // typedRoutes: false, // enable in future when needed
  // PWA headers
  async headers() {
    return [{ source: '/(.*)', headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }] }]
  },
}

export default nextConfig
