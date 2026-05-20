/**
 * ================================================================
 * KIDPEN.SPACE TAILWIND PRESET v2.0 — "Spark of Joy"
 * ================================================================
 *
 * Purpose:
 * This preset connects our design tokens (tokens.css) to Tailwind's
 * utility classes. It maps CSS custom properties to Tailwind theme
 * configuration, enabling type-safe, consistent styling across the app.
 *
 * Design Philosophy:
 * "Learning should feel like a tiny party" — All utilities should feel
 * playful, warm, and accessible. No sharp corners, ever.
 *
 * Usage:
 *   import { preset } from '@kidpen/ui/tailwind-preset';
 *   // OR in tailwind.config.ts:
 *   module.exports = { presets: [preset] };
 *
 * ================================================================
 */

import type { Config } from 'tailwindcss';

/**
 * Kidpen Design System Tailwind Preset
 *
 * Maps CSS custom properties from tokens.css to Tailwind v4 theme utilities.
 * This preset is consumed by apps/web/tailwind.config.ts.
 *
 * Theme Categories:
 * - colors: Semantic color tokens (primary, secondary, accent, subjects, feedback)
 * - fontFamily: Thai-first typography (IBM Plex Sans Thai, Outfit, JetBrains Mono)
 * - fontSize: Typography scale matching design tokens
 * - spacing: 8-point grid system
 * - borderRadius: Generous, rounded corners
 * - boxShadow: Soft, warm shadows with "gummy" feel
 * - animation: Bouncy, playful motion presets
 *
 * @see tokens.css for the source of truth on all design tokens
 * @see apps/web/tailwind.config.ts for consumption
 */
export const preset = {
  /**
   * Theme Configuration
   * Maps CSS custom properties (from tokens.css) to Tailwind utilities.
   * Using var() ensures utilities stay in sync with tokens.css updates.
   */
  theme: {
    /**
     * Color Palette
     * --------------------
     * Maps semantic color tokens to Tailwind's color system.
     * Uses CSS custom properties from tokens.css sections:
     *   - 1. BRAND COLORS (--brand-gold, --brand-secondary)
     *   - 2. BACKGROUNDS (--bg-primary, --bg-secondary, etc.)
     *   - 3. TEXT COLORS (--text-primary, --text-secondary, etc.)
     *   - 4. SUBJECT COLORS (--math-500, --science-500, etc.)
     *   - 5. FEEDBACK COLORS (--success, --error, --warning, etc.)
     *   - 6. GAMIFICATION COLORS (--xp-gold, --streak-flame, etc.)
     *   - 7. BORDER COLORS (--border-light, --border-default, etc.)
     */
    colors: {
      // ─── Brand Colors ───
      // Primary: Brand Gold (used for CTAs, highlights, celebrations)
      'brand-gold': 'var(--brand-gold)',
      'brand-gold-light': 'var(--brand-gold-light)',
      'brand-gold-dark': 'var(--brand-gold-dark)',

      // Secondary: Indigo (used for secondary actions, teacher UI)
      'brand-secondary': 'var(--brand-secondary)',
      'brand-secondary-light': 'var(--brand-secondary-light)',
      'brand-secondary-dark': 'var(--brand-secondary-dark)',

      // ─── Background Colors ───
      // Warm, cream-based backgrounds (never cold white)
      'bg-primary': 'var(--bg-primary)',
      'bg-secondary': 'var(--bg-secondary)',
      'bg-tertiary': 'var(--bg-tertiary)',
      'bg-card': 'var(--bg-card)',
      'bg-elevated': 'var(--bg-elevated)',
      'bg-input': 'var(--bg-input)',
      'bg-overlay': 'var(--bg-overlay)',

      // ─── Text Colors ───
      // Semantic text with proper contrast ratios (WCAG 2.1 AA)
      'text-primary': 'var(--text-primary)',
      'text-secondary': 'var(--text-secondary)',
      'text-muted': 'var(--text-muted)',
      'text-hint': 'var(--text-hint)',
      'text-inverse': 'var(--text-inverse)',
      'text-link': 'var(--text-link)',
      'text-link-hover': 'var(--text-link-hover)',

      // ─── Subject Colors ───
      // Each subject has its own world — vibrant and distinct
      // Math: Confident Blue | Science: Living Green
      // Coding: Creative Purple | Physics: Energetic Orange | Data: Curious Teal

      // Math — Confident Blue
      math: {
        50: 'var(--math-50)',
        100: 'var(--math-100)',
        200: 'var(--math-200)',
        300: 'var(--math-300)',
        400: 'var(--math-400)',
        500: 'var(--math-500)',
        600: 'var(--math-600)',
        700: 'var(--math-700)',
        800: 'var(--math-800)',
        900: 'var(--math-900)',
      },

      // Science — Living Green
      science: {
        50: 'var(--science-50)',
        100: 'var(--science-100)',
        200: 'var(--science-200)',
        300: 'var(--science-300)',
        400: 'var(--science-400)',
        500: 'var(--science-500)',
        600: 'var(--science-600)',
        700: 'var(--science-700)',
        800: 'var(--science-800)',
      },

      // Coding — Creative Purple
      coding: {
        50: 'var(--coding-50)',
        100: 'var(--coding-100)',
        200: 'var(--coding-200)',
        300: 'var(--coding-300)',
        400: 'var(--coding-400)',
        500: 'var(--coding-500)',
        600: 'var(--coding-600)',
        700: 'var(--coding-700)',
        800: 'var(--coding-800)',
      },

      // Physics — Energetic Orange
      physics: {
        50: 'var(--physics-50)',
        100: 'var(--physics-100)',
        200: 'var(--physics-200)',
        300: 'var(--physics-300)',
        400: 'var(--physics-400)',
        500: 'var(--physics-500)',
        600: 'var(--physics-600)',
        700: 'var(--physics-700)',
        800: 'var(--physics-800)',
      },

      // Data — Curious Teal
      data: {
        50: 'var(--data-50)',
        100: 'var(--data-100)',
        200: 'var(--data-200)',
        300: 'var(--data-300)',
        400: 'var(--data-400)',
        500: 'var(--data-500)',
        600: 'var(--data-600)',
        700: 'var(--data-700)',
        800: 'var(--data-800)',
      },

      // ─── Feedback Colors ───
      // Success, error, warning, info, hint states
      success: {
        DEFAULT: 'var(--success)',
        light: 'var(--success-light)',
        dark: 'var(--success-dark)',
        bg: 'var(--success-bg)',
        border: 'var(--success-border)',
        text: 'var(--success-text)',
      },
      error: {
        DEFAULT: 'var(--error)',
        light: 'var(--error-light)',
        dark: 'var(--error-dark)',
        bg: 'var(--error-bg)',
        border: 'var(--error-border)',
        text: 'var(--error-text)',
      },
      warning: {
        DEFAULT: 'var(--warning)',
        light: 'var(--warning-light)',
        dark: 'var(--warning-dark)',
        bg: 'var(--warning-bg)',
        border: 'var(--warning-border)',
        text: 'var(--warning-text)',
      },
      info: {
        DEFAULT: 'var(--info)',
        light: 'var(--info-light)',
        dark: 'var(--info-dark)',
        bg: 'var(--info-bg)',
        border: 'var(--info-border)',
        text: 'var(--info-text)',
      },
      hint: {
        DEFAULT: 'var(--hint)',
        light: 'var(--hint-light)',
        dark: 'var(--hint-dark)',
        bg: 'var(--hint-bg)',
        border: 'var(--hint-border)',
        text: 'var(--hint-text)',
      },

      // ─── Gamification Colors ───
      // Rewards, streaks, levels, achievements
      xp: {
        gold: 'var(--xp-gold)',
        'gold-light': 'var(--xp-gold-light)',
      },
      streak: {
        flame: 'var(--streak-flame)',
        'flame-light': 'var(--streak-flame-light)',
      },
      level: {
        emerald: 'var(--level-emerald)',
        'emerald-light': 'var(--level-emerald-light)',
      },
      league: {
        blue: 'var(--league-blue)',
        'blue-light': 'var(--league-blue-light)',
      },
      achievement: {
        bronze: 'var(--achievement-bronze)',
        silver: 'var(--achievement-silver)',
        gold: 'var(--achievement-gold)',
      },

      // ─── Border Colors ───
      border: {
        light: 'var(--border-light)',
        DEFAULT: 'var(--border-default)',
        strong: 'var(--border-strong)',
        focus: 'var(--border-focus)',
        error: 'var(--border-error)',
        success: 'var(--border-success)',
      },
    },

    /**
     * Font Families
     * --------------------
     * Thai-first typography from tokens.css section 8 (TYPOGRAPHY)
     *
     * - thai: IBM Plex Sans Thai for Thai language content
     * - display: Outfit for English headings and display text
     * - mono: JetBrains Mono for code snippets
     *
     * Usage:
     *   font-family: font-thai     → Thai text
     *   font-family: font-display   → Headings, English UI
     *   font-family: font-mono      → Code snippets
     */
    fontFamily: {
      /**
       * Thai body font
       * IBM Plex Sans Thai for native Thai reading experience
       * Falls back to Outfit and system-ui for non-Thai characters
       */
      thai: ['var(--font-body)', 'Outfit', 'system-ui', 'sans-serif'],

      /**
       * Display font
       * Outfit for headings and English display text
       * Playful yet professional, matches brand personality
       */
      display: ['var(--font-display)', 'Nunito', 'system-ui', 'sans-serif'],

      /**
       * Monospace font
       * JetBrains Mono for code snippets and technical content
       */
      mono: ['var(--font-mono)', 'Fira Code', 'monospace'],
    },

    /**
     * Font Sizes
     * --------------------
     * Typography scale from tokens.css section 8 (TYPOGRAPHY)
     * Matches --text-xs through --text-6xl
     *
     * Usage:
     *   text-xs  → 12px (hints, captions)
     *   text-sm  → 14px (secondary text)
     *   text-base → 16px (body text)
     *   text-lg  → 18px (lead paragraphs)
     *   text-xl  → 20px (small headings)
     *   text-2xl → 24px (section headings)
     *   text-3xl → 30px (page titles)
     *   text-4xl → 36px (hero headings)
     *   text-5xl → 48px (display)
     *   text-6xl → 60px (hero display)
     */
    fontSize: {
      'xs': ['var(--text-xs)', { lineHeight: 'var(--leading-normal)' }],
      'sm': ['var(--text-sm)', { lineHeight: 'var(--leading-normal)' }],
      'base': ['var(--text-base)', { lineHeight: 'var(--leading-normal)' }],
      'lg': ['var(--text-lg)', { lineHeight: 'var(--leading-relaxed)' }],
      'xl': ['var(--text-xl)', { lineHeight: 'var(--leading-snug)' }],
      '2xl': ['var(--text-2xl)', { lineHeight: 'var(--leading-snug)' }],
      '3xl': ['var(--text-3xl)', { lineHeight: 'var(--leading-tight)' }],
      '4xl': ['var(--text-4xl)', { lineHeight: 'var(--leading-tight)' }],
      '5xl': ['var(--text-5xl)', { lineHeight: 'var(--leading-none)' }],
      '6xl': ['var(--text-6xl)', { lineHeight: 'var(--leading-none)' }],
    },

    /**
     * Spacing
     * --------------------
     * 8-point grid system from tokens.css section 9 (SPACING)
     * Maps --space-* tokens to Tailwind spacing scale
     *
     * Usage: p-4 = padding: 16px, gap-8 = gap: 32px
     *
     * Semantic aliases (--space-xs through --space-3xl):
     *   space-xs  → 4px  (tight gaps)
     *   space-sm  → 8px  (compact spacing)
     *   space-md  → 16px (default spacing)
     *   space-lg  → 24px (section gaps)
     *   space-xl  → 32px (generous spacing)
     *   space-2xl → 48px (large sections)
     *   space-3xl → 64px (page margins)
     */
    spacing: {
      '0': 'var(--space-0)',
      '1': 'var(--space-1)',
      '2': 'var(--space-2)',
      '3': 'var(--space-3)',
      '4': 'var(--space-4)',
      '5': 'var(--space-5)',
      '6': 'var(--space-6)',
      '8': 'var(--space-8)',
      '10': 'var(--space-10)',
      '12': 'var(--space-12)',
      '16': 'var(--space-16)',
      '20': 'var(--space-20)',
      '24': 'var(--space-24)',
      '32': 'var(--space-32)',
      // Semantic spacing aliases
      'xs': 'var(--space-xs)',
      'sm': 'var(--space-sm)',
      'md': 'var(--space-md)',
      'lg': 'var(--space-lg)',
      'xl': 'var(--space-xl)',
      '2xl': 'var(--space-2xl)',
      '3xl': 'var(--space-3xl)',
    },

    /**
     * Border Radius
     * --------------------
     * Generous, rounded corners from tokens.css section 10 (BORDER RADIUS)
     * "No sharp corners, ever" — even borders are rounded
     *
     * Usage: rounded-lg, rounded-2xl, rounded-full
     *
     * Scale:
     *   none → 0 (rarely used, but available)
     *   sm   → 8px  (subtle rounding)
     *   md   → 12px (default for buttons, inputs)
     *   lg   → 16px (cards, panels)
     *   xl   → 20px (large cards)
     *   2xl  → 24px (modals, sheets)
     *   3xl  → 32px (special containers)
     *   full → 9999px (pills, avatars, tags)
     */
    borderRadius: {
      'none': 'var(--radius-none)',
      'sm': 'var(--radius-sm)',
      'md': 'var(--radius-md)',
      'lg': 'var(--radius-lg)',
      'xl': 'var(--radius-xl)',
      '2xl': 'var(--radius-2xl)',
      '3xl': 'var(--radius-3xl)',
      'full': 'var(--radius-full)',
    },

    /**
     * Box Shadows
     * --------------------
     * Soft, warm shadows from tokens.css section 11 (SHADOWS)
     * "Gummy" feel with subtle depth
     *
     * Usage: shadow-md, shadow-lg, shadow-glow
     *
     * Scale:
     *   xs    → Subtle depth (labels, badges)
     *   sm    → Light elevation (buttons, inputs)
     *   md    → Default elevation (cards)
     *   lg    → High elevation (dropdowns, popovers)
     *   xl    → Top-tier elevation (modals)
     *   2xl   → Maximum elevation (notifications)
     *   glow  → Gold glow for celebrations
     *   glow-strong → Stronger glow for emphasis
     *   button → 3D raised effect for buttons
     */
    boxShadow: {
      'xs': 'var(--shadow-xs)',
      'sm': 'var(--shadow-sm)',
      'md': 'var(--shadow-md)',
      'lg': 'var(--shadow-lg)',
      'xl': 'var(--shadow-xl)',
      '2xl': 'var(--shadow-2xl)',
      'glow': 'var(--shadow-glow)',
      'glow-strong': 'var(--shadow-glow-strong)',
      'button': 'var(--shadow-button)',
      'button-hover': 'var(--shadow-button-hover)',
      'button-active': 'var(--shadow-button-active)',
      'inner': 'var(--shadow-inner)',
    },

    /**
     * Animation
     * --------------------
     * Bouncy, playful motion from tokens.css section 12 (MOTION & ANIMATION)
     * Uses custom easing curves for organic feel
     *
     * Durations (matching --duration-*):
     *   instant → 50ms  (micro-interactions)
     *   fast    → 150ms (hover states, toggles)
     *   normal  → 250ms (default transitions)
     *   slow    → 400ms (page transitions)
     *   slower  → 600ms (complex animations)
     *
     * Easing:
     *   bounce  → Spring-like overshoot (buttons, cards)
     *   smooth  → Smooth deceleration (menus, panels)
     *   standard → Linear-ish for most UI
     */
    transitionDuration: {
      'instant': 'var(--duration-instant)',
      'fast': 'var(--duration-fast)',
      'normal': 'var(--duration-normal)',
      'slow': 'var(--duration-slow)',
      'slower': 'var(--duration-slower)',
    },

    transitionTimingFunction: {
      'bounce': 'var(--ease-bounce)',
      'smooth': 'var(--ease-smooth)',
      'standard': 'var(--ease-standard)',
      'in': 'var(--ease-in)',
      'out': 'var(--ease-out)',
      'in-out': 'var(--ease-in-out)',
    },

    /**
     * Z-Index Scale
     * --------------------
     * Layering from tokens.css section 13 (Z-INDEX SCALE)
     *
     * Usage: z-dropdown, z-modal, z-tooltip
     */
    zIndex: {
      'base': 'var(--z-base)',
      'dropdown': 'var(--z-dropdown)',
      'sticky': 'var(--z-sticky)',
      'fixed': 'var(--z-fixed)',
      'overlay': 'var(--z-overlay)',
      'modal': 'var(--z-modal)',
      'popover': 'var(--z-popover)',
      'tooltip': 'var(--z-tooltip)',
      'notification': 'var(--z-notification)',
    },
  },
} satisfies Config;

// Export type for consumption by downstream configs
export type KidpenPreset = typeof preset;