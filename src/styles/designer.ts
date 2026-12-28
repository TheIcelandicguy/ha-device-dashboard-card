import { css } from 'lit';

/*
 * Designed tiles (src/designer/render.ts). Every class is `dz-` prefixed.
 *
 * DesignToken → the card's own palette variable (src/styles/main.ts):
 *   accent  → var(--sc-accent)
 *   text    → var(--sc-text-primary)
 *   muted   → var(--sc-text-muted)
 *   surface → var(--sc-sensor-bg)       (the sensor-chip fill)
 *   warn    → var(--sc-offline-dot)     (what the Needs attention block and offline dots use)
 *   ok      → var(--sc-online-color)    (the online dot / badge)
 * The mapping itself lives in render.ts (TOKEN_VAR); keep the two in step.
 * A custom `#hex` colour skips the table: render.ts (colorValue) checks it again
 * and writes it as it is.
 *
 * Toggle shapes (`dz-t-button`, `dz-t-pill`) are sized in em, so `style.size`
 * scales them, and keep the toggle's focus ring, disabled look and `.dz-ctl`: the
 * button is round, outlined when off and filled when on, with its power glyph drawn
 * by ::before / ::after; the pill holds the On / Off word. Slider thickness
 * (`dz-th` + `dz-th-s|m|l`) sets the track (`--dz-tt`, 4 / 8 / 14 px) and the thumb
 * (`--dz-tb`) for WebKit and Firefox, in logical sizes so a vertical slider takes
 * them too, and fills to `--dz-f`, which render.ts computes. The rules below these
 * are written compact.
 *
 * Notes on rules below (kept here, out of the literal, which ships unminified):
 * - .dz-value-icon: inside a value, before its number; one line high, in the value's own colour.
 * - .dz-grid > .dz-badge: a grid item stretches to its cell; a Label keeps its text's width instead.
 * - Bar, toggle and slider draw their fill in currentColor, which defaults to the accent: a
 *   node's (or a matching state's) color reaches the fill that way.
 * - .dz-ctl: a finger-sized target on a 4-inch wall panel: the wrapper, not the control, is at
 *   least 40px each way. Only designed tiles have .dz-ctl.
 * - .dz-slider.dz-vert: slider-vertical first, for engines that predate writing-mode on a range input.
 * - .dz-info-warn / .dz-info-clear: a house info part with alert, amber above zero and teal at zero,
 *   the glance view's fixed colours. --hdd-glance-warn / --hdd-glance-clear are the same overrides
 *   the glance view reads (on .glance only), so they are named here with the same fallbacks. A
 *   node's own color is inline and wins over them.
 *
 * The canvas (render.ts, drawCanvas), the last block below:
 * - .dz-canvas is an inline-size container, so .dz-cv-grid's rows can be 100cqw / 12 tall: square
 *   cells. A container cannot size its own rows from itself, hence two elements. The canvas's
 *   padding is on .dz-canvas, so the cells are inside it.
 * - .dz-cv-item is one part's box, placed by grid-column / grid-row, and a size container of its
 *   own: what is inside reads its width and height as cqw / cqh. Its padding, 8cqw / 12, is 8 % of
 *   a cell (cqw there is the canvas's), so neighbours do not touch.
 * - Text, a value and a Label: one line at 60 % of the box's height, never under 10 px; the
 *   Size setting's classes lose to it. Longer text is cut with an ellipsis; text taller than a
 *   very short box is cut too.
 * - An icon is the smaller of the box's width and height. A switch is as tall as the box at its
 *   own 2.4 : 1.3 ratio, or narrower boxes make it smaller so it fits; a button (2.2 : 2.2) and
 *   a pill (3.2 : 1.7, at least) the same. A bar fills the box. A slider is the box's width
 *   (its height when vertical); its Thickness still sets the track.
 * - .dz-ctl drops its 40px minimum for a part placed straight on the canvas: the box decides.
 *   It stops pointer events, so it is only as big as what it holds: a switch's own size, centred,
 *   so a tap on the rest of a wide box is a tile tap; a slider's full length (dz-cv-vert: height).
 *   Inside a row, column or grid on a canvas everything is drawn as anywhere else.
 * - .dz-cv-box (a row, column or grid) and .dz-cv-each (a Per channel block) fill the box and
 *   clip what does not fit. A Per channel block's repeats share its height equally.
 * - Focus rings inside a canvas are drawn inside the control (outline-offset:-2px), so no clip
 *   cuts them; overflow-clip-margin is not something every engine has.
 */
export const designerStyles = css`
.dz-root { display:flex; flex-direction:column; min-width:0; width:100%; box-sizing:border-box; color:var(--sc-text-primary); }
.dz-box { display:flex; min-width:0; box-sizing:border-box; }
.dz-row { flex-direction:row; align-items:center; }
.dz-column { flex-direction:column; }
.dz-grid { display:grid; align-items:center; }
.dz-a-start { align-items:flex-start; } .dz-a-center { align-items:center; }
.dz-a-end { align-items:flex-end; } .dz-a-stretch { align-items:stretch; }
.dz-j-start { justify-content:flex-start; } .dz-j-center { justify-content:center; }
.dz-j-end { justify-content:flex-end; } .dz-j-between { justify-content:space-between; }
.dz-xs { font-size:.72em; --mdc-icon-size:.72em; } .dz-s { font-size:.85em; --mdc-icon-size:.85em; }
.dz-m { font-size:1em; --mdc-icon-size:1em; } .dz-l { font-size:1.3em; --mdc-icon-size:1.3em; }
.dz-xl { font-size:1.8em; --mdc-icon-size:1.8em; }
.dz-w-normal { font-weight:400; } .dz-w-medium { font-weight:500; } .dz-w-bold { font-weight:700; }
.dz-text, .dz-value { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dz-value { font-variant-numeric:tabular-nums; color:var(--sc-text-value); }
.dz-icon { --mdc-icon-size:1.25em; color:var(--sc-accent); flex:none; }
.dz-value-icon { --mdc-icon-size:1.1em; color:inherit; display:inline-block; vertical-align:-.2em; margin-right:.25em; }
.dz-badge { display:inline-block; padding:.1em .6em; border-radius:999px; font-size:.8em;
  background:var(--sc-sensor-bg); border:1px solid var(--sc-tile-border); white-space:nowrap; }
.dz-grid > .dz-badge { justify-self:start; }
.dz-spacer { flex:1 1 0; min-width:0; min-height:0; }
.dz-unavailable { opacity:.45; }
.dz-info-warn { color:var(--hdd-glance-warn,#f5a623); } .dz-info-clear { color:var(--hdd-glance-clear,#38d9c0); }
.dz-bar { position:relative; flex:1 1 auto; min-width:2em; height:.5em; border-radius:999px; overflow:hidden;
  background:var(--sc-tog-off-bg); color:var(--sc-accent); }
.dz-bar-fill { height:100%; border-radius:inherit; background:currentColor; transition:width .2s, height .2s; }
.dz-bar.dz-vert { width:.5em; min-width:0; max-width:.5em; height:6em; flex:none; display:flex; flex-direction:column; justify-content:flex-end; }
.dz-bar.dz-vert .dz-bar-fill { width:100%; }
.dz-ctl { display:inline-flex; align-items:center; justify-content:center; min-width:40px; min-height:40px; }
.dz-toggle { appearance:none; position:relative; width:2.4em; height:1.3em; padding:0; border-radius:999px; cursor:pointer;
  background:var(--sc-tog-off-bg); border:1px solid var(--sc-tog-off-border); flex:none; transition:background .15s;
  color:var(--sc-accent); }
.dz-toggle::after { content:''; position:absolute; top:.12em; left:.12em; width:.9em; height:.9em; border-radius:50%;
  background:var(--sc-text-primary); transition:transform .15s; }
.dz-toggle.dz-on { background:currentColor; border-color:currentColor; }
.dz-toggle.dz-on::after { transform:translateX(1.1em); }
.dz-toggle:focus-visible, .dz-slider:focus-visible { outline:2px solid var(--sc-focus-ring); outline-offset:2px; }
.dz-toggle:disabled, .dz-slider:disabled { cursor:default; }
.dz-slider { color:var(--sc-accent); accent-color:currentColor; flex:1 1 auto; min-width:4em; margin:0; cursor:pointer; }
.dz-slider.dz-vert { -webkit-appearance:slider-vertical; writing-mode:vertical-lr; direction:rtl; flex:none; width:1.6em;
  min-width:0; height:7em; touch-action:none; }
.dz-toggle.dz-t-button{width:2.2em;height:2.2em;border:2px solid currentColor;box-sizing:border-box}
.dz-t-button:not(.dz-on){background:none}
.dz-t-button::before,.dz-toggle.dz-t-button::after{content:'';position:absolute;left:50%;transform:translate(-50%,-50%);box-sizing:border-box}
.dz-t-button::before{top:38%;width:.13em;height:.5em;background:var(--sc-text-primary);z-index:1}
.dz-toggle.dz-t-button::after{top:55%;width:.85em;height:.85em;background:none;border:.13em solid var(--sc-text-primary);border-top-color:transparent}
.dz-toggle.dz-t-pill{width:auto;min-width:3.2em;height:1.7em;padding:0 .7em;font-family:inherit;line-height:1;-webkit-text-fill-color:var(--sc-text-primary)}
.dz-t-pill::after{display:none}
.dz-th-s{--dz-tt:4px;--dz-tb:12px}.dz-th-m{--dz-tt:8px;--dz-tb:18px}.dz-th-l{--dz-tt:14px;--dz-tb:24px}
.dz-slider.dz-th{-webkit-appearance:none;appearance:none;background:none;block-size:var(--dz-tb);--dz-d:right;--dz-g:linear-gradient(to var(--dz-d),currentColor var(--dz-f),var(--sc-tog-off-bg) 0)}
.dz-th.dz-vert{--dz-d:top}
.dz-th::-webkit-slider-runnable-track{block-size:var(--dz-tt);border-radius:9em;background:var(--dz-g)}
.dz-th::-moz-range-track{block-size:var(--dz-tt);border-radius:9em;background:var(--dz-g)}
.dz-th::-webkit-slider-thumb{-webkit-appearance:none;width:var(--dz-tb);height:var(--dz-tb);border:0;border-radius:50%;background:currentColor;margin-block-start:calc((var(--dz-tt) - var(--dz-tb))/2)}
.dz-th::-moz-range-thumb{width:var(--dz-tb);height:var(--dz-tb);border:0;border-radius:50%;background:currentColor}
.dz-error-name { font-weight:600; color:var(--sc-text-primary); margin-bottom:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dz-error { padding:8px; font-size:.8em; color:var(--sc-offline-dot); border:1px solid var(--sc-offline-dot);
  border-radius:8px; overflow-wrap:anywhere; }
.dz-canvas{container-type:inline-size;width:100%;min-width:0;box-sizing:border-box}
.dz-cv-grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:0}
.dz-cv-item{container-type:size;min-width:0;min-height:0;box-sizing:border-box;padding:calc(8cqw / 12);display:flex;align-items:center;justify-content:flex-start}
.dz-cv-text,.dz-cv-value,.dz-cv-badge{overflow:hidden}
.dz-cv-item>.dz-text,.dz-cv-item>.dz-value,.dz-cv-item>.dz-badge{font-size:max(10px,60cqh);line-height:1.2;max-width:100%}
.dz-cv-item>.dz-text,.dz-cv-item>.dz-value{width:100%}
.dz-cv-item>.dz-badge{line-height:1;padding:.1em .35em;overflow:hidden;text-overflow:ellipsis;box-sizing:border-box}
.dz-cv-icon,.dz-cv-toggle,.dz-cv-slider{justify-content:center}
.dz-cv-item>.dz-icon{display:flex;width:min(100cqw,100cqh);height:min(100cqw,100cqh);--mdc-icon-size:min(100cqw,100cqh)}
.dz-cv-item>.dz-ctl{min-width:0;min-height:0;max-width:100%;max-height:100%}
.dz-cv-slider>.dz-ctl{width:100%}
.dz-cv-slider.dz-cv-vert>.dz-ctl{width:auto;height:100%}
.dz-cv-item>.dz-ctl>.dz-toggle{font-size:min(100cqh / 1.3,100cqw / 2.4)}
.dz-cv-item>.dz-ctl>.dz-toggle.dz-t-button{font-size:min(100cqh / 2.2,100cqw / 2.2)}
.dz-cv-item>.dz-ctl>.dz-toggle.dz-t-pill{font-size:min(100cqh / 1.7,100cqw / 3.2);max-width:100%}
.dz-cv-item>.dz-bar{width:100%;height:100%;min-width:0;max-width:none;flex:none}
.dz-cv-item>.dz-ctl>.dz-slider{width:100%;min-width:0;flex:none}
.dz-cv-item>.dz-ctl>.dz-slider.dz-vert{width:1.6em;height:100%}
.dz-cv-box,.dz-cv-each{align-items:stretch;overflow:clip;overflow-clip-margin:4px}
.dz-cv-box>.dz-box{flex:1 1 0;min-width:0}
.dz-cv-each{flex-direction:column}
.dz-cv-each>.dz-box{flex:1 1 0;min-height:0;overflow:clip;overflow-clip-margin:4px}
.dz-cv-item .dz-toggle:focus-visible,.dz-cv-item .dz-slider:focus-visible{outline-offset:-2px}
`;
