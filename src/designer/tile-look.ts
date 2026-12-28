/**
 * A design's `tile` block as the tile element's inline style, and how many grid
 * cells the tile takes.
 *
 * No DOM of its own, no `hass`, nothing from the card — but it takes `colorValue`
 * from `render.ts`, which imports Lit, so importing this module brings Lit with
 * it. The card merges `style` into a
 * copy of the tile's own style object (after the theme, so the design wins for its
 * tile) and adds `tile-span-N` for a span above 1. Colours go through
 * `colorValue` (a token's variable, or a hex colour checked again and
 * lower-cased) and every number is clamped again here, so a design that skipped
 * the validator still writes nothing else. Only custom properties, `padding` and
 * `min-height` are written: the offline dimming, the focus ring and the tile's
 * handlers are classes and attributes this never touches.
 */
import type { DesignTile } from '../types';
import { colorValue } from './render';
import { MAX_TILE_SPAN, TILE_NUMBERS } from './validate';

const HEX6 = /^#[0-9a-f]{6}$/;

/** A finite number clamped into the field's range, or undefined. */
function clamped(v: unknown, [lo, hi]: [number, number]): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined;
}

/**
 * `columns` is the column count of the grid the tile is drawn in (the Container
 * cascade, room → view → card); the span never exceeds it. Pass 1 where span
 * means nothing (the Favourites strip).
 */
export function tileLook(tile: DesignTile | undefined, columns: number): { style: Record<string, string>; span: number } {
  const style: Record<string, string> = {};
  if (!tile || typeof tile !== 'object') return { style, span: 1 };
  const bg = colorValue(tile.background);
  if (bg) style['--sc-tile-bg'] = bg;
  const accent = colorValue(tile.accent);
  if (accent) {
    // The `accent` token is var(--sc-accent): written to --sc-accent it would name
    // itself, which CSS treats as no value at all. It is the theme's accent anyway.
    if (tile.accent !== 'accent') style['--sc-accent'] = accent;
    style['--sc-graph-line'] = accent;
    if (HEX6.test(accent)) style['--sc-accent-glow'] = `${accent}59`;
  }
  const radius = clamped(tile.radius, TILE_NUMBERS.radius);
  if (radius !== undefined) style['--tile-radius'] = `${radius}px`;
  const padding = clamped(tile.padding, TILE_NUMBERS.padding);
  if (padding !== undefined) style['padding'] = `${padding}px`;
  const minH = clamped(tile.min_height, TILE_NUMBERS.min_height);
  if (minH !== undefined) style['min-height'] = `${minH}px`;
  const want = clamped(tile.span, [1, MAX_TILE_SPAN]);
  const cols = Number.isFinite(columns) ? Math.max(1, Math.floor(columns)) : 1;
  return { style, span: want === undefined ? 1 : Math.min(Math.round(want), cols) };
}
