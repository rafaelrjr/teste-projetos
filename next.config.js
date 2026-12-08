/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb', // uploads de PDF/fotos via Server Actions
    },
  },
};

module.exports = nextConfig;
