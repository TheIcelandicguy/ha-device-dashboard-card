/**
 * Undo / redo for the tile designer: a list of whole designs and a cursor.
 *
 * Designs are immutable (see `model.ts`), so a step is just the reference — no
 * diffing and no copies. `dirty()` compares the current design with the one last
 * marked saved by identity, so undoing back to the saved design is clean again.
 *
 * Pure: no DOM, no Lit.
 */

export interface History<T> {
  current(): T;
  /** Make `d` current, dropping anything that could have been redone. Pushing
   *  the current design again is not a step. */
  push(d: T): void;
  /** Put `d` in place of the current design without a step: undo goes where it
   *  went before. The current design is then unsaved unless `d` is the one last
   *  marked saved. */
  replace(d: T): void;
  /** Step back and return the design now current (the same one when there is
   *  nothing to undo). */
  undo(): T;
  redo(): T;
  canUndo(): boolean;
  canRedo(): boolean;
  /** True while the current design is not the one last marked saved. */
  dirty(): boolean;
  markSaved(): void;
}

/** `limit` is how many steps can be undone; older steps are forgotten. */
export function createHistory<T>(initial: T, limit = 100): History<T> {
  const max = Math.max(1, Math.trunc(Number.isFinite(limit) ? limit : 100));
  let steps: T[] = [initial];
  let at = 0;
  let saved: T = initial;
  return {
    current: () => steps[at],
    push(d: T): void {
      if (d === steps[at]) return;
      steps = steps.slice(0, at + 1);
      steps.push(d);
      if (steps.length > max + 1) steps = steps.slice(steps.length - (max + 1));
      at = steps.length - 1;
    },
    replace(d: T): void { steps[at] = d; },
    undo(): T {
      if (at > 0) at--;
      return steps[at];
    },
    redo(): T {
      if (at < steps.length - 1) at++;
      return steps[at];
    },
    canUndo: () => at > 0,
    canRedo: () => at < steps.length - 1,
    dirty: () => steps[at] !== saved,
    markSaved(): void { saved = steps[at]; },
  };
}
