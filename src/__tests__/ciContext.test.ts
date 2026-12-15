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

import { requestHeaderHook } from '../ciContext';

describe('requestHeaderHook', () => {
  it('adds SDK identification to every request and the OIDC token only to the run start', () => {
    const hook = requestHeaderHook({ sdkName: 'cloy-github-action', sdkVersion: '1.2.3', oidcToken: 'tok' });
    const start: Record<string, string> = {};
    hook('POST', '/runs', start);
    expect(start).toMatchObject({ 'X-Cloy-SDK-Name': 'cloy-github-action', 'X-Cloy-SDK-Version': '1.2.3', 'X-CI-OIDC-Token': 'tok' });
    const poll: Record<string, string> = {};
    hook('GET', '/runs/1', poll);
    expect(poll['X-Cloy-SDK-Name']).toBe('cloy-github-action');
    expect(poll['X-CI-OIDC-Token']).toBeUndefined();
  });
});
