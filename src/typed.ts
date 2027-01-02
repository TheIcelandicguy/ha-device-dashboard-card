/**
 * `typed(value)`, a text or number field's `.value` binding for an editor that
 * draws again while the user types (a Home Assistant push, a note shown): it
 * writes the field as `live` does, except that a field with focus is only
 * written when the value bound changed since the last render, so a render for
 * anything else never takes back what is being typed. A field without focus
 * shows the value bound; one that committed a refused value is set back by its
 * own handler.
 *
 * Used by the tile designer's Settings and Blanks panels and by the panel
 * card's editor, which is in the card bundle: this module imports Lit alone.
 */
import { noChange } from 'lit';
import type { PropertyPart } from 'lit';
import { Directive, directive, PartType, type PartInfo } from 'lit/directive.js';
import { setCommittedValue } from 'lit/directive-helpers.js';

class TypedDirective extends Directive {
  private _last: unknown;
  private _seen = false;
  constructor(info: PartInfo) {
    super(info);
    if (info.type !== PartType.PROPERTY) throw new Error('typed() is for a property binding');
  }
  render(value: string): string { return value; }
  update(part: PropertyPart, [value]: [string]): unknown {
    const el = part.element as HTMLInputElement;
    const changed = !this._seen || value !== this._last;
    this._seen = true;
    this._last = value;
    if ((el as unknown as Record<string, unknown>)[part.name] === value) return noChange;
    const root = el.getRootNode() as Document | ShadowRoot;
    if (!changed && root.activeElement === el) return noChange;
    setCommittedValue(part);
    return value;
  }
}

export const typed = directive(TypedDirective);
