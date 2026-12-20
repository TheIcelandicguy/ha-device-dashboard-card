/**
 * The tile designer — entry of the second bundle, `ha-device-dashboard-designer.js`.
 *
 * Loaded on demand by `src/designer-loader.ts` when someone presses "Design
 * tiles" in the editor, never by the card itself. It registers `hdd-designer`
 * (`designer.ts`), the full-screen overlay the editor opens with the static
 * `HddDesigner.open({ hass, config, onConfig, onClose, returnFocus })`. The
 * loader compares the element's static `buildTag` with the card's `BUILD_TAG`.
 *
 * May import pure modules only; never the card, the editor, tiles or the detail
 * sheet (that would pull the card into this bundle).
 */
import { HddDesigner } from './designer';

export { HddDesigner };

if (!customElements.get('hdd-designer')) customElements.define('hdd-designer', HddDesigner);
