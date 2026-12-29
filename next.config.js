/** @type {import('next').NextConfig} */
const nextConfig = {
  // Endereços de ícone usados por versões antigas passam a entregar o da Peo Sistemas, mesmo que
  // os arquivos antigos (logo do primeiro cliente) ainda estejam no repositório.
  async redirects() {
    return ['/favicon.ico', '/icon.png', '/icon.ico', '/icon.svg', '/apple-icon.png', '/apple-touch-icon.png'].map((source) => ({
      source,
      destination: '/brand/peo-favicon.png',
      permanent: false,
    }));
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb', // uploads de PDF/fotos via Server Actions
    },
  },
};

module.exports = nextConfig;
