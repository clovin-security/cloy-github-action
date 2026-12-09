
import * as core from '@actions/core';
import * as github from '@actions/github';
import { toMarkdown } from '@cloy/sdk';
import type { PipelineRunResult } from '@cloy/sdk';

import { PR_COMMENT_MARKER } from './config';

export async function postPrComment(result: PipelineRunResult, token: string): Promise<void> {
  try {
    if (!token) {
      core.warning('no github-token available — skipping PR comment');
      return;
    }

    const octokit = github.getOctokit(token);
    const { owner, repo } = github.context.repo;
    const prNumber = github.context.payload.pull_request?.number;
    if (!prNumber) return;

    const body = toMarkdown(result);
    const commentBody = `${PR_COMMENT_MARKER}\n${body}`;

    const comments = await octokit.paginate(octokit.rest.issues.listComments, {
      owner,
      repo,
      issue_number: prNumber,
      per_page: 100,
    });
    const existing = comments.find((c) => c.body?.includes(PR_COMMENT_MARKER));

    if (existing) {
      await octokit.rest.issues.updateComment({
        owner,
        repo,
        comment_id: existing.id,
        body: commentBody,
      });
      core.info(`\u{1F4AC} Updated existing PR comment #${existing.id}`);
    } else {
      await octokit.rest.issues.createComment({
        owner,
        repo,
        issue_number: prNumber,
        body: commentBody,
      });
      core.info('\u{1F4AC} Posted scan results as PR comment');
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    core.warning(`Failed to post PR comment: ${msg}`);
  }
}
