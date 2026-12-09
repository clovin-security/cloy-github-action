
import * as core from '@actions/core';

import type { PipelineRunResult } from '@cloy/sdk';

import { annotationTarget } from './inputs';

export function logFindings(result: PipelineRunResult): void {
  const { findings, summary } = result;
  core.info('');
  core.info(`\u{1F4CB} Findings Summary: ${summary.total} total`);
  core.info(`   \u{1F534} Critical: ${summary.critical}`);
  core.info(`   \u{1F7E0} High:     ${summary.high}`);
  core.info(`   \u{1F7E1} Medium:   ${summary.medium}`);
  core.info(`   \u{1F535} Low:      ${summary.low}`);
  core.info(`   \u26AA Info:    ${summary.info}`);
  core.info('');

  for (const f of findings) {
    if (f.location) {
      core.info(`   [${f.severity.toUpperCase()}] ${f.title} — ${f.location}`);
    } else {
      core.info(`   [${f.severity.toUpperCase()}] ${f.title}`);
    }

    const where = annotationTarget(f.location);
    if (where && (f.severity === 'critical' || f.severity === 'high')) {
      const annotation = {
        title: `[Cloy] ${f.title}`,
        file: where.file,
        startLine: where.startLine,
      };
      if (f.severity === 'critical') {
        core.error(f.description || f.title, annotation);
      } else {
        core.warning(f.description || f.title, annotation);
      }
    }
  }
}
