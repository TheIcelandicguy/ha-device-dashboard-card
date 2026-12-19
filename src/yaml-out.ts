/**
 * The YAML shown on the editor's YAML tab.
 *
 * It is there to be copied into a dashboard, so it has to parse back to the
 * config it came from. The version this replaced wrote every string bare:
 * `accent_color: #f4601e` reads as null followed by a comment, a title holding
 * `: ` is a syntax error, `'on'` comes back a boolean. It also wrote an array
 * inside an array as if it were a map, and an empty string as nothing at all.
 *
 * Pure, and small on purpose — block style only, double-quoted strings where a
 * plain one would not survive. Not a general YAML writer: the input is a
 * Lovelace config, which is JSON-shaped.
 */

/** Plain scalars YAML 1.1 or 1.2 would read as something other than a string. */
const RESERVED = /^(?:~|null|true|false|yes|no|on|off|y|n|<<|=)$/i;
/** Anything a YAML parser may take for a number, in any of its spellings. */
const NUMERIC = /^[-+]?(?:\.?\d[\d_]*(?:\.[\d_]*)?(?:e[-+]?\d+)?|0x[0-9a-f_]+|0o?[0-7_]+|0b[01_]+|\.inf|\.nan)$/i;
/** Dates and times, and sexagesimals such as `12:30` — YAML 1.1 reads those
 *  as a number of seconds. */
const TIMEY = /^\d{4}-\d{1,2}-\d{1,2}(?:[Tt\s].*)?$|^[-+]?\d[\d_]*(?::[0-5]?\d)+(?:\.\d*)?$/;
/** Characters that start something other than a plain scalar. */
const BAD_FIRST = /^[-?:,[\]{}#&*!|>'"%@`]/;

/** Does this string need quoting to come back as the same string? */
export function needsQuotes(s: string): boolean {
  if (s === '') return true;
  if (s !== s.trim()) return true;
  // A lone '-' / '?' / ':' is an indicator, and '- ' etc. start a structure.
  if (BAD_FIRST.test(s)) return true;
  if (s.includes(': ') || s.includes(' #') || s.endsWith(':')) return true;
  // Control characters, line breaks and tabs only survive in a quoted scalar.
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x1f\x7f\u0085\u2028\u2029\ufeff]/.test(s)) return true;
  return RESERVED.test(s) || NUMERIC.test(s) || TIMEY.test(s);
}

/** A string as a YAML scalar. JSON's double-quoted form is valid YAML. */
export function yamlString(s: string): string {
  return needsQuotes(s) ? JSON.stringify(s) : s;
}

function scalar(v: unknown): string {
  if (typeof v === 'string') return yamlString(v);
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : (Number.isNaN(v) ? '.nan' : v > 0 ? '.inf' : '-.inf');
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (v === null) return 'null';
  return yamlString(String(v));
}

const isMap = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

/** Keys with a value: `undefined` (and functions) are not config. */
const entriesOf = (o: Record<string, unknown>): Array<[string, unknown]> =>
  Object.entries(o).filter(([, v]) => v !== undefined && typeof v !== 'function');

/** A value that fits on the line it is introduced on. */
function inline(v: unknown): string | undefined {
  if (Array.isArray(v)) return v.length ? undefined : '[]';
  if (isMap(v)) return entriesOf(v).length ? undefined : '{}';
  return scalar(v);
}

/** The lines of a collection, each already indented by `indent` levels. */
function blockLines(v: unknown, indent: number): string[] {
  const pad = '  '.repeat(indent);
  const out: string[] = [];
  if (Array.isArray(v)) {
    for (const item of v) {
      const one = inline(item === undefined ? null : item);
      if (one !== undefined) { out.push(`${pad}- ${one}`); continue; }
      // A nested collection starts on the dash's own line: its first line
      // loses its padding and takes the dash, the rest keep theirs.
      const inner = blockLines(item, indent + 1);
      out.push(`${pad}- ${inner[0].slice(pad.length + 2)}`, ...inner.slice(1));
    }
    return out;
  }
  for (const [k, val] of entriesOf(v as Record<string, unknown>)) {
    const key = yamlString(k);
    const one = inline(val);
    if (one !== undefined) { out.push(`${pad}${key}: ${one}`); continue; }
    // A list under a key sits at the key's own indent plus one, like HA's
    // own YAML editor writes it.
    out.push(`${pad}${key}:`, ...blockLines(val, indent + 1));
  }
  return out;
}

/** A JSON-shaped value as block-style YAML. */
export function toYaml(value: unknown): string {
  const one = inline(value === undefined ? null : value);
  return one !== undefined ? one : blockLines(value, 0).join('\n');
}
