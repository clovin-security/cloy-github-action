import { DEFAULT_FAIL_ON_SEVERITY, PRIVATE_HOST_PATTERNS, SEVERITY_ORDER } from './config';

/** Rejects empty targets and private, loopback or metadata hosts, with or without a URL scheme. */
export function validateTarget(targetRaw: string): string {
  const target = targetRaw.trim();
  if (!target) throw new Error('target is empty');
  let hostname: string;
  try {
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(target) ? target : `http://${target}`;
    hostname = new URL(withScheme).hostname.toLowerCase().replace(/^\[|\]$/g, '');
  } catch {
    return target; // not URL-shaped: let the API validate it
  }
  if (PRIVATE_HOST_PATTERNS.some((p) => p.test(hostname))) {
    throw new Error(`Target '${hostname}' resolves to a private/internal address`);
  }
  return target;
}

export function parseBoundedInt(name: string, raw: string, def: number, min: number, max: number): number {
  const text = raw.trim();
  if (!text) return def;
  if (!/^\d+$/.test(text)) throw new Error(`Invalid ${name} '${raw}': must be a whole number`);
  const n = Number(text);
  if (n < min || n > max) throw new Error(`Invalid ${name} '${raw}': must be between ${min} and ${max}`);
  return n;
}

export function parseFailOnSeverity(raw: string): string {
  const value = (raw.trim() || DEFAULT_FAIL_ON_SEVERITY).toLowerCase();
  if (!(value in SEVERITY_ORDER)) {
    throw new Error(
      `Invalid fail-on-severity '${raw}'. Valid: ${Object.keys(SEVERITY_ORDER).filter((k) => k !== 'none').join(', ')}, none`,
    );
  }
  return value;
}

/** A finding location becomes a file annotation only when it is a repo path (not a URL). */
export function annotationTarget(location: string | undefined): { file: string; startLine: number } | undefined {
  const loc = (location ?? '').trim();
  if (!loc || /^[a-z][a-z0-9+.-]*:\/\//i.test(loc)) return undefined;
  const m = /^(.*):(\d+)$/.exec(loc);
  return m ? { file: m[1], startLine: Math.max(1, Number(m[2])) } : { file: loc, startLine: 1 };
}
