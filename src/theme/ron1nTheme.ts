import { Platform } from 'react-native';

/**
 * RON1N "Noir" design system. One true near-black canvas with three quiet
 * elevation steps - depth comes from brightness and soft shadow, never from
 * color or a background gradient. One signature brand accent (amethyst
 * purple) does almost all of the interactive/brand work; green and red are
 * reserved strictly for semantic meaning (gains/losses, security state),
 * never decoration. Gold is reserved for the RON1N wordmark/logo only.
 *
 * Legacy key names (abyss, sapphireSurface, borderSky, etc.) are kept so
 * every existing screen keeps compiling and automatically inherits this
 * palette - only the underlying values changed, not the vocabulary every
 * screen already speaks.
 */
export const Ron1nColors = {
  black: '#000000',
  black2: '#0A0A0D',
  void: '#000000',
  surface: '#111116',
  surfaceElevated: '#17171E',
  card: 'rgba(255,255,255,0.03)',
  border: 'rgba(255,255,255,0.08)',
  inputBg: '#17171E',
  pressed: '#1E1E26',

  // The one app canvas - flat, no gradient. Legacy "sapphire" names kept
  // for compatibility but now point at the same neutral noir scale.
  abyss: '#07070B',
  obsidian: '#111116',
  sapphireSurface: '#111116',
  sapphireSurfaceLight: '#17171E',
  sapphireModal: '#17171E',

  // RON1N signature accent - a muted amethyst, not an arcade neon. This is
  // the one color allowed to carry brand/interactive weight across the app.
  deepPurple: '#2B0A52',
  purple: '#7C3AED',
  neonPurple: '#9B59FF',
  purpleHighlight: '#C9A6FF',
  purpleSoft: '#5B21B6',

  // Semantic positive (gains, security OK) - an emerald, not neon green.
  // Never used decoratively.
  deepGreen: '#0B3324',
  green: '#34D399',
  neonGreen: '#34D399',
  greenHighlight: '#6EE7B7',
  greenSoft: '#10B981',

  // Supporting semantic accents - all muted, all meaning-only.
  blue: '#6FA8DC',
  cyan: '#6FA8DC',
  gold: '#E3B341',
  amber: '#F0A93A',
  orange: '#F0883E',
  red: '#FF6B6B',
  danger: '#FF6B6B',

  // Typography scale - a warm off-white rather than pure #FFFFFF, which
  // reads harsh against true black.
  white: '#F5F5F7',
  gray: '#9A9AA6',
  muted: '#6B6B76',
  disabled: '#45454E',
  focus: '#F5F5F7',
};

export const Ron1nGradients = {
  app: ['#07070B', '#07070B'] as const,
  vault: ['#07070B', '#0B0F0C', '#07070B'] as const,
  purple: ['#2B0A52', '#7C3AED', '#9B59FF'] as const,
  green: ['#0B3324', '#10B981', '#34D399'] as const,
  /** The one decorative gradient in the whole app, reserved for the
   * primary CTA fill. */
  primaryButton: ['#9B59FF', '#7C3AED', '#2B0A52'] as const,
  /** Legacy alias - flattened to the same neutral canvas. */
  sapphireApp: ['#07070B', '#07070B'] as const,
  /** The one hero surface treatment (Wallet's balance card) - a barely-
   * perceptible luminance step, not a saturated color gradient. */
  sapphireHero: ['#1C1C24', '#17171E'] as const,
};

/**
 * Noir glass. Borders are now a neutral hairline (not a colored tint) so a
 * card reads as "one quiet surface," never "a box with a colored outline."
 * Reserve `borderStrong` for the rare moment a boundary needs to register
 * at all (e.g. a destructive confirmation), not as the default.
 */
export const Ron1nGlass = {
  surface: 'rgba(255,255,255,0.025)',
  surfaceElevated: 'rgba(255,255,255,0.04)',
  surfaceStrong: 'rgba(255,255,255,0.06)',
  border: 'rgba(255,255,255,0.07)',
  borderStrong: 'rgba(255,255,255,0.13)',
  highlight: 'rgba(255,255,255,0.03)',
  overlay: '#07070BEF',
  modalOverlay: 'rgba(5,5,8,0.88)',
  /** Legacy alias - now the same neutral hairline as `border`, not a
   * cyan/blue tint. This one value change removes the "colored outline on
   * every box" look from nearly every screen in the app. */
  borderSky: 'rgba(255,255,255,0.07)',
  borderSkyStrong: 'rgba(255,255,255,0.13)',
} as const;

/**
 * Restrained edge illumination - intensities lowered again this pass.
 * Reserve for the single primary CTA per screen and nothing else by
 * default; most surfaces should carry no glow at all.
 */
export function ron1nGlow(
  color: string,
  intensity: 'sm' | 'md' | 'lg' = 'md',
  options: { includeElevation?: boolean } = {}
) {
  const scale = { sm: { opacity: 0.12, radius: 10, elevation: 2 }, md: { opacity: 0.18, radius: 16, elevation: 4 }, lg: { opacity: 0.24, radius: 22, elevation: 6 } }[intensity];
  const includeElevation = options.includeElevation ?? true;

  return {
    shadowColor: color,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: scale.opacity,
    shadowRadius: scale.radius,
    ...(includeElevation ? { elevation: scale.elevation } : null),
  } as const;
}

/**
 * Quiet, directional shadow for a surface that should read as physically
 * lifted (a sheet, the one hero card) without a colored glow - true black,
 * very low opacity, large soft radius. This is the primary way depth is
 * communicated now, not borders or color.
 */
export function ron1nLift(intensity: 'sm' | 'md' | 'lg' = 'md') {
  const scale = { sm: { opacity: 0.18, radius: 12, y: 4, elevation: 2 }, md: { opacity: 0.26, radius: 20, y: 8, elevation: 5 }, lg: { opacity: 0.34, radius: 32, y: 14, elevation: 9 } }[intensity];
  return {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: scale.y },
    shadowOpacity: scale.opacity,
    shadowRadius: scale.radius,
    elevation: scale.elevation,
  } as const;
}

export const Ron1nSemanticColors = {
  primaryAction: Ron1nColors.neonPurple,
  primaryActionBackground: Ron1nColors.deepPurple,
  securityApproved: Ron1nColors.neonGreen,
  securityBackground: Ron1nColors.deepGreen,
  focusRing: Ron1nColors.focus,
  warning: Ron1nColors.amber,
  danger: Ron1nColors.danger,
  information: Ron1nColors.cyan,
  attention: Ron1nColors.gold,
} as const;

/**
 * Spacing scale - generous by default. `xxxl` is new, for the breathing
 * room a hero balance or a sheet's top padding needs.
 */
export const Ron1nSpacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

/**
 * Two radius families, not a dozen one-off values: a tight family for
 * controls/pills, a generous family for cards/sheets/hero surfaces. Legacy
 * key names are kept (every screen already references them by name) but
 * now resolve into this converged rhythm.
 */
export const Ron1nRadii = {
  sm: 12,
  md: 18,
  lg: 22,
  pill: 999,
  button: 14,
  input: 14,
  card: 20,
  cardLarge: 24,
  modal: 32,
  hero: 28,
} as const;

export const Ron1nButtonHeight = 54;
export const Ron1nRowHeight = 64;
export const Ron1nScreenPadding = Ron1nSpacing.lg;

type TextStyleToken = {
  fontSize: number;
  fontWeight: '400' | '500' | '600' | '700' | '800' | '900';
  letterSpacing: number;
  lineHeight: number;
  textTransform?: 'uppercase';
};

/**
 * RON1N DISPLAY / SCREEN TITLE / SECTION TITLE / CARD TITLE / LABEL / BODY /
 * BODY SECONDARY / CAPTION / TECHNICAL. `display` is sized up for a
 * confident hero balance; uppercase-tracked labels are reserved for true
 * section dividers, not every line of copy.
 */
export const Ron1nTypography: Record<string, TextStyleToken> = {
  display: { fontSize: 46, fontWeight: '700', letterSpacing: -1.2, lineHeight: 52 },
  screenTitle: { fontSize: 22, fontWeight: '700', letterSpacing: -0.2, lineHeight: 28 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    lineHeight: 16,
    textTransform: 'uppercase',
  },
  cardTitle: { fontSize: 16, fontWeight: '600', letterSpacing: -0.1, lineHeight: 21 },
  label: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    lineHeight: 15,
    textTransform: 'uppercase',
  },
  body: { fontSize: 15, fontWeight: '400', letterSpacing: -0.1, lineHeight: 21 },
  bodySecondary: { fontSize: 13, fontWeight: '400', letterSpacing: -0.1, lineHeight: 19 },
  caption: { fontSize: 12, fontWeight: '400', letterSpacing: 0, lineHeight: 17 },
};

/** TECHNICAL / MONOSPACE - addresses, hashes, nonces, network identifiers only. */
export const Ron1nMonospace = {
  fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  fontSize: 12,
  letterSpacing: 0,
} as const;

export type Ron1nStatusTone = 'success' | 'warning' | 'danger' | 'info' | 'primary' | 'neutral';

/**
 * One status vocabulary for the whole app. Color is never the only signal -
 * every consumer must pair this with a label and/or icon, never color alone.
 */
export const Ron1nStatusTokens: Record<
  Ron1nStatusTone,
  { color: string; background: string; border: string; icon: string }
> = {
  success: {
    color: Ron1nColors.green,
    background: `${Ron1nColors.green}14`,
    border: `${Ron1nColors.green}33`,
    icon: 'checkmark-circle',
  },
  warning: {
    color: Ron1nColors.amber,
    background: `${Ron1nColors.amber}14`,
    border: `${Ron1nColors.amber}33`,
    icon: 'alert-circle',
  },
  danger: {
    color: Ron1nColors.danger,
    background: `${Ron1nColors.danger}14`,
    border: `${Ron1nColors.danger}33`,
    icon: 'close-circle',
  },
  info: {
    color: Ron1nColors.cyan,
    background: `${Ron1nColors.cyan}14`,
    border: `${Ron1nColors.cyan}33`,
    icon: 'information-circle',
  },
  primary: {
    color: Ron1nColors.neonPurple,
    background: `${Ron1nColors.neonPurple}14`,
    border: `${Ron1nColors.neonPurple}33`,
    icon: 'ellipse',
  },
  neutral: {
    color: Ron1nColors.gray,
    background: 'rgba(255,255,255,0.03)',
    border: 'rgba(255,255,255,0.08)',
    icon: 'help-circle',
  },
};
