/**
 * The tile designer's colour control, as pure functions: which theme colours
 * it offers, what a typed colour becomes, which parts take a Colour or a
 * Background, and the theme's real colours for the swatches.
 *
 * A colour in a design is a theme token or `#rgb` / `#rrggbb` / `#rrggbbaa` —
 * the validator's `HEX_COLOR`, used here too, so the field cannot accept what
 * the card would refuse. Anything else is refused with one reason and writes
 * nothing.
 *
 * Pure: no DOM, no Lit. May import pure modules only.
 */
import type { DesignColor, DesignNode, DesignToken } from '../types';
import { HEX_COLOR } from '../designer/validate';

/** The six theme colours, in the order the swatches show them. */
export const COLOUR_TOKENS: ReadonlyArray<{ value: DesignToken; label: string }> = [
  { value: 'accent', label: 'Accent' }, { value: 'text', label: 'Text' }, { value: 'muted', label: 'Muted' },
  { value: 'surface', label: 'Surface' }, { value: 'warn', label: 'Warning' }, { value: 'ok', label: 'OK' },
];

/** The card's palette variable each token is drawn with — `render.ts`'s
 *  `TOKEN_VAR` without the `var()`; a test keeps the two in step. */
export const TOKEN_PROPERTY: Readonly<Record<DesignToken, string>> = {
  accent: '--sc-accent', text: '--sc-text-primary', muted: '--sc-text-muted',
  surface: '--sc-sensor-bg', warn: '--sc-offline-dot', ok: '--sc-online-color',
};

export const COLOUR_REASON = 'Use a theme colour or a hex colour such as #38d9c0.';

const isToken = (v: unknown): v is DesignToken => COLOUR_TOKENS.some(t => t.value === v);

/**
 * What a typed colour becomes. Trimmed; empty is the theme default (undefined);
 * a token name is the token; a hex with or without `#` is lower-cased and
 * written with `#`. Anything else — a half-typed hex, `rgb()`, a colour name —
 * is refused with the reason.
 */
export function parseColour(raw: string):
  { ok: true; value: DesignColor | undefined } | { ok: false; reason: string } {
  const s = String(raw ?? '').trim();
  if (s === '') return { ok: true, value: undefined };
  if (isToken(s)) return { ok: true, value: s };
  const hex = (s.startsWith('#') ? s : `#${s}`).toLowerCase();
  if (HEX_COLOR.test(hex)) return { ok: true, value: hex as DesignColor };
  return { ok: false, reason: COLOUR_REASON };
}

/** Unset (the theme's own), a theme token, or a custom hex colour. */
export function colourKind(v: DesignColor | undefined): 'default' | 'token' | 'custom' {
  if (v === undefined) return 'default';
  return isToken(v) ? 'token' : 'custom';
}

const COLOUR_ON = new Set(['text', 'value', 'icon', 'badge', 'bar', 'toggle', 'slider']);
const BACKGROUND_ON = new Set(['row', 'column', 'grid', 'each', 'badge']);

/** Which colour settings a part has: Colour on what draws text or a fill,
 *  Background on the containers and a Label — but not on the tile's own column
 *  (`path` 'root'): the tile's Background (`tile.background`, in the Tile
 *  settings) is the one the designer offers there. A root background written in
 *  YAML is kept; it is just not offered. */
export function colourTargets(node: Pick<DesignNode, 'type'> | undefined, path?: string): { color: boolean; background: boolean } {
  const t = node?.type ?? '';
  return { color: COLOUR_ON.has(t), background: BACKGROUND_ON.has(t) && path !== 'root' };
}

/** Each token's colour as the card draws it, read through `read` (a computed
 *  style's `getPropertyValue`). A variable the card leaves empty is left out. */
export function themeColours(read: (property: string) => string): Partial<Record<DesignToken, string>> {
  const out: Partial<Record<DesignToken, string>> = {};
  for (const t of COLOUR_TOKENS) {
    const v = String(read(TOKEN_PROPERTY[t.value]) ?? '').trim();
    if (v) out[t.value] = v;
  }
  return out;
}

/** The native colour picker's value for a custom colour: `#rrggbb` (it has no
 *  alpha, and no `#rgb`). Undefined for a token or unset. */
export function pickerHex(v: DesignColor | undefined): string | undefined {
  if (colourKind(v) !== 'custom' || !HEX_COLOR.test(v as string)) return undefined;
  const h = (v as string).slice(1).toLowerCase();
  return h.length === 3 ? `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}` : `#${h.slice(0, 6)}`;
}
