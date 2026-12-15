import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  inputs: {} as Record<string, string>,
  client: { health: vi.fn(), runAndWait: vi.fn() },
  ctor: vi.fn(),
}));

vi.mock('@actions/core', () => ({
  getInput: vi.fn((name: string) => h.inputs[name] ?? ''),
  getIDToken: vi.fn(async () => 'oidc-jwt'),
  setSecret: vi.fn(),
  setFailed: vi.fn(),
  setOutput: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  summary: { addRaw: vi.fn(() => ({ write: vi.fn(async () => undefined) })) },
}));
vi.mock('@actions/github', () => ({
  context: {
    ref: 'refs/heads/main', sha: 's', workflow: 'w', runNumber: 1, actor: 'a', eventName: 'push',
    repo: { owner: 'o', repo: 'r' }, payload: {},
  },
  getOctokit: vi.fn(),
}));
vi.mock('@cloy/sdk', () => ({
  PERSONA_LABELS: { pentester: 'Pentester', compliance: 'Compliance' },
  toMarkdown: vi.fn(() => 'MD'),
  toSarif: vi.fn(() => ({ version: '2.1.0' })),
}));
vi.mock('../auth', async (orig) => {
  const real = await orig<typeof import('../auth')>();
  return { ...real, createCloyClient: vi.fn((o: unknown) => { h.ctor(o); return h.client; }) };
});
vi.mock('../prComment', () => ({ postPrComment: vi.fn() }));

import * as core from '@actions/core';

import pkg from '../../package.json';
import { run } from '../main';

const summary = (over = {}) => ({ total: 0, critical: 0, high: 0, medium: 0, low: 0, info: 0, ...over });
const result = (findings: Array<{ severity: string; title: string }> = [], s = summary()) =>
  ({ runId: 'run1', status: 'completed', duration: 1000, findings, summary: s });

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.CLOY_API_KEY;
  h.inputs = { 'api-key': 'cloy_test_SECRETKEY', target: 'https://example.com', persona: 'pentester' };
  h.client.health.mockResolvedValue({ status: 'ok', version: '1' });
  h.client.runAndWait.mockResolvedValue(result());
});

const allLogged = () =>
  JSON.stringify([
    ...vi.mocked(core.info).mock.calls,
    ...vi.mocked(core.warning).mock.calls,
    ...vi.mocked(core.setFailed).mock.calls,
    ...vi.mocked(core.setOutput).mock.calls,
  ]);

describe('run', () => {
  it('masks the key, never logs it, and passes on a clean scan', async () => {
    await run();
    expect(core.setSecret).toHaveBeenCalledWith('cloy_test_SECRETKEY');
    expect(core.setFailed).not.toHaveBeenCalled();
    expect(allLogged()).not.toContain('SECRETKEY');
    expect(core.setOutput).toHaveBeenCalledWith('run-id', 'run1');
  });

  it('identifies the action with SDK name and the package.json version on every request', async () => {
    await run();
    const opts = h.ctor.mock.calls[0][0] as { onRequest: (m: string, p: string, hd: Record<string, string>) => void };
    const headers: Record<string, string> = {};
    opts.onRequest('GET', '/runs/x', headers);
    expect(headers['X-Cloy-SDK-Name']).toBe('cloy-github-action');
    expect(headers['X-Cloy-SDK-Version']).toBe(pkg.version);
  });

  it('fails closed when no credential is provided', async () => {
    h.inputs['api-key'] = '';
    await run();
    expect(core.setFailed).toHaveBeenCalledWith(expect.stringContaining('must be provided'));
    expect(h.client.runAndWait).not.toHaveBeenCalled();
  });

  it('uses OIDC without an api key and masks the token', async () => {
    h.inputs = { 'oidc-auth': 'true', target: 'https://example.com' };
    await run();
    expect(core.setSecret).toHaveBeenCalledWith('oidc-jwt');
    expect(h.ctor).toHaveBeenCalledWith(expect.objectContaining({ useOidc: true, credential: 'oidc-jwt' }));
    expect(core.setFailed).not.toHaveBeenCalled();
  });

  it('rejects private targets, bad personas and bad scan types before any API call', async () => {
    for (const [k, v] of [['target', 'http://10.0.0.5'], ['persona', 'nope'], ['scan-type', 'bogus']]) {
      vi.clearAllMocks();
      h.inputs = { 'api-key': 'cloy_test_k', target: 'https://example.com', [k]: v };
      await run();
      expect(core.setFailed).toHaveBeenCalledTimes(1);
      expect(h.client.runAndWait).not.toHaveBeenCalled();
    }
  });

  it('fails the job when findings reach the threshold', async () => {
    h.client.runAndWait.mockResolvedValue(result([{ severity: 'high', title: 't' }], summary({ total: 1, high: 1 })));
    await run();
    expect(core.setFailed).toHaveBeenCalledWith(expect.stringContaining('1 finding(s) at or above'));
  });

  it('does not fail on findings below the threshold, and fails closed on unknown severity', async () => {
    h.client.runAndWait.mockResolvedValue(result([{ severity: 'low', title: 't' }], summary({ total: 1, low: 1 })));
    await run();
    expect(core.setFailed).not.toHaveBeenCalled();

    h.client.runAndWait.mockResolvedValue(result([{ severity: 'weird', title: 't' }]));
    await run();
    expect(core.setFailed).toHaveBeenCalledWith(expect.stringContaining('unknown severity'));
  });

  it('reports a failed scan without leaking the key', async () => {
    h.client.runAndWait.mockRejectedValue(new Error('boom'));
    await run();
    expect(core.setFailed).toHaveBeenCalledWith('Cloy scan failed: boom');
    expect(allLogged()).not.toContain('SECRETKEY');
  });
});
