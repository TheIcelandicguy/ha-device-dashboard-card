/**
 * The tile designer — entry of the second bundle, `ha-device-dashboard-designer.js`.
 *
 * Loaded on demand by `src/designer-loader.ts` when someone presses "Design
 * tiles" in the editor, never by the card itself. It registers `hdd-designer`
 * (`designer.ts`), the full-screen overlay the editor opens with the static
 * `HddDesigner.open({ hass, config, onConfig, onClose, returnFocus })`. The
 * loader compares the element's static `buildTag` with the card's `BUILD_TAG`.
 * It also registers the shell's editing surface, `hdd-dz-workbench`
 * (`workbench.ts`), and its settings panel `hdd-dz-settings`
 * (`settings-panel.ts`).
 *
 * May import pure modules only; never the card, the editor, tiles or the detail
 * sheet (that would pull the card into this bundle).
 */
import { HddDesigner } from './designer';
import { HddDzWorkbench } from './workbench';
import { HddDzSettings } from './settings-panel';

export { HddDesigner, HddDzWorkbench, HddDzSettings };

// The workbench and its settings panel before the shell, so the shell's first
// render already finds them.
if (!customElements.get('hdd-dz-settings')) customElements.define('hdd-dz-settings', HddDzSettings);
if (!customElements.get('hdd-dz-workbench')) customElements.define('hdd-dz-workbench', HddDzWorkbench);
if (!customElements.get('hdd-designer')) customElements.define('hdd-designer', HddDesigner);
