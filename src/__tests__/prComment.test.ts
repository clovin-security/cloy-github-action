import { beforeEach, describe, expect, it, vi } from 'vitest';

const listComments = vi.fn();
const updateComment = vi.fn();
const createComment = vi.fn();
const paginate = vi.fn();
const github = vi.hoisted(() => ({
  context: { repo: { owner: 'o', repo: 'r' }, payload: {} as { pull_request?: { number: number } } },
}));

vi.mock('@actions/core', () => ({ info: vi.fn(), warning: vi.fn() }));
vi.mock('@actions/github', () => ({
  context: github.context,
  getOctokit: vi.fn(() => ({
    paginate,
    rest: { issues: { listComments, updateComment, createComment } },
  })),
}));
vi.mock('@cloy/sdk', () => ({ toMarkdown: vi.fn(() => 'RESULTS') }));

import * as core from '@actions/core';

import { PR_COMMENT_MARKER } from '../config';
import { postPrComment } from '../prComment';

const result = {} as never;

beforeEach(() => {
  vi.clearAllMocks();
  github.context.payload = { pull_request: { number: 7 } };
  paginate.mockResolvedValue([]);
});

describe('postPrComment', () => {
  it('warns and skips without a token', async () => {
    await postPrComment(result, '');
    expect(core.warning).toHaveBeenCalledWith(expect.stringContaining('skipping PR comment'));
    expect(createComment).not.toHaveBeenCalled();
  });

  it('does nothing outside a pull request', async () => {
    github.context.payload = {};
    await postPrComment(result, 'tok');
    expect(paginate).not.toHaveBeenCalled();
    expect(createComment).not.toHaveBeenCalled();
  });

  it('creates a comment carrying the marker when none exists', async () => {
    await postPrComment(result, 'tok');
    expect(createComment).toHaveBeenCalledWith({
      owner: 'o', repo: 'r', issue_number: 7, body: `${PR_COMMENT_MARKER}\nRESULTS`,
    });
    expect(updateComment).not.toHaveBeenCalled();
  });

  it('updates the existing marked comment instead of adding another', async () => {
    paginate.mockResolvedValue([{ id: 1, body: 'hi' }, { id: 2, body: `${PR_COMMENT_MARKER} old` }]);
    await postPrComment(result, 'tok');
    expect(updateComment).toHaveBeenCalledWith(expect.objectContaining({ comment_id: 2 }));
    expect(createComment).not.toHaveBeenCalled();
  });

  it('turns an API failure into a warning and never throws', async () => {
    paginate.mockRejectedValue(new Error('403 forbidden'));
    await expect(postPrComment(result, 'tok')).resolves.toBeUndefined();
    expect(core.warning).toHaveBeenCalledWith('Failed to post PR comment: 403 forbidden');
  });
});
