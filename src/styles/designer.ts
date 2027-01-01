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
 *
 * The acting parts of free tiles and panels (render.ts: drawButton, drawStepper, drawKelvin,
 * drawList), the block after the canvas's:
 * - .dz-btn (a button): icon at the top, name and word at the foot, as the room panel's tiles of
 *   #89; side by side in a box at least three times as wide as it is high (a heating row). The
 *   light look is amber when on (#f5a623 border and icon, a faint amber ground); .dz-heat is the
 *   heating colours, blue off (#3d8bfd / #5aa0ff), red on (#f04438 / #ff5a4d), grey offline. They
 *   are fixed colours, not theme tokens: the colour is the reading. A node's own color and
 *   background are inline and win. .dz-dim draws the brightness as a fill from the foot
 *   (--dz-fill, render.ts), .dz-held the hold's ring and a larger word. A dimming button that
 *   fills a canvas box or a list cell at least twice as wide as high (min-aspect-ratio:2/1 on
 *   that size container, press.ts's DIM_SIDEWAYS_RATIO) fills from the inline start instead,
 *   since gestures.ts drags it sideways there.
 * - touch-action: pan-y, so a swipe over a button still scrolls the dashboard; gestures.ts stops
 *   the scroll once a hold has fired. On a panel's canvas (.dz-cv-fit), which never scrolls, none.
 * - .dz-stepper: icon, name, the temperature now, then − setpoint +, in the heating colours (red
 *   while heating). .dz-kelvin: a range input whose track is the white scale, warm to cool; its
 *   thumb is hidden while the light is off or in a colour (.dz-k-none).
 * - On a canvas a button and a stepper fill their box (a list block's cell, .dz-cv-cell, the same),
 *   their text sized from the box's height and capped, so a crowded list draws everything
 *   smaller rather than cutting it. .dz-cv-fit is a panel's canvas: its rows share the height it
 *   is given (render.ts), so the canvas and its root are 100 % high.
 * - .dz-cv-list: a list block, an even grid of cells; each cell is a size container.
 *
 * Pages and the controls a page holds (render.ts: drawMore, drawStrip), the last rules:
 * - .dz-more: a panel tile's More box, a <button> of its own after the tile's button, in the top
 *   inline-end corner of the same box (made its containing block: a size container is not one). A square min(44px, 34cqmin) of that box: 36 px or more
 *   on any box 106 px or more on its shorter side (37 px on a 108 x 110 cell), never over a third
 *   of the shorter side, so the tile keeps most of its face to press. On a canvas part its
 *   margin (render.ts) is the item's padding, so it sits on the tile's own corner. Its corner
 *   radius follows the tile's. touch-action:none: a finger on it never scrolls or zooms.
 * - .dz-has-more: a tile beside a More box; side by side (a box three times as wide as high) its
 *   name stops short of the box.
 * - .dz-hue, .dz-saturation, .dz-white, .dz-speed: the strips (a .dz-kelvin each) with their own
 *   tracks: the colour wheel laid flat, white to the light's hue (`--dz-hue`), dark to white, and
 *   dark to teal. Off, they are faded.
 * - .dz-named, .dz-cap: a named slider's caption over its top inline-start corner, white with a
 *   dark shadow so it reads on any track; pointer-events:none, so a press on it moves the slider.
 *   .dz-cap-end puts it in the inline-end corner while the thumb is in the first third. A
 *   named brightness slider runs its wrapper's full height (on a canvas its box's), so the
 *   caption lies over the slider itself.
 * - .dz-go and .dz-script have no on look; a press shows as a lighter ground while held.
 *
 * A free tile's controls in a Row, Column or Grid (.tile--free, the main card's free tile, so a
 * panel never matches; .dz-box> is a part directly in one, never a canvas box), the last block:
 * - a stepper is two lines on a grid of three columns: icon, name (cut with an ellipsis) and the
 *   temperature now, then − setpoint +, so it fits a 150 px tile; in a Row it takes the room.
 *   It is an inline-size container: 150 px wide or less its − and + are narrower and the setpoint
 *   is drawn at the text's size, so all three fit. Its content gives it no width under that
 *   containment, so it is its box's width (at least 8em, or all of a narrower box): a Column
 *   aligned start, centre or end would otherwise shrink it to its padding. In a Row it takes
 *   what is left beside the other parts, at least 6.5em (all of a narrower Row).
 * - buttons in a Row share its width (flex 1 1 0, no 4.5em floor), so two fit a 150 px tile, and
 *   a name may take two lines before it is cut, as on a panel (not in a Row on a canvas, whose
 *   box is fixed).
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
.dz-btn{appearance:none;position:relative;overflow:hidden;box-sizing:border-box;display:flex;flex-direction:column;justify-content:flex-end;align-items:flex-start;gap:.1em;min-width:4.5em;min-height:3.6em;margin:0;padding:.5em .6em;font:inherit;text-align:start;color:var(--sc-text-secondary,var(--sc-text-primary));background:var(--sc-sensor-bg);border:1px solid var(--sc-tile-border);border-radius:6px;cursor:pointer;touch-action:pan-y;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
.dz-btn>*{position:relative;pointer-events:none;max-width:100%}
.dz-btn-icon{--mdc-icon-size:1.8em;flex:none;margin-bottom:auto;color:inherit}
.dz-btn-name{font-weight:500;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dz-btn-word{line-height:1.25;font-variant-numeric:tabular-nums;white-space:nowrap}
.dz-btn.dz-on{color:var(--sc-text-primary);border-color:#f5a623;background:rgba(245,166,35,.16)}
.dz-btn.dz-on>.dz-btn-icon{color:#f5a623}
.dz-dim::before{content:'';position:absolute;inset:auto 0 0 0;height:var(--dz-fill,0%);background:rgba(245,166,35,.3);pointer-events:none}
.dz-held{box-shadow:inset 0 0 0 2px #f5a623}.dz-held>.dz-btn-word{font-size:1.6em;font-weight:500}
.dz-heat{color:var(--sc-text-primary);border-color:#3d8bfd;background:rgba(61,139,253,.18)}.dz-heat>.dz-btn-icon{color:#5aa0ff}
.dz-heat.dz-on{border-color:#f04438;background:rgba(240,68,56,.2)}.dz-heat.dz-on>.dz-btn-icon{color:#ff5a4d}
.dz-btn.dz-unavailable,.dz-stepper.dz-unavailable{cursor:default;color:var(--sc-text-muted);border-color:var(--sc-tile-border);background:var(--sc-sensor-bg)}
.dz-btn.dz-unavailable>.dz-btn-icon,.dz-stepper.dz-unavailable>.dz-btn-icon{color:inherit}
.dz-btn:focus-visible,.dz-step-btn:focus-visible,.dz-kelvin:focus-visible{outline:2px solid var(--sc-focus-ring);outline-offset:2px}
.dz-stepper{display:flex;align-items:center;gap:.5em;box-sizing:border-box;min-width:0;min-height:2.8em;padding:0 .3em 0 .6em;border:1px solid #3d8bfd;border-radius:6px}
.dz-stepper>.dz-btn-icon{margin:0}.dz-stepper>.dz-btn-name{flex:1 1 auto;min-width:0}
.dz-step-now{white-space:nowrap;font-variant-numeric:tabular-nums}
.dz-step-val{min-width:3em;text-align:center;font-weight:500;font-size:1.2em;font-variant-numeric:tabular-nums}
.dz-step-btn{appearance:none;flex:none;min-width:2.4em;min-height:2.4em;margin:0;padding:0;font:inherit;font-size:1.3em;font-weight:500;line-height:1;color:var(--sc-text-primary);background:var(--sc-tog-off-bg);border:0;border-radius:4px;cursor:pointer;touch-action:manipulation}
.dz-step-btn:disabled{cursor:default;opacity:.5}
.dz-kelvin{-webkit-appearance:none;appearance:none;flex:1 1 auto;min-width:6em;height:2.4em;margin:0;border-radius:6px;cursor:pointer;background:linear-gradient(90deg,#ff9a3c,#ffd9a8 38%,#fff 66%,#c9deff);touch-action:pan-y}
.dz-kelvin::-webkit-slider-thumb{-webkit-appearance:none;width:2em;height:2em;box-sizing:border-box;border:3px solid #fff;border-radius:4px;background:#0d0f12}
.dz-kelvin::-moz-range-thumb{width:2em;height:2em;box-sizing:border-box;border:3px solid #fff;border-radius:4px;background:#0d0f12}
.dz-k-none::-webkit-slider-thumb{opacity:0}.dz-k-none::-moz-range-thumb{opacity:0}
.dz-kelvin:disabled{cursor:default}
.dz-cv-item>.dz-btn,.dz-cv-cell>.dz-btn,.dz-cv-item>.dz-stepper,.dz-cv-cell>.dz-stepper{width:100%;height:100%;min-width:0;min-height:0}
.dz-cv-item>.dz-btn,.dz-cv-cell>.dz-btn{font-size:clamp(10px,12cqh,16px)}
.dz-cv-item>.dz-stepper,.dz-cv-cell>.dz-stepper{font-size:clamp(10px,30cqh,18px)}
.dz-cv-stepper>.dz-stepper>.dz-step-btn{min-height:0;height:80%}
@container (min-aspect-ratio:2/1){.dz-cv-item>.dz-btn.dz-dim::before,.dz-cv-cell>.dz-btn.dz-dim::before{inset-block:0;inset-inline:0 auto;width:var(--dz-fill,0%);height:auto}}
@container (min-aspect-ratio:3/1){.dz-cv-item>.dz-btn,.dz-cv-cell>.dz-btn{flex-direction:row;align-items:center;justify-content:flex-start;gap:.6em;font-size:clamp(10px,36cqh,16px)}.dz-cv-item>.dz-btn>.dz-btn-icon,.dz-cv-cell>.dz-btn>.dz-btn-icon{margin:0}.dz-cv-item>.dz-btn>.dz-btn-name,.dz-cv-cell>.dz-btn>.dz-btn-name{flex:1 1 auto;min-width:0}}
.dz-cv-kelvin>.dz-ctl{width:100%;height:100%}
.dz-cv-kelvin>.dz-ctl>.dz-kelvin{width:100%;height:100%;min-width:0;font-size:min(40cqh,20px)}
.dz-cv-list{display:grid;align-items:stretch;justify-items:stretch;gap:calc(16cqw / 12)}
.dz-cv-cell{container-type:size;min-width:0;min-height:0;display:flex;flex-direction:column}
.dz-cv-cell>*{flex:1 1 0;min-height:0}
.dz-cv-item .dz-btn:focus-visible,.dz-cv-item .dz-step-btn:focus-visible,.dz-cv-item .dz-kelvin:focus-visible{outline-offset:-2px}
.dz-root.dz-fit,.dz-cv-fit{height:100%}.dz-cv-fit>.dz-cv-grid{height:100%}
.dz-cv-fit .dz-btn,.dz-cv-fit .dz-kelvin{touch-action:none}
.dz-unit-sm{font-size:.62em;font-weight:400}
.dz-cv-fit .dz-cv-box{padding-block:0}
.dz-cv-fit .dz-cv-box .dz-text,.dz-cv-fit .dz-cv-box .dz-value,.dz-cv-fit .dz-cv-box .dz-badge{font-size:min(17px,50cqh);line-height:1.2;white-space:nowrap}
.dz-cv-fit .dz-cv-box .dz-text{overflow:hidden;text-overflow:ellipsis}.dz-cv-fit .dz-cv-box .dz-value{flex:none}
.dz-cv-fit .dz-cv-box .dz-xs{font-size:min(12px,35cqh)}.dz-cv-fit .dz-cv-box .dz-s{font-size:min(14px,41cqh)}.dz-cv-fit .dz-cv-box .dz-m{font-size:min(17px,50cqh)}
.dz-cv-fit .dz-cv-box .dz-l{font-size:min(22px,66cqh)}.dz-cv-fit .dz-cv-box .dz-xl{font-size:min(26px,78cqh)}
.dz-cv-fit .dz-cv-item>.dz-btn,.dz-cv-fit .dz-cv-cell>.dz-btn{font-size:clamp(12px,19cqh,16px);padding:.4em .5em}
.dz-cv-fit .dz-btn-name{white-space:normal;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;line-height:1.15}
@container (max-height:125px){.dz-cv-fit .dz-cv-cell>.dz-btn>.dz-btn-icon,.dz-cv-fit .dz-cv-item>.dz-btn>.dz-btn-icon{--mdc-icon-size:1.5em}}
@container (min-aspect-ratio:3/1){.dz-cv-fit .dz-cv-item>.dz-btn,.dz-cv-fit .dz-cv-cell>.dz-btn{font-size:clamp(12px,36cqh,16px)}}
.dz-cv-fit .dz-cv-stepper>.dz-stepper>.dz-step-btn{height:100%}
.dz-cv-fit .dz-cv-item>.dz-stepper{font-size:clamp(12px,32cqh,18px)}
.dz-cv-fit .dz-cv-item>.dz-btn.dz-scene,.dz-cv-fit .dz-cv-cell>.dz-btn.dz-scene{flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:.15em;font-size:clamp(13px,26cqh,16px);padding:.3em .4em}
.dz-cv-fit .dz-btn.dz-scene>.dz-btn-icon{margin:0;color:#f5a623;--mdc-icon-size:min(max(22px,1.5em),45cqh)}
.dz-cv-fit .dz-btn.dz-scene>.dz-btn-name{white-space:nowrap;display:block;overflow:hidden;text-overflow:ellipsis;flex:none}
.dz-cv-item:has(>.dz-more),.dz-cv-cell:has(>.dz-more){position:relative}
.dz-more{appearance:none;position:absolute;top:0;inset-inline-end:0;z-index:1;box-sizing:border-box;width:min(44px,34cqmin);height:min(44px,34cqmin);display:flex;align-items:center;justify-content:center;margin:0;padding:0;font:inherit;color:var(--sc-text-primary);background:rgba(13,15,18,.55);border:1px solid var(--sc-tile-border);border-start-end-radius:6px;border-end-start-radius:6px;cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
.dz-more>ha-icon{--mdc-icon-size:min(26px,24cqmin);pointer-events:none}
.dz-more:focus-visible{outline:2px solid var(--sc-focus-ring);outline-offset:-2px}
@container (min-aspect-ratio:3/1){.dz-has-more{padding-inline-end:calc(min(44px,34cqmin) + .3em)}}
.dz-kelvin.dz-hue{background:linear-gradient(90deg,#f00,#ff0 17%,#0f0 33%,#0ff 50%,#00f 67%,#f0f 83%,#f00)}
.dz-kelvin.dz-saturation{background:linear-gradient(90deg,#fff,hsl(var(--dz-hue,0) 100% 50%))}
.dz-kelvin.dz-white{background:linear-gradient(90deg,#2a2d33,#fff)}
.dz-kelvin.dz-speed{background:linear-gradient(90deg,#2a2d33,#38d9c0)}
.dz-hue:disabled,.dz-saturation:disabled,.dz-white:disabled,.dz-speed:disabled{opacity:.4}
.dz-named{position:relative}
.dz-named>.dz-slider:not(.dz-vert):not(.dz-th){align-self:stretch;height:auto}
.dz-cv-slider:not(.dz-cv-vert)>.dz-ctl.dz-named{height:100%}
.dz-cap{position:absolute;top:.25em;inset-inline-start:.6em;max-width:calc(100% - 1.2em);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;pointer-events:none;user-select:none;-webkit-user-select:none;font-size:clamp(10px,30cqh,14px);font-weight:500;line-height:1.2;color:#fff;text-shadow:0 0 2px #000,0 1px 3px rgba(0,0,0,.85)}
.dz-cap.dz-cap-end{inset-inline-start:auto;inset-inline-end:.6em}
.dz-btn.dz-go:active,.dz-btn.dz-script:active{background:rgba(232,236,239,.14)}
.tile--free .dz-box>.dz-stepper{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:.3em .5em;padding:.4em .5em;container-type:inline-size;width:100%;min-width:min(100%,8em)}
@container (max-width:150px){.tile--free .dz-box>.dz-stepper>.dz-step-btn{min-width:1.5em}.tile--free .dz-box>.dz-stepper>.dz-step-val{font-size:1em}}
.tile--free .dz-box>.dz-stepper>.dz-btn-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tile--free .dz-box>.dz-stepper>.dz-step-now{justify-self:end}
.tile--free .dz-box>.dz-stepper>.dz-step-val{min-width:0}
.tile--free .dz-row>.dz-stepper{flex:1 1 auto;width:auto;min-width:min(100%,6.5em)}
.tile--free .dz-row>.dz-btn{flex:1 1 0;min-width:0}
.tile--free .dz-row:not(.dz-canvas .dz-row)>.dz-btn>.dz-btn-name{white-space:normal;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-height:1.15}
`;
