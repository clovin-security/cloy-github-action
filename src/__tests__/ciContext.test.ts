import { describe, expect, it } from 'vitest';

import { ciOriginMetadata, oidcHeaderHook } from '../ciContext';

describe('CI run policy context', () => {
  it('declares the platform and only real branches', () => {
    expect(ciOriginMetadata('refs/heads/release/1')).toEqual({ ciPlatform: 'github', branch: 'release/1' });
    expect(ciOriginMetadata('refs/tags/v1')).toEqual({ ciPlatform: 'github' });
    expect(ciOriginMetadata('refs/pull/2/merge')).toEqual({ ciPlatform: 'github' });
  });

  it('adds the OIDC header to the run start and nowhere else', () => {
    const hook = oidcHeaderHook('t');
    const start: Record<string, string> = {};
    const read: Record<string, string> = {};
    hook('POST', '/runs', start);
    hook('GET', '/runs/1', read);
    expect(start['X-CI-OIDC-Token']).toBe('t');
    expect(read).toEqual({});
  });
});
