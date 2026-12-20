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
.dz-text, .dz-value { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dz-value { font-variant-numeric:tabular-nums; color:var(--sc-text-value); }
.dz-icon { --mdc-icon-size:1.25em; color:var(--sc-accent); flex:none; }
.dz-badge { display:inline-block; padding:.1em .6em; border-radius:999px; font-size:.8em;
  background:var(--sc-sensor-bg); border:1px solid var(--sc-tile-border); white-space:nowrap; }
.dz-spacer { flex:1 1 0; min-width:0; min-height:0; }
.dz-unavailable { opacity:.45; }
.dz-bar { position:relative; flex:1 1 auto; min-width:2em; height:.5em; border-radius:999px; overflow:hidden;
  background:var(--sc-tog-off-bg); }
.dz-bar-fill { height:100%; border-radius:inherit; background:var(--sc-accent); transition:width .2s, height .2s; }
.dz-bar.dz-vert { width:.5em; min-width:0; height:6em; flex:none; display:flex; flex-direction:column; justify-content:flex-end; }
.dz-bar.dz-vert .dz-bar-fill { width:100%; }
.dz-ctl { display:inline-flex; align-items:center; min-width:0; }
.dz-toggle { appearance:none; position:relative; width:2.4em; height:1.3em; padding:0; border-radius:999px; cursor:pointer;
  background:var(--sc-tog-off-bg); border:1px solid var(--sc-tog-off-border); flex:none; transition:background .15s; }
.dz-toggle::after { content:''; position:absolute; top:.12em; left:.12em; width:.9em; height:.9em; border-radius:50%;
  background:var(--sc-text-primary); transition:transform .15s; }
.dz-toggle.dz-on { background:var(--sc-accent); border-color:var(--sc-accent); }
.dz-toggle.dz-on::after { transform:translateX(1.1em); }
.dz-toggle:focus-visible, .dz-slider:focus-visible { outline:2px solid var(--sc-focus-ring); outline-offset:2px; }
.dz-toggle:disabled, .dz-slider:disabled { cursor:default; }
.dz-slider { accent-color:var(--sc-accent); flex:1 1 auto; min-width:4em; margin:0; cursor:pointer; }
.dz-slider.dz-vert { writing-mode:vertical-lr; direction:rtl; flex:none; width:1.6em; min-width:0; height:7em; touch-action:none; }
.dz-error { padding:8px; font-size:.8em; color:var(--sc-offline-dot); border:1px solid var(--sc-offline-dot);
  border-radius:8px; overflow-wrap:anywhere; }
`;
