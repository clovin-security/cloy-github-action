import { describe, expect, it } from 'vitest';

import { annotationTarget, parseBoundedInt, parseFailOnSeverity, validateTarget } from '../inputs';

describe('validateTarget', () => {
  it('accepts public URLs and plain application names', () => {
    expect(validateTarget('https://example.com')).toBe('https://example.com');
    expect(validateTarget('my-app')).toBe('my-app');
  });

  it('rejects private, loopback and metadata hosts including IPv6 and scheme-less forms', () => {
    for (const t of [
      'http://localhost:3000',
      'https://127.0.0.1',
      'http://[::1]/x',
      'http://10.1.2.3',
      'https://192.168.0.5',
      'http://169.254.169.254/latest',
      'http://metadata.google.internal',
      '10.0.0.5',
      'localhost:8080',
    ]) {
      expect(() => validateTarget(t), t).toThrow(/private\/internal/);
    }
  });

  it('rejects an empty target', () => {
    expect(() => validateTarget('  ')).toThrow(/empty/);
  });
});

describe('parseBoundedInt', () => {
  it('uses the default when blank and parses valid numbers', () => {
    expect(parseBoundedInt('timeout', '', 600, 1, 86400)).toBe(600);
    expect(parseBoundedInt('timeout', ' 120 ', 600, 1, 86400)).toBe(120);
  });
  it('rejects NaN, fractions, and out-of-range values', () => {
    expect(() => parseBoundedInt('timeout', 'abc', 600, 1, 86400)).toThrow(/timeout/);
    expect(() => parseBoundedInt('timeout', '1.5', 600, 1, 86400)).toThrow(/timeout/);
    expect(() => parseBoundedInt('timeout', '0', 600, 1, 86400)).toThrow(/timeout/);
    expect(() => parseBoundedInt('max-iterations', '-3', 10, 1, 500)).toThrow(/max-iterations/);
    expect(() => parseBoundedInt('timeout', '999999', 600, 1, 86400)).toThrow(/timeout/);
  });
});

describe('parseFailOnSeverity', () => {
  it('is case-insensitive and defaults to high', () => {
    expect(parseFailOnSeverity('')).toBe('high');
    expect(parseFailOnSeverity(' Critical ')).toBe('critical');
    expect(parseFailOnSeverity('NONE')).toBe('none');
  });
  it('rejects unknown values', () => {
    expect(() => parseFailOnSeverity('severe')).toThrow(/fail-on-severity/);
  });
});

describe('annotationTarget', () => {
  it('returns a file and optional line for repo paths', () => {
    expect(annotationTarget('src/app.js')).toEqual({ file: 'src/app.js', startLine: 1 });
    expect(annotationTarget('src/app.js:42')).toEqual({ file: 'src/app.js', startLine: 42 });
  });
  it('returns undefined for URLs and empty locations', () => {
    expect(annotationTarget('https://example.com/login')).toBeUndefined();
    expect(annotationTarget('')).toBeUndefined();
    expect(annotationTarget(undefined)).toBeUndefined();
  });
});
