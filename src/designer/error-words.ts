/**
 * A validator message as a person reads it: the designer's words for the ones
 * that name the format (`UI_REASONS`), and never a path into the design.
 *
 * The designer's line under an invalid tile (`designErrorLine` in
 * `designer-ui/model.ts`, which re-exports these) and the panel card's error
 * tile both read it, so the two say the same thing. Pure: no DOM, no Lit, and
 * nothing from a host.
 */
import { MAX_DESIGN_DEPTH } from './validate';

/** Validator messages that name the format rather than the designer's parts,
 *  in the designer's words. The validator itself is not changed. */
export const UI_REASONS: Readonly<Record<string, string>> = {
  'each cannot be nested inside another each': 'A Per channel block cannot go inside another Per channel block.',
  [`nested deeper than ${MAX_DESIGN_DEPTH} levels`]: 'That is too many levels of rows and columns inside each other.',
};

/** A validator message in the designer's words, or undefined when it has none. */
export function uiReason(message: string | undefined): string | undefined {
  return message === undefined ? undefined : UI_REASONS[message];
}

/** A path into a design, as a validator message names one: `root` followed by
 *  a `.key` or `[n]` (`root.children[2].at`), on a panel's page too
 *  (`pages.vifta.root.children[0]`, or the page's `pages.vifta.root`). The word
 *  "root" alone ("a page's root must be a canvas") is not one. */
const PATH_IN_MESSAGE = /\b(?:pages\.[a-z0-9_]+\.)?root(?:\.[A-Za-z_]+|\[\d+\])+|\bpages\.[a-z0-9_]+\.root\b/g;

/** A validator message with no path in it: the designer's words where it has
 *  them, else the message with every path said as "another part". */
export function readableError(message: string): string {
  return uiReason(message) ?? message.replace(PATH_IN_MESSAGE, 'another part');
}
