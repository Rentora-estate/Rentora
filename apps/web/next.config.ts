import os from 'os';
import type { NextConfig } from 'next';

const adminApiUrl = process.env.ADMIN_API_URL || 'http://localhost:2020';

// The browser always talks to the Next.js origin. This keeps the user API
// usable both from localhost and from a phone on the local network, where
// `localhost` would otherwise mean the phone itself. The Nest address remains
// server-side configuration only.
const configuredApiUrl = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL;
const apiUrl = configuredApiUrl?.startsWith('http')
  ? configuredApiUrl.replace(/\/+$/, '')
  : 'http://localhost:2000';

function collectAllowedDevOrigins(): string[] {
  const origins = new Set<string>([
    'localhost',
    '127.0.0.1',
    '192.168.10.63',
    '192.168.10.65',
    '192.168.3.122',
    '192.168.10.67',
    '10.207.75.1',
    '192.168.10.68',
    "192.168.10.64"

  ]);

  const candidates = [
    process.env.API_URL,
    process.env.NEXT_PUBLIC_API_URL,
    process.env.NEXT_PUBLIC_SOCKET_URL,
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const parsed = new URL(candidate);
      if (parsed.hostname) {
        origins.add(parsed.hostname);
      }
    } catch {
      // Ignore non-URL strings
    }
  }

  try {
    const interfaces = os.networkInterfaces();
    for (const entries of Object.values(interfaces)) {
      for (const entry of entries || []) {
        if (entry.family === 'IPv4' && entry.address) {
          origins.add(entry.address);
        }
      }
    }
  } catch {
    // Fallback to static list if network interfaces cannot be queried
  }

  return Array.from(origins);
}

const nextConfig: NextConfig = {
  allowedDevOrigins: collectAllowedDevOrigins(),

  images: {
    qualities: [75, 90, 95, 100],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
      {
        protocol: 'http',
        hostname: 'res.cloudinary.com',
      },
    ],
  },

  rewrites() {
    return Promise.resolve([
      {
        source: '/admin-api',
        destination: `${adminApiUrl}/`,
      },
      {
        source: '/admin-api/:path*',
        destination: `${adminApiUrl}/:path*`,
      },
      {
        source: '/api',
        destination: `${apiUrl}/`,
      },
      {
        source: '/api/:path*',
        destination: `${apiUrl}/:path*`,
      },
    ]);
  },
};

export default nextConfig;
