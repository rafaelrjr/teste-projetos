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
        // Cor da marca da instituição: vem de variáveis CSS definidas no layout
        // (Configurações > Dados da instituição). Padrão: índigo.
        brand: {
          DEFAULT: 'rgb(var(--brand) / <alpha-value>)',
          dark: 'rgb(var(--brand-dark) / <alpha-value>)',
          50: 'rgb(var(--brand-50) / <alpha-value>)',
        },
        status: {
          ok: '#16A76B',      // verde — conforme / em dia / pago
          'ok-50': '#E8F8F0',
          warn: '#E4A11B',    // amarelo — atenção
          'warn-50': '#FCF3DF',
          danger: '#E5484D',  // vermelho — pendente/urgente
          'danger-50': '#FCEAEA',
          info: '#3B33D6',    // índigo — informativo (mesmo tom do brand)
          'info-50': '#EDEDFB',
        },
      },
      backgroundImage: {
        'gradient-blue': 'linear-gradient(135deg, #4F8EF7, #2F6FE0)',
        'gradient-green': 'linear-gradient(135deg, #24C58C, #0F9E6C)',
        'gradient-navy': 'linear-gradient(135deg, #1F2A44, #111A2E)',
        'gradient-amber': 'linear-gradient(135deg, #F7B84F, #E29A1F)',
      },
    },
  },
  plugins: [],
};

export default config;
