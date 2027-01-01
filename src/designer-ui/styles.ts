/**
 * The tile designer's look: the editor's dark surfaces (the same `--bg` / `--s1`
 * … tokens as the editor's `.shell`), teal for what is live and normal, amber
 * for what needs attention, DM Mono for ids and counts, small radii, dense.
 *
 * The overlay sits on `document.body`, outside the card, so the card's `--sc-*`
 * variables are not inherited here. Each token reads a `--hdd-dz-*` variable
 * first, so a page can restyle the designer, and falls back to the editor's
 * fixed colours. No font is fetched: DM Sans / DM Mono are the card's bundled
 * faces when present, else the system's.
 */
import { css } from 'lit';

/**
 * The controls every designer element shares — buttons, fields, chips, notes,
 * focus rings — over the tokens `designerStyles` sets on the dialog (custom
 * properties inherit into the workbench's own shadow roots).
 */
export const controlStyles = css`
  *, *::before, *::after { box-sizing: border-box; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; margin: -1px; }
  .grow { flex: 1; }
  .id { font-family: var(--mono); font-size: 11px; color: var(--t2); }
  button, input, select { font: inherit; color: inherit; }
  button {
    font-size: 12px; cursor: pointer; white-space: nowrap;
    background: var(--s3); border: 1px solid var(--border2); border-radius: 4px; padding: 5px 10px;
  }
  button:hover:not(:disabled) { background: #2e2e3a; }
  button:disabled { opacity: 0.45; cursor: default; }
  button.primary { background: var(--tealbg); border-color: rgba(45, 212, 191, 0.45); color: var(--teal); }
  button.primary:hover:not(:disabled) { background: rgba(45, 212, 191, 0.2); }
  button.danger { color: var(--red); }
  button.quiet { background: none; border-color: transparent; color: var(--t2); }
  button.quiet:hover:not(:disabled) { color: var(--text); background: var(--s2); }
  :is(button, input, select, [tabindex]):focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
  input[type='text'], input[type='search'] {
    background: var(--bg); border: 1px solid var(--border2); border-radius: 4px; padding: 5px 8px;
    font-size: 13px; min-width: 0;
  }
  .chip {
    display: inline-flex; align-items: center; gap: 4px; font-size: 11px; line-height: 1;
    padding: 4px 7px; border-radius: 3px; border: 1px solid var(--border2); color: var(--t2);
    font-family: var(--mono); letter-spacing: 0.02em; white-space: nowrap;
  }
  .chip.live { color: var(--teal); border-color: rgba(45, 212, 191, 0.4); background: var(--tealbg); }
  .chip.warn { color: var(--amber); border-color: rgba(251, 191, 36, 0.4); background: var(--amberbg); }

  .note { margin: 0; color: var(--t2); font-size: 12px; }
  .note.warn { color: var(--amber); }
  /* A panel's pages, on the workbench and in Preview: the page shown is pressed. */
  .page-strip { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin: 0 0 8px; }
  .page-strip .page-btn[aria-pressed='true'] { background: var(--tealbg); border-color: rgba(45, 212, 191, 0.45); color: var(--teal); }
  .page-strip .page-add { background: none; border-style: dashed; color: var(--t2); }
  :host([narrow]) .page-strip button { min-height: 40px; }
  /* A panel hidden by the phone layout's tabs stays hidden whatever its display. */
  [hidden] { display: none !important; }
`;

export const designerStyles = css`
  :host { display: contents; }
  dialog {
    --bg: var(--hdd-dz-bg, #0f0f12);
    --s1: var(--hdd-dz-s1, #17171c);
    --s2: var(--hdd-dz-s2, #1e1e26);
    --s3: var(--hdd-dz-s3, #25252f);
    --border: var(--hdd-dz-border, rgba(255, 255, 255, 0.07));
    --border2: var(--hdd-dz-border2, rgba(255, 255, 255, 0.12));
    --text: var(--hdd-dz-text, #e2e2e8);
    --t2: var(--hdd-dz-t2, #888896);
    --t3: var(--hdd-dz-t3, #555560);
    --teal: var(--hdd-dz-teal, #2dd4bf);
    --tealbg: rgba(45, 212, 191, 0.12);
    --amber: var(--hdd-dz-amber, #fbbf24);
    --amberbg: rgba(251, 191, 36, 0.12);
    --red: var(--hdd-dz-red, #f87171);
    --focus: var(--hdd-dz-focus, #2dd4bf);
    --mono: 'DM Mono', ui-monospace, 'SFMono-Regular', Consolas, monospace;
    /* A phone app that draws the page under its status bar, notch and home
       indicator reports them as safe-area insets (0 everywhere else). Read once
       here, so every rule below names one property, and a check can set them. */
    --dz-safe-top: env(safe-area-inset-top, 0px);
    --dz-safe-right: env(safe-area-inset-right, 0px);
    --dz-safe-bottom: env(safe-area-inset-bottom, 0px);
    --dz-safe-left: env(safe-area-inset-left, 0px);
    /* What stays clear at the bottom of the phone layout, open or collapsed:
       the inset + 8 px where the device reports one, else 72 px — an Android app
       drawn under the three-button navigation bar reports none. One expression:
       inset 0 gives max(8, 72) = 72; 34 (an iPhone) gives max(42, -30) = 42; any
       inset from 16 px up gives the inset + 8. */
    --dz-bottom-reserve: max(calc(var(--dz-safe-bottom) + 8px), calc(72px - var(--dz-safe-bottom) * 3));
    position: fixed; inset: 0;
    width: 100vw; height: 100vh; height: 100dvh; max-width: none; max-height: none;
    margin: 0; border: 0; box-sizing: border-box;
    /* Every view sits inside the safe area at the top and sides; the bottom is
       each view's own (main below, the phone layout's reserve). The strip above
       the top bar takes the bar's colour. With no insets all of it is 0. */
    padding: var(--dz-safe-top) var(--dz-safe-right) 0 var(--dz-safe-left);
    background: linear-gradient(var(--s1), var(--s1)) top / 100% var(--dz-safe-top) no-repeat, var(--bg);
    color: var(--text);
    font-family: 'DM Sans', system-ui, sans-serif; font-size: 13px;
    display: flex; flex-direction: column;
  }
  dialog:not([open]) { display: none; }
  dialog::backdrop { background: rgba(0, 0, 0, 0.6); }
  .frame { flex: 1; display: flex; flex-direction: column; min-height: 0; position: relative; }

  /* ── bars ── */
  header {
    display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
    padding: 8px 12px; border-bottom: 1px solid var(--border2); background: var(--s1);
    min-height: 48px;
  }
  h2 { margin: 0; font-size: 14px; font-weight: 600; letter-spacing: 0.02em; }
  .sep { width: 1px; align-self: stretch; background: var(--border2); margin: 2px 2px; }

  .name-input { width: 170px; font-weight: 600; }

  /* ── body ── */
  /* The bottom clears a home indicator: the inset + 8 px, at least 16. */
  main { flex: 1; overflow: auto; padding: 16px 16px max(16px, calc(var(--dz-safe-bottom) + 8px)); min-height: 0; }
  /* Wide, the panes end at the inset; the phone layout keeps its own reserve. */
  main.edit { padding: 0 0 var(--dz-safe-bottom); display: flex; flex-direction: column; }
  dialog.narrow main.edit { padding-bottom: 0; }
  section + section { margin-top: 20px; }
  h3 {
    margin: 0 0 6px; font-size: 11px; font-weight: 600; text-transform: uppercase;
    letter-spacing: 0.08em; color: var(--t2);
  }
  .list { list-style: none; margin: 0; padding: 0; border: 1px solid var(--border); border-radius: 4px; max-width: 760px; }
  /* A row wraps rather than grow past the list: what it is (name, chips,
     kinds), then its buttons as one group, pushed to the end of their line. */
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 6px 10px; border-top: 1px solid var(--border); }
  .row:first-child { border-top: 0; }
  .row:hover { background: var(--s1); }
  .row .what { flex: 1 1 auto; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
  .row .acts { flex: 0 0 auto; margin-left: auto; display: flex; gap: 8px; }
  .row .nm { font-weight: 600; min-width: 0; overflow-wrap: anywhere; }
  .row .kinds, .row .where { color: var(--t2); font-size: 12px; }
  .list-note { margin: -2px 0 8px; max-width: 760px; }
  .empty { padding: 10px; color: var(--t2); font-size: 12px; }
  .list-actions { margin: 0 0 16px; display: flex; gap: 8px; }

  /* ── new design ── */
  form.new { max-width: 760px; display: flex; flex-direction: column; gap: 14px; }
  fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
  legend, .lbl { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--t2); padding: 0; margin-bottom: 6px; }
  label.lbl { display: block; }
  .pills { display: flex; flex-wrap: wrap; gap: 6px; }
  .pill { border-radius: 3px; padding: 4px 10px; }
  .pill[aria-pressed='true'] { background: var(--tealbg); border-color: rgba(45, 212, 191, 0.5); color: var(--teal); }
  .radio { display: inline-flex; align-items: center; gap: 6px; margin-right: 16px; font-size: 13px; cursor: pointer; }
  .radio input { accent-color: var(--teal); }
  /* New design's kinds: each radio with its line under it. */
  .kind { margin: 0 0 8px; }
  .kind .note { margin: 2px 0 0 24px; }
  .panel-room { margin: 6px 0 0 24px; display: grid; gap: 4px; max-width: 320px; }
  .panel-room select { background: var(--bg); border: 1px solid var(--border2); border-radius: 4px; padding: 6px 8px; font-size: 13px; }
  .panel-room .lbl { margin-bottom: 0; }
  .form-actions { display: flex; gap: 8px; }
  /* A panel's Custom screen: its two sides. */
  .sides { display: flex; flex-wrap: wrap; gap: 8px 16px; margin-top: 6px; }
  .side { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; }
  .side input { width: 90px; }

  /* ── edit body ── */
  .workbench { flex: 1; display: flex; min-height: 0; }
  .workbench > * { flex: 1; min-width: 0; }
  /* The workbench needs parts 168 + tile 380 + side 240 (+ padding); the preview
     is one 380 px tile wide. Side by side from 1240 px, stacked below that. */
  .workbench > hdd-dz-workbench { flex: 1 1 auto; min-width: 820px; }
  .workbench > hdd-dz-preview { flex: 0 0 420px; }
  .placeholder { padding: 16px; }
  @media (max-width: 1239px) {
    .workbench { flex-direction: column; overflow: auto; }
    .workbench > hdd-dz-workbench { flex: 0 0 auto; min-width: 0; min-height: 520px; }
    .workbench > hdd-dz-preview { flex: 0 0 auto; border-left: 0; border-top: 1px solid var(--border2); }
  }

  /* ── phone layout: below 700 px of the dialog's width (the 'narrow' class,
     set from a ResizeObserver on the dialog) ── */
  header.two-line { flex-direction: column; align-items: stretch; flex-wrap: nowrap; gap: 6px; padding: 6px 8px; }
  .bar1 { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .bar1 .name-input { flex: 1 1 auto; width: auto; min-width: 0; }
  .bar1 > button { flex: 0 0 auto; }
  .more {
    display: flex; align-items: center; gap: 6px; flex-wrap: nowrap; min-width: 0;
    overflow-x: auto; overflow-y: hidden; scrollbar-width: none; overscroll-behavior-x: contain;
  }
  .more::-webkit-scrollbar { display: none; }
  .more > * { flex: 0 0 auto; }
  .useon-under { height: 0; z-index: 6; }
  /* The second line hides more past an edge: that edge fades (moreFade). */
  .more.fade-end { -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent); mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent); }
  .more.fade-start { -webkit-mask-image: linear-gradient(to left, #000 calc(100% - 28px), transparent); mask-image: linear-gradient(to left, #000 calc(100% - 28px), transparent); }
  .more.fade-start.fade-end {
    -webkit-mask-image: linear-gradient(to right, transparent, #000 28px, #000 calc(100% - 28px), transparent);
    mask-image: linear-gradient(to right, transparent, #000 28px, #000 calc(100% - 28px), transparent);
  }
  .useon-under .useon { top: 4px; left: 8px; right: 8px; width: auto; max-height: 70dvh; }
  /* One scrolling column: the workbench (its tile sticky at the top), then the
     preview when its tab is chosen. The bottom padding clears a phone's home
     indicator or navigation bar: --dz-bottom-reserve (on the dialog). */
  dialog.narrow .workbench {
    flex-direction: column; overflow: auto;
    padding-bottom: var(--dz-bottom-reserve);
  }
  dialog.narrow .workbench > hdd-dz-workbench { flex: 0 0 auto; min-width: 0; min-height: 0; }
  dialog.narrow .workbench > hdd-dz-preview { flex: 0 0 auto; border-left: 0; border-top: 0; }
  /* Panels collapsed under the handle: nothing scrolls here; the workbench
     fills the body, its tile block taking the room above the tab strip. The
     bottom padding stays, so the strip clears a phone's navigation bar even
     where the page is drawn under it with no safe-area inset. */
  dialog.narrow .workbench.collapsed { overflow: hidden; }
  dialog.narrow .workbench.collapsed > hdd-dz-workbench { flex: 1 1 auto; min-height: 0; }

  /* ── use on ── */
  .useon-wrap { position: relative; }
  /* Unpublished: still a button (a press says why in the panel), drawn quieter. */
  .useon-btn[aria-disabled='true'], .special-btn[aria-disabled='true'] { color: var(--t2); }
  .useon .useon-why { margin: 0 0 8px; font-size: 12px; line-height: 1.4; }
  .useon .useon-publish { width: 100%; }
  .useon {
    position: absolute; z-index: 5; top: calc(100% + 4px); right: 0; width: 300px; max-height: 70vh; overflow: auto;
    background: var(--s1); border: 1px solid var(--border2); border-radius: 4px; padding: 8px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
  }
  .useon h4 { margin: 8px 0 4px; font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--t2); }
  .useon h4:first-child { margin-top: 0; }
  .check { display: flex; align-items: center; gap: 8px; padding: 3px 4px; border-radius: 3px; cursor: pointer; font-size: 12px; }
  .check:hover { background: var(--s2); }
  .check input { accent-color: var(--teal); margin: 0; }
  .check > span:not(.after) { flex: 0 1 auto; min-width: 4em; }
  /* A long design name is cut (it gives way before the rung's name does), never
     the panel widened; the whole name is in its title. */
  .check .after {
    margin-left: auto; padding-left: 8px; font-size: 11px; color: var(--amber);
    flex: 0 1000 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .useon input[type='search'] { width: 100%; margin: 2px 0 4px; }
  .useon .done { margin-top: 8px; width: 100%; }
  dialog.narrow .check { min-height: 40px; }
  /* Use on a display: the card config to copy, wider than Use on's list. */
  .useon.display { width: 420px; max-width: calc(100vw - 24px); box-sizing: border-box; }
  .display-yaml {
    display: block; width: 100%; box-sizing: border-box; resize: vertical; margin: 0;
    background: var(--bg); color: var(--text); border: 1px solid var(--border2); border-radius: 4px; padding: 6px 8px;
    font: 11px/1.45 var(--mono); white-space: pre; overflow: auto;
  }
  .useon.display .note { margin: 6px 0 0; }
  .display-use { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; font-size: 12px; color: var(--t2); }
  .display-use select { flex: 1; min-width: 0; background: var(--bg); color: var(--text); border: 1px solid var(--border2); border-radius: 4px; padding: 4px 6px; font-size: 12px; }
  dialog.narrow .display-use select { min-height: 40px; }
  .display-acts { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
  .display-acts .done { margin-top: 0; width: auto; }
  .display-acts .copy-done { margin: 0; font-size: 12px; }
  dialog.narrow .display-acts button { min-height: 40px; }

  /* ── toast and prompt ── */
  .toast {
    position: absolute; left: 50%; bottom: max(16px, calc(var(--dz-safe-bottom) + 8px)); transform: translateX(-50%); max-width: min(640px, 90vw);
    background: var(--s2); border: 1px solid rgba(45, 212, 191, 0.4); border-left: 3px solid var(--teal);
    border-radius: 4px; padding: 8px 12px; font-size: 12px; display: flex; gap: 12px; align-items: center;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.5);
  }
  .toast.error { border-color: rgba(251, 191, 36, 0.5); border-left-color: var(--amber); }
  /* Centred above a home indicator, not over it. */
  .scrim { position: absolute; inset: 0; padding-bottom: var(--dz-safe-bottom); background: rgba(0, 0, 0, 0.55); display: flex; align-items: center; justify-content: center; z-index: 10; }
  .prompt {
    background: var(--s1); border: 1px solid var(--border2); border-radius: 4px; padding: 16px;
    width: min(440px, 92vw); box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
  }
  .prompt h3 { text-transform: none; letter-spacing: 0; font-size: 14px; color: var(--text); margin-bottom: 8px; }
  .prompt p { margin: 0 0 8px; font-size: 12px; color: var(--t2); }
  .prompt ul { margin: 0 0 8px; padding-left: 18px; font-size: 12px; }
  .prompt .acts { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; margin-top: 12px; }
  /* At phone width the answers stack, full width, so a long one is never cut. */
  dialog.narrow .prompt .acts { flex-direction: column; align-items: stretch; }
`;

/** `hdd-dz-workbench`: parts | tile | outline and settings, dense, the drop
 *  marker amber and the selection teal. */
export const workbenchStyles = css`
  :host { display: flex; min-width: 0; min-height: 0; }
  .bench { flex: 1; display: grid; grid-template-columns: 168px minmax(0, 1fr) 240px; min-height: 0; }
  .palette, .side, .stage { overflow: auto; min-height: 0; padding: 12px; }
  .palette { border-right: 1px solid var(--border2); background: var(--s1); }
  .side { border-left: 1px solid var(--border2); background: var(--s1); }
  h3 { margin: 0 0 6px; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--t2); }
  .side h3 + * { margin-bottom: 14px; }
  .blanks-panel { margin-top: 18px; padding-top: 12px; border-top: 1px solid var(--border2); }
  :host([narrow]) .blanks-panel { margin-top: 0; padding-top: 0; border-top: 0; }
  .use-pick { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 0 0 8px; font-size: 13px; }
  .use-pick select { min-width: 120px; }
  .use-form { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 0 0 8px; padding: 8px; border: 1px solid var(--border2); border-radius: 6px; font-size: 13px; }
  .use-form .note { flex-basis: 100%; margin: 0; }
  .use-form input { min-width: 0; flex: 1 1 120px; }
  .repeat { display: flex; flex-direction: column; gap: 6px; margin-top: 4px; }
  .repeat-ask { display: flex; flex-direction: column; gap: 6px; padding: 6px; border: 1px solid var(--border2); border-radius: 6px; }
  .repeat-ask .note { margin: 0; }
  :host([narrow]) :is(.use-pick, .use-form, .repeat-ask) :is(button, select, input) { min-height: 40px; }
  h4 { margin: 10px 0 4px; font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--t2); }
  ul { list-style: none; margin: 0; padding: 0; }
  .palette li + li { margin-top: 4px; }
  .part { width: 100%; text-align: left; touch-action: none; cursor: grab; user-select: none; }
  /* A sensor's label can be an object id with no space in it: break it rather than widen Parts. */
  .sensors .part { white-space: normal; overflow-wrap: anywhere; min-width: 0; }
  .palette-note, .empty-group, .sensors-hint { margin: 4px 0 6px; }
  /* Held (the phone layout's hold completed) or being dragged. */
  .part.held { background: var(--tealbg); border-color: rgba(45, 212, 191, 0.5); color: var(--teal); }

  .stage { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
  .picker { display: flex; align-items: center; gap: 8px; }
  .picker label { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--t2); }
  select {
    background: var(--bg); border: 1px solid var(--border2); border-radius: 4px; padding: 4px 6px; font-size: 12px;
    max-width: 320px;
  }
  .crumbs { min-height: 26px; display: flex; align-items: center; max-width: 100%; }
  .crumbs ol { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; align-items: center; min-width: 0; max-width: 100%; }
  .crumbs li { display: flex; align-items: center; min-width: 0; max-width: 100%; }
  /* A long name is cut on one line; the crumb's title has a sensor's whole id. */
  .crumb { padding: 3px 6px; font-family: var(--mono); font-size: 11px; min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
  .crumb[aria-current='true'] { color: var(--teal); }
  .crumb-sep { color: var(--t3); padding: 0 2px; }

  .tile-wrap { position: relative; width: 380px; max-width: 100%; user-select: none; }
  .tile-host { min-height: 40px; }
  .overlay { position: absolute; inset: 0; z-index: 2; touch-action: none; cursor: pointer; border-radius: 4px; }
  .overlay:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
  .tile-wrap.dragging .overlay { cursor: copy; }
  .tile-wrap.no-drop .overlay { cursor: not-allowed; }
  .sel { position: absolute; z-index: 2; pointer-events: none; outline: 2px solid var(--teal); outline-offset: 1px; border-radius: 2px; }
  .marker { position: absolute; z-index: 2; pointer-events: none; background: var(--amber); border-radius: 1px; box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.6); }
  /* A canvas design: room under the tile to drop onto new rows, the cells as
     faint dots at their corners, and the cells a dragged part would take —
     amber, red where it cannot go. */
  .tile-wrap.canvas { padding-bottom: 48px; }
  .cells {
    position: absolute; pointer-events: none; border-radius: 2px;
    background-image: radial-gradient(circle, rgba(255, 255, 255, 0.22) 1px, transparent 1.6px);
    background-size: var(--cell-w) var(--cell-h); background-position: calc(var(--cell-w) / 2) calc(var(--cell-h) / 2);
  }
  /* A panel: the panel card at its screen's pixels, scaled into .panel-frame
     (transform-origin top left, so the card's rectangles are the scaled ones),
     no room under it — its rows end at the screen's foot. With 100 % on, the
     frame is the screen's size and the wrap scrolls. */
  .tile-wrap.panel { width: auto; padding-bottom: 0; }
  .tile-wrap.panel.full { align-self: stretch; overflow: auto; }
  .panel-frame { position: relative; overflow: hidden; flex: none; outline: 1px solid var(--border2); }
  .tile-wrap.panel .tile-host { transform-origin: 0 0; min-height: 0; }
  .panel-bench { margin: 0; }
  /* A panel's lines above it — the size and 100 %, Shown as, the pages — as they
     always were when wide; on a phone they share lines, so the sticky block
     keeps more of its height for the panel. */
  .panel-lines { display: contents; }
  :host([narrow]) .panel-lines { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; }
  :host([narrow]) .panel-lines > * { margin: 0; }
  .marker.cells { background: rgba(251, 191, 36, 0.18); outline: 2px solid var(--amber); outline-offset: -2px; border-radius: 3px; box-shadow: none; }
  .marker.cells.refused { background: rgba(248, 113, 113, 0.18); outline-color: var(--red); }
  /* The selected canvas part's corner handles: a 12 px square drawn on the
     corner (--dot-x / --dot-y inside the area), in an area that takes the press
     — 24 px, 28 px in the phone layout or under a finger, centred on the corner
     but reaching at most a quarter of the part inward (handleHitBox, inline).
     Above the selection outline. */
  .handle { position: absolute; z-index: 3; touch-action: none; }
  .handle::before {
    content: ''; position: absolute; left: var(--dot-x); top: var(--dot-y); width: 12px; height: 12px; margin: -6px 0 0 -6px; box-sizing: border-box;
    background: var(--teal); border: 2px solid var(--bg); border-radius: 2px;
  }
  .handle.nw, .handle.se { cursor: nwse-resize; }
  .handle.ne, .handle.sw { cursor: nesw-resize; }
  .picker { flex-wrap: wrap; }
  .layout-switch { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--t2); cursor: pointer; white-space: nowrap; }
  .layout-switch input { accent-color: var(--teal); margin: 0; }
  /* The layout view: container outlines shaded by depth, their names on the top
     edge, and a dashed "+" slot where the next part can go. Neither takes a
     pointer except the slots. A slot is opaque (z-index 1): it covers the
     stand-in the card draws under it. The selection and the drop marker have
     z-index 2, so they draw above the slots — the marker often sits on one. */
  .lm { position: absolute; pointer-events: none; border: 1px dashed var(--lm); border-radius: 3px; --lm: rgba(148, 163, 184, 0.55); }
  .lm.d1 { --lm: rgba(96, 165, 250, 0.75); }
  .lm.d2 { --lm: rgba(192, 132, 252, 0.75); }
  .lm.d3 { --lm: rgba(244, 114, 182, 0.75); }
  .lm-label {
    position: absolute; top: 0; left: 4px; transform: translateY(-50%); padding: 0 3px; border-radius: 2px;
    font: 600 9px/11px var(--mono); letter-spacing: 0.04em; color: var(--t2); background: var(--bg); white-space: nowrap;
    border: 1px solid var(--lm);
  }
  .lm.odd .lm-label { left: auto; right: 4px; }
  .lm.refuses { background: rgba(0, 0, 0, 0.5); --lm: var(--t3); }
  .slot {
    position: absolute; z-index: 1; padding: 0; min-width: 0; display: flex; align-items: center; justify-content: center;
    font: 600 13px/1 var(--mono); color: var(--t2); background: var(--bg);
    border: 1px dashed var(--border2); border-color: rgba(255, 255, 255, 0.3); border-radius: 3px; cursor: pointer;
  }
  .slot:hover:not(:disabled) { color: var(--teal); background: var(--s2); border-color: rgba(45, 212, 191, 0.6); }
  .slot.chosen { color: var(--teal); border-style: solid; border-color: var(--teal); background: linear-gradient(var(--tealbg), var(--tealbg)), var(--bg); }
  .slot.refuses { opacity: 0.35; }
  /* A palette part the chosen slot cannot take: focusable, drawn quieter. */
  .part[aria-disabled='true'] { opacity: 0.45; }
  .tile-status { max-width: 380px; }
  .refusal { margin: 0; min-height: 1.4em; max-width: 380px; color: var(--amber); font-size: 12px; }
  .ghost {
    position: fixed; z-index: 30; pointer-events: none; padding: 4px 8px; font-size: 12px; border-radius: 3px;
    background: var(--s2); color: var(--amber); border: 1px solid rgba(251, 191, 36, 0.6); box-shadow: 0 6px 16px rgba(0, 0, 0, 0.5);
  }
  .ghost.no-drop { color: var(--t2); border-color: var(--border2); }

  .outline .node { width: 100%; text-align: left; border-radius: 3px; padding-top: 3px; padding-bottom: 3px; font-size: 12px; color: var(--text);
    overflow: hidden; text-overflow: ellipsis; }
  /* A label with a bracketed part: the text before it is cut first, so a twin's
     "(…d2f4a8) value" stays in view (rowSplit). */
  .outline .node.split { display: flex; justify-content: flex-start; }
  .outline .node.split > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: pre; }
  .outline .node.split > .head { flex: 0 1 auto; }
  /* Never shrunk by the flex sum (a fraction of a pixel would draw its ellipsis);
     only a tail wider than the whole row is cut. */
  .outline .node.split > .tail { flex: none; max-width: 100%; }
  .outline .node.box { color: var(--t2); }
  .outline .node[aria-current='true'] { background: var(--tealbg); color: var(--teal); }
  /* Only the selected row has them, so the other rows keep their height. */
  /* Wraps: in the desktop side column, Remove goes under the four arrows. */
  .outline .moves { display: flex; flex-wrap: wrap; gap: 4px; padding: 4px 0 6px; }
  .outline .move { min-width: 40px; min-height: 40px; padding: 0; font-size: 16px; line-height: 1; }
  .outline .move.remove { padding: 0 10px; font-size: 12px; color: var(--red); }
  /* A move or Remove that cannot act stays focusable (aria-disabled), so its
     reason can be heard and read; pressing it says why. */
  .outline .move[aria-disabled='true'] { opacity: 0.45; cursor: default; }
  .outline .move[aria-disabled='true']:hover { background: var(--s3); }
  .refusal.said { color: var(--t2); }

  @media (max-width: 760px) {
    .bench { grid-template-columns: minmax(0, 1fr); }
    .palette { border-right: 0; border-bottom: 1px solid var(--border2); }
    .side { border-left: 0; border-top: 1px solid var(--border2); }
  }

  /* ── phone layout (the shell sets 'narrow' below 700 px of its width) ──
     The tile block is sticky at the top of the shell's scrolling column; it is
     at most 40% of the screen tall, and scrolls inside itself beyond that, so a
     settings field still has room under it with the on-screen keyboard up. The
     bench is a block, not a grid: a sticky child of a grid cell has nowhere to go. */
  /* min-width 0: a panel's frame has a width of its own, which as the bench's
     min-content would hold the bench (and the scale measured from it) wider
     than a 320 px screen. */
  :host([narrow]) .bench { display: block; min-width: 0; }
  :host([narrow]) .stage {
    position: sticky; top: 0; z-index: 4; max-height: 40dvh; overflow: auto;
    background: var(--bg); padding: 8px 12px; gap: 6px; border-bottom: 1px solid var(--border2);
  }
  :host([narrow]) .palette, :host([narrow]) .side { border: 0; }
  /* The workbench sets --dz-stage-h to the tile block's height (+ 8 px). */
  :host([narrow]) :is(.palette, .side, .tabs) :is(button, input, select), :host([narrow]) .sheet-handle { scroll-margin-top: var(--dz-stage-h, 0px); }
  :host([narrow]) .palette ul { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  :host([narrow]) .palette li + li { margin-top: 0; }
  /* A finger on a part scrolls the list (pan-y); it drags a part only after a
     hold (partPress), when the workbench stops the scroll itself. */
  :host([narrow]) .part { min-height: 40px; overflow: hidden; text-overflow: ellipsis; touch-action: pan-y; -webkit-touch-callout: none; }
  :host([narrow]) .parts-hint { margin: 0 0 6px; }
  /* Fingers: outline rows and breadcrumb steps at least 40 px tall. */
  :host([narrow]) .outline .node { min-height: 40px; }
  :host([narrow]) .crumb { min-height: 40px; }
  .tabs { display: flex; background: var(--s1); border-bottom: 1px solid var(--border2); }
  /* "Add several sensors": a modal dialog above the designer. Its list scrolls
     inside it; a long object id wraps rather than widening it. On the phone
     layout it is the screen's width (inside the safe area) with 40 px rows. */
  /* The line above the sensors: "Add several…" and the "Add with name" box. In
     Parts' 168 px column the box wraps under the button, which keeps its full
     width; on the phone they share the line. */
  .sensors-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin: 0 0 6px; }
  .sensors-several { flex: 1 1 auto; margin: 0; text-align: left; }
  .sensor-name { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--t2); cursor: pointer; white-space: nowrap; }
  .sensor-name input { accent-color: var(--teal); margin: 0; }
  /* A free tile's House info: its Add with name box (the same choice as Add
     from a device's), then the House and System headings, each over its parts. */
  .info-tools { margin: 0 0 4px; }
  .info-name { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--t2); cursor: pointer; white-space: nowrap; }
  .info-name input { accent-color: var(--teal); margin: 0; }
  .palette > h5 { margin: 6px 0 2px; font-size: 10px; font-weight: 600; letter-spacing: 0.04em; color: var(--t2); }
  :host([narrow]) .info-name { min-height: 40px; }
  /* A free tile's "Add from a device": the search, then the devices as a list
     that scrolls inside Parts (a long name wraps, its room after it, quieter);
     once one is chosen, "← All devices", its name, the boxes and its Readings
     and Switches as parts. "Include device name" is greyed, not disabled, while
     "Add with name" is off: it keeps focus and says why. */
  .from { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .from .find { font-size: 11px; color: var(--t2); }
  .from input[type='search'] {
    width: 100%; box-sizing: border-box; min-width: 0; background: var(--bg); color: var(--text);
    border: 1px solid var(--border2); border-radius: 4px; padding: 4px 6px; font-size: 12px;
  }
  .from-devices { max-height: 320px; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; }
  .from-device { width: 100%; text-align: left; white-space: normal; overflow-wrap: anywhere; min-width: 0; }
  .from-device .area { color: var(--t2); }
  .from-device.loose { font-style: italic; }
  .from-back { align-self: flex-start; margin: 0; }
  .from-name { margin: 0; font-size: 12px; font-weight: 600; overflow-wrap: anywhere; }
  .from h5 { margin: 6px 0 2px; font-size: 10px; font-weight: 600; letter-spacing: 0.04em; color: var(--t2); }
  .from-none, .from-nothing { margin: 2px 0; }
  .sensor-device { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--t2); cursor: pointer; }
  .sensor-device input { accent-color: var(--teal); margin: 0; }
  .sensor-device.off { opacity: 0.55; }
  .sensor-device-why { margin: 0 0 4px; }
  :host([narrow]) .palette ul.from-devices { display: block; max-height: 50dvh; }
  :host([narrow]) .palette ul.from-devices li + li { margin-top: 4px; }
  :host([narrow]) .from-device, :host([narrow]) .from-back, :host([narrow]) .sensor-device,
  :host([narrow]) .from input[type='search'] { min-height: 40px; }
  dialog.sensor-rows {
    background: var(--s1); color: var(--text); border: 1px solid var(--border2); border-radius: 4px; padding: 16px;
    width: min(440px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 32px); overflow: hidden;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
  }
  dialog.sensor-rows[open] { display: flex; flex-direction: column; }
  dialog.sensor-rows::backdrop { background: rgba(0, 0, 0, 0.55); }
  dialog.sensor-rows h3 { text-transform: none; letter-spacing: 0; font-size: 14px; color: var(--text); margin: 0 0 6px; }
  dialog.sensor-rows #dz-rows-help { margin: 0 0 10px; }
  .rows-tools { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; flex-wrap: wrap; }
  .rows-count { margin-left: auto; font-family: var(--mono); font-size: 11px; color: var(--t2); }
  .rows-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; border: 1px solid var(--border2); border-radius: 4px; background: var(--bg); padding: 4px 0; }
  .rows-item { display: flex; align-items: center; gap: 8px; min-height: 30px; padding: 4px 10px; font-size: 13px; cursor: pointer; overflow-wrap: anywhere; min-width: 0; }
  .rows-item:hover { background: var(--s2); }
  .rows-item input { accent-color: var(--teal); margin: 0; flex: none; }
  .rows-item span { min-width: 0; }
  .rows-why { margin: 8px 0 0; min-height: 1.4em; color: var(--amber); font-size: 12px; }
  dialog.sensor-rows .acts { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; margin-top: 8px; }
  .rows-add[aria-disabled='true'] { opacity: 0.45; cursor: default; }
  /* On a phone: the screen's width inside the side insets, centred in the
     height between the top and bottom insets (8 px clear of each), never under
     the status bar or the home indicator however long the list. */
  :host([narrow]) dialog.sensor-rows {
    width: calc(100vw - var(--dz-safe-left, 0px) - var(--dz-safe-right, 0px)); margin: auto var(--dz-safe-right, 0px) auto var(--dz-safe-left, 0px);
    inset-block: calc(var(--dz-safe-top, 0px) + 8px) calc(var(--dz-safe-bottom, 0px) + 8px);
    max-height: calc(100dvh - var(--dz-safe-top, 0px) - var(--dz-safe-bottom, 0px) - 16px); padding: 12px; border-radius: 0; border-left: 0; border-right: 0;
  }
  :host([narrow]) .rows-item { min-height: 40px; }
  :host([narrow]) .rows-tools button, :host([narrow]) dialog.sensor-rows .acts button { min-height: 40px; }
  :host([narrow]) dialog.sensor-rows .acts { flex-direction: column; align-items: stretch; }
  :host([narrow]) .sensors-several, :host([narrow]) .sensor-name { min-height: 40px; }
  /* The handle over the tab strip: a full-width button with a pill line in it.
     A finger on it drags (touch-action: none), it does not scroll the page. */
  .sheet-handle {
    display: flex; align-items: center; justify-content: center; width: 100%; height: 20px; min-height: 20px; padding: 0;
    background: var(--s1); border: 0; border-top: 1px solid var(--border2); border-radius: 0; touch-action: none; cursor: grab;
  }
  .sheet-handle::before { content: ''; width: 36px; height: 4px; border-radius: 2px; background: var(--t2); }
  .sheet-handle:hover:not(:disabled) { background: var(--s2); }
  .sheet-handle:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
  /* Collapsed: the panels are hidden; the tile block, no longer sticky or
     capped, takes the height above the strip and scrolls inside itself, and
     the strip sits at the bottom, above the shell's reserve for the phone's
     navigation bar. */
  :host([narrow][collapsed]) .bench { display: flex; flex-direction: column; min-height: 0; }
  :host([narrow][collapsed]) .stage { position: static; max-height: none; flex: 1 1 auto; min-height: 0; border-bottom: 0; }
  :host([narrow][collapsed]) .sheet-bar { flex: 0 0 auto; background: var(--s1); }
  .tabs [role='tab'] {
    flex: 1 1 0; min-width: 0; min-height: 44px; padding: 0 4px; font-size: 13px;
    background: none; border: 0; border-bottom: 2px solid transparent; border-radius: 0; color: var(--t2);
  }
  .tabs [role='tab']:hover:not(:disabled) { background: var(--s2); color: var(--text); }
  .tabs [role='tab'][aria-selected='true'] { color: var(--teal); border-bottom-color: var(--teal); }
`;

/** `hdd-dz-preview`: the design on a few real devices, one tile wide. Live
 *  controls is amber: it is the one thing in the designer that reaches a device. */
export const previewStyles = css`
  :host { display: flex; flex-direction: column; min-width: 0; min-height: 0; border-left: 1px solid var(--border2); }
  .preview { flex: 1; overflow: auto; min-height: 0; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
  .prev-head { display: flex; align-items: center; gap: 12px; }
  h3 { margin: 0; flex: 1; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--t2); }
  /* label.live: the card's host also gets a 'live' class while Live controls is
     on, and inline-flex there shrank the card to its content. */
  label.live { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer; }
  label.live input { accent-color: var(--amber); margin: 0; }
  .live-warn {
    margin: 0; padding: 6px 8px; font-size: 12px; color: var(--amber);
    background: var(--amberbg); border: 1px solid rgba(251, 191, 36, 0.4); border-radius: 4px;
  }
  .pin { display: flex; align-items: center; gap: 8px; }
  .pin label { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--t2); white-space: nowrap; }
  select {
    background: var(--bg); border: 1px solid var(--border2); border-radius: 4px; padding: 4px 6px; font-size: 12px;
    min-width: 0; max-width: 260px;
  }
  .pins { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px; }
  .pins .chip { font-family: inherit; padding: 2px 2px 2px 7px; }
  .unpin { padding: 0 5px; font-size: 13px; line-height: 1.2; min-width: 24px; min-height: 24px; }
  .prev-host { width: 380px; max-width: 100%; border-radius: 4px; }
  .prev-host.live { outline: 1px dashed rgba(251, 191, 36, 0.6); outline-offset: 4px; }
  .prev-fit { max-width: 380px; }
  /* A canvas design's narrow tile: its width is set from the card's measured tile. */
  .prev-narrow-cap { margin: 6px 0 0; max-width: 380px; }
  .prev-narrow-host { flex: none; max-width: 100%; border-radius: 4px; }
  .prev-small { margin: 0; max-width: 380px; }
  /* A panel at its screen's pixels, scaled into the frame from its top left. */
  .prev-panel-frame { position: relative; overflow: hidden; flex: none; outline: 1px solid var(--border2); }
  .prev-panel-frame .prev-host { transform-origin: 0 0; max-width: none; }
`;

/** `hdd-dz-settings`: one labelled control per row. */
export const settingsStyles = css`
  :host { display: block; }
  form { display: flex; flex-direction: column; gap: 8px; margin: 0; }
  h4 { margin: 0 0 2px; font-size: 12px; font-weight: 600; color: var(--text); overflow-wrap: anywhere; }
  .field { display: grid; grid-template-columns: 72px minmax(0, 1fr); align-items: center; gap: 8px; }
  label { font-size: 12px; color: var(--t2); }
  .hint { display: block; font-size: 10px; color: var(--t2); }
  .remove-part { margin-top: 6px; align-self: flex-start; color: var(--red); }
  .remove-part[aria-disabled='true'] { opacity: 0.45; cursor: default; }
  .remove-page { margin-top: 6px; align-self: flex-start; color: var(--red); }
  .page-settings { margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px solid var(--border2); }
  select, input[type='number'] {
    background: var(--bg); border: 1px solid var(--border2); border-radius: 4px; padding: 4px 6px; font-size: 12px; min-width: 0; width: 100%;
  }
  input[type='text'] { width: 100%; font-size: 12px; padding: 4px 6px; }
  /* In the phone layout, below the workbench's sticky tile (unset elsewhere: 0). */
  select, input { scroll-margin-top: var(--dz-stage-h, 0px); }
  .field.check input { justify-self: start; width: 16px; height: 16px; margin: 0; }
  /* The Tile settings' "Only on <device>": the box, then its label, which wraps. */
  .own-only { display: flex; align-items: flex-start; gap: 8px; color: var(--text); overflow-wrap: anywhere; }
  .own-only input { flex: none; width: 16px; height: 16px; margin: 0; }
  .own-note { margin: -4px 0 4px 24px; }
  /* Colour / Background: the name and the current choice, then swatches that wrap. */
  .colour { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .colour-head { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--t2); }
  .colour-head .current { color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--mono); font-size: 11px; }
  .swatches { display: flex; flex-wrap: wrap; gap: 4px; }
  .swatch { width: 28px; height: 28px; padding: 3px; border-radius: 6px; display: inline-flex; }
  .swatch[aria-pressed='true'] { border-color: var(--teal); box-shadow: 0 0 0 1px var(--teal); }
  .sw { flex: 1; border-radius: 3px; background: var(--sw); border: 1px solid rgba(255, 255, 255, 0.18); }
  .sw.none { background: linear-gradient(135deg, transparent 44%, var(--t3) 44% 56%, transparent 56%); }
  .sw.any { background: conic-gradient(#f87171, #fbbf24, #4ade80, #2dd4bf, #60a5fa, #c084fc, #f87171); }
  @media (pointer: coarse) { .swatch { width: 40px; height: 40px; } }
  .custom { display: flex; gap: 6px; align-items: center; }
  .custom input[type='color'] { width: 40px; height: 28px; padding: 0 2px; border: 1px solid var(--border2); border-radius: 4px; background: var(--bg); flex: none; }
  .custom input[type='text'] { flex: 1; font-family: var(--mono); }
`;
