import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        sidebar: {
          DEFAULT: '#1B2436',
          hover: '#242F45',
          border: '#2C3750',
          muted: '#8B96AA',
        },
        brand: {
          DEFAULT: '#3B82F6',
          dark: '#2563EB',
          50: '#EAF1FE',
        },
        status: {
          ok: '#16A76B',      // verde — conforme / em dia / pago
          'ok-50': '#E8F8F0',
          warn: '#E4A11B',    // amarelo — atenção
          'warn-50': '#FCF3DF',
          danger: '#E5484D',  // vermelho — pendente/urgente
          'danger-50': '#FCEAEA',
          info: '#3B82F6',    // azul — informativo (mesmo tom do brand)
          'info-50': '#EAF1FE',
        },
      },
    },
  },
  plugins: [],
};

export default config;
