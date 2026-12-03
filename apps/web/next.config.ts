import path from 'node:path'
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Self-contained server bundle for the Docker image (ignored by Vercel).
  output: 'standalone',
  // Monorepo root, so workspace packages (ui, backend) are traced into the bundle.
  outputFileTracingRoot: path.join(__dirname, '../..'),
}

export default nextConfig
