import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@cloy/sdk', () => ({ CloyClient: vi.fn() }));

import { CloyClient } from '@cloy/sdk';

import { createCloyClient, resolveApiKey } from '../auth';

describe('resolveApiKey', () => {
  const saved = process.env.CLOY_API_KEY;
  afterEach(() => {
    if (saved === undefined) delete process.env.CLOY_API_KEY;
    else process.env.CLOY_API_KEY = saved;
  });

  it('prefers the input over the environment variable and trims it', () => {
    process.env.CLOY_API_KEY = 'cloy_test_env';
    expect(resolveApiKey('  cloy_test_input \n')).toBe('cloy_test_input');
  });

  it('falls back to the environment variable', () => {
    process.env.CLOY_API_KEY = ' cloy_test_env ';
    expect(resolveApiKey('')).toBe('cloy_test_env');
  });

  it('returns an empty string when neither is set (caller fails closed)', () => {
    delete process.env.CLOY_API_KEY;
    expect(resolveApiKey('')).toBe('');
  });
});

describe('createCloyClient', () => {
  afterEach(() => vi.clearAllMocks());
  const hook = vi.fn();

  it('uses the api key for key auth and converts the timeout to milliseconds', () => {
    createCloyClient({ useOidc: false, credential: 'cloy_test_k', apiUrl: 'https://a.example', timeoutSec: 30, onRequest: hook });
    expect(CloyClient).toHaveBeenCalledWith({
      apiKey: 'cloy_test_k',
      baseUrl: 'https://a.example',
      timeout: 30000,
      maxWaitMs: undefined,
      onRequest: hook,
    });
  });

  it('sends the OIDC token as a bearer token with an empty api key', () => {
    createCloyClient({ useOidc: true, credential: 'jwt', apiUrl: 'https://a.example', timeoutSec: 5, maxWaitMs: 9000 });
    expect(CloyClient).toHaveBeenCalledWith(
      expect.objectContaining({ apiKey: '', bearerToken: 'jwt', maxWaitMs: 9000, timeout: 5000 }),
    );
  });
});
