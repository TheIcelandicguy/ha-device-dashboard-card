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
    position: fixed; inset: 0;
    width: 100vw; height: 100vh; max-width: none; max-height: none;
    margin: 0; padding: 0; border: 0; box-sizing: border-box;
    background: var(--bg); color: var(--text);
    font-family: 'DM Sans', system-ui, sans-serif; font-size: 13px;
    display: flex; flex-direction: column;
  }
  dialog:not([open]) { display: none; }
  dialog::backdrop { background: rgba(0, 0, 0, 0.6); }
  *, *::before, *::after { box-sizing: border-box; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; margin: -1px; }
  .frame { flex: 1; display: flex; flex-direction: column; min-height: 0; position: relative; }

  /* ── bars ── */
  header {
    display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
    padding: 8px 12px; border-bottom: 1px solid var(--border2); background: var(--s1);
    min-height: 48px;
  }
  h2 { margin: 0; font-size: 14px; font-weight: 600; letter-spacing: 0.02em; }
  .grow { flex: 1; }
  .sep { width: 1px; align-self: stretch; background: var(--border2); margin: 2px 2px; }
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
  .name-input { width: 170px; font-weight: 600; }

  .chip {
    display: inline-flex; align-items: center; gap: 4px; font-size: 11px; line-height: 1;
    padding: 4px 7px; border-radius: 3px; border: 1px solid var(--border2); color: var(--t2);
    font-family: var(--mono); letter-spacing: 0.02em; white-space: nowrap;
  }
  .chip.live { color: var(--teal); border-color: rgba(45, 212, 191, 0.4); background: var(--tealbg); }
  .chip.warn { color: var(--amber); border-color: rgba(251, 191, 36, 0.4); background: var(--amberbg); }

  /* ── body ── */
  main { flex: 1; overflow: auto; padding: 16px; min-height: 0; }
  main.edit { padding: 0; display: flex; flex-direction: column; }
  .note { margin: 0; color: var(--t2); font-size: 12px; }
  .note.warn { color: var(--amber); }
  section + section { margin-top: 20px; }
  h3 {
    margin: 0 0 6px; font-size: 11px; font-weight: 600; text-transform: uppercase;
    letter-spacing: 0.08em; color: var(--t2);
  }
  .list { list-style: none; margin: 0; padding: 0; border: 1px solid var(--border); border-radius: 4px; max-width: 760px; }
  .row { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-top: 1px solid var(--border); }
  .row:first-child { border-top: 0; }
  .row:hover { background: var(--s1); }
  .row .nm { font-weight: 600; }
  .row .kinds { color: var(--t2); font-size: 12px; }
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
  .form-actions { display: flex; gap: 8px; }

  /* ── edit body ── */
  .workbench { flex: 1; display: flex; min-height: 0; }
  .workbench > * { flex: 1; min-width: 0; }
  .placeholder { padding: 16px; }

  /* ── use on ── */
  .useon-wrap { position: relative; }
  .useon {
    position: absolute; z-index: 5; top: calc(100% + 4px); right: 0; width: 300px; max-height: 70vh; overflow: auto;
    background: var(--s1); border: 1px solid var(--border2); border-radius: 4px; padding: 8px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
  }
  .useon h4 { margin: 8px 0 4px; font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--t3); }
  .useon h4:first-child { margin-top: 0; }
  .check { display: flex; align-items: center; gap: 8px; padding: 3px 4px; border-radius: 3px; cursor: pointer; font-size: 12px; }
  .check:hover { background: var(--s2); }
  .check input { accent-color: var(--teal); margin: 0; }
  .useon input[type='search'] { width: 100%; margin: 2px 0 4px; }
  .useon .done { margin-top: 8px; width: 100%; }

  /* ── toast and prompt ── */
  .toast {
    position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%); max-width: min(640px, 90vw);
    background: var(--s2); border: 1px solid rgba(45, 212, 191, 0.4); border-left: 3px solid var(--teal);
    border-radius: 4px; padding: 8px 12px; font-size: 12px; display: flex; gap: 12px; align-items: center;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.5);
  }
  .toast.error { border-color: rgba(251, 191, 36, 0.5); border-left-color: var(--amber); }
  .scrim { position: absolute; inset: 0; background: rgba(0, 0, 0, 0.55); display: flex; align-items: center; justify-content: center; z-index: 10; }
  .prompt {
    background: var(--s1); border: 1px solid var(--border2); border-radius: 4px; padding: 16px;
    width: min(440px, 92vw); box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
  }
  .prompt h3 { text-transform: none; letter-spacing: 0; font-size: 14px; color: var(--text); margin-bottom: 8px; }
  .prompt p { margin: 0 0 8px; font-size: 12px; color: var(--t2); }
  .prompt ul { margin: 0 0 8px; padding-left: 18px; font-size: 12px; }
  .prompt .acts { display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px; }
`;
