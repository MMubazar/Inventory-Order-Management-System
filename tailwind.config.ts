import type { Config } from 'tailwindcss';

/**
 * Tokens live as CSS variables in globals.css so light/dark and the semantic
 * stock-state colours stay in one place. Hue is deliberately reserved for stock
 * state — the marine primary and hi-vis accent never compete with ok/low/out.
 */
const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    container: { center: true, padding: '1.5rem', screens: { '2xl': '1560px' } },
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))' },
        secondary: { DEFAULT: 'hsl(var(--secondary))', foreground: 'hsl(var(--secondary-foreground))' },
        muted: { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
        accent: { DEFAULT: 'hsl(var(--accent))', foreground: 'hsl(var(--accent-foreground))' },
        card: { DEFAULT: 'hsl(var(--card))', foreground: 'hsl(var(--card-foreground))' },
        popover: { DEFAULT: 'hsl(var(--popover))', foreground: 'hsl(var(--popover-foreground))' },
        rail: {
          DEFAULT: 'hsl(var(--rail))',
          foreground: 'hsl(var(--rail-foreground))',
          muted: 'hsl(var(--rail-muted))',
          top: 'hsl(var(--rail-top))',
          deep: 'hsl(var(--rail-deep))',
          ok: 'hsl(var(--rail-ok))',
          hold: 'hsl(var(--rail-hold))',
        },
        // Stock and document state. These are the only saturated hues in the UI.
        state: {
          ok: 'hsl(var(--state-ok))',
          'ok-soft': 'hsl(var(--state-ok-soft))',
          low: 'hsl(var(--state-low))',
          'low-soft': 'hsl(var(--state-low-soft))',
          out: 'hsl(var(--state-out))',
          'out-soft': 'hsl(var(--state-out-soft))',
          hold: 'hsl(var(--state-hold))',
          'hold-soft': 'hsl(var(--state-hold-soft))',
          transit: 'hsl(var(--state-transit))',
          'transit-soft': 'hsl(var(--state-transit-soft))',
        },
        destructive: { DEFAULT: 'hsl(var(--destructive))', foreground: 'hsl(var(--destructive-foreground))' },
      },
      borderRadius: { lg: '8px', md: '6px', sm: '4px' },
      fontFamily: {
        sans: ['var(--font-archivo)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['var(--font-plex-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      fontSize: {
        // Dense-UI scale: tables sit at 13px, body at 14px.
        '2xs': ['0.6875rem', { lineHeight: '1rem', letterSpacing: '0.02em' }],
        xs: ['0.75rem', { lineHeight: '1.125rem' }],
        sm: ['0.8125rem', { lineHeight: '1.25rem' }],
        base: ['0.875rem', { lineHeight: '1.375rem' }],
        lg: ['1rem', { lineHeight: '1.5rem' }],
        xl: ['1.125rem', { lineHeight: '1.6rem', letterSpacing: '-0.01em' }],
        '2xl': ['1.375rem', { lineHeight: '1.75rem', letterSpacing: '-0.015em' }],
        '3xl': ['1.75rem', { lineHeight: '2.125rem', letterSpacing: '-0.02em' }],
        '4xl': ['2.25rem', { lineHeight: '2.5rem', letterSpacing: '-0.025em' }],
      },
      letterSpacing: { eyebrow: '0.08em' },
      boxShadow: {
        // Panels are mounted in a surface, so the resting shadow is a contact
        // shadow rather than a drop shadow. Lifting adds distance, not blur alone.
        card: '0 1px 2px 0 hsl(var(--shadow-color) / 0.05), 0 1px 3px -1px hsl(var(--shadow-color) / 0.06)',
        raised: '0 4px 12px -2px hsl(var(--shadow-color) / 0.10), 0 2px 4px -2px hsl(var(--shadow-color) / 0.06)',
        pop: '0 12px 32px -8px hsl(var(--shadow-color) / 0.22)',
        /** Sits under the command bar, but only once content has scrolled beneath it. */
        bar: '0 10px 20px -18px hsl(var(--shadow-color) / 0.5)',
      },
      transitionTimingFunction: {
        /** The house curve. See src/lib/motion.ts. */
        instrument: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      keyframes: {
        'fade-up': { from: { opacity: '0', transform: 'translateY(4px)' }, to: { opacity: '1', transform: 'none' } },
        'meter-fill': { from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } },
        /** Loading placeholders travel left-to-right, like stock down a conveyor. */
        shimmer: { from: { transform: 'translateX(-100%)' }, to: { transform: 'translateX(100%)' } },
      },
      animation: {
        'fade-up': 'fade-up 220ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'meter-fill': 'meter-fill 420ms cubic-bezier(0.22, 1, 0.36, 1) both',
        shimmer: 'shimmer 1.5s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};

export default config;
