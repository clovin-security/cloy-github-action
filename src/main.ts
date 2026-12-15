
import * as core from '@actions/core';
import * as github from '@actions/github';
import * as fs from 'fs';
import * as path from 'path';
import { toMarkdown, toSarif, PERSONA_LABELS } from '@cloy/sdk';
import type { PipelineRunRequest, PipelineRunResult, PersonaType } from '@cloy/sdk';

import { createCloyClient, resolveApiKey } from './auth';
import { ciOriginMetadata, requestHeaderHook } from './ciContext';
import { ACTION_SDK_NAME, ACTION_SDK_VERSION, DEFAULT_API_URL, ENV_CLOY_API_KEY, OIDC_AUDIENCE, REPORT_BASE_URL, SEVERITY_ORDER } from './config';
import { parseBoundedInt, parseFailOnSeverity, validateTarget } from './inputs';
import { logFindings } from './logFindings';
import { postPrComment } from './prComment';

const VALID_PERSONAS = Object.keys(PERSONA_LABELS) as PersonaType[];
const VALID_SCAN_TYPES = ['full_scan', 'quick_scan', 'targeted', 'retest', 'recon', 'compliance_check'] as const;

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export async function run(): Promise<void> {
  try {
    const useOidc = core.getInput('oidc-auth') === 'true';
    let apiKey: string;

    if (useOidc) {
      core.info('🔑 Requesting GitHub OIDC token...');
      try {
        apiKey = await core.getIDToken(OIDC_AUDIENCE);
        core.setSecret(apiKey);
      } catch (err: unknown) {
        core.setFailed(
          `Failed to obtain OIDC token. Ensure the job has 'permissions: id-token: write' ` +
          `and the Cloy workspace has GitHub OIDC enabled. Details: ${getErrorMessage(err)}`,
        );
        return;
      }
    } else {
      apiKey = resolveApiKey(core.getInput('api-key'));
      if (!apiKey) {
        core.setFailed(
          `Either api-key input, ${ENV_CLOY_API_KEY} environment variable, or oidc-auth: true must be provided.`,
        );
        return;
      }
      core.setSecret(apiKey); // mask before anything else can log it
    }

    let target: string;
    try {
      target = validateTarget(core.getInput('target', { required: true }));
    } catch (err: unknown) {
      core.setFailed(`Invalid target: ${getErrorMessage(err)}`);
      return;
    }

    const personaRaw = core.getInput('persona') || 'pentester';
    if (!VALID_PERSONAS.includes(personaRaw as PersonaType)) {
      core.setFailed(`Invalid persona '${personaRaw}'. Valid: ${VALID_PERSONAS.join(', ')}`);
      return;
    }
    const persona = personaRaw as PersonaType;
    const scanTypeRaw = core.getInput('scan-type') || 'quick_scan';
    if (!VALID_SCAN_TYPES.includes(scanTypeRaw as typeof VALID_SCAN_TYPES[number])) {
      core.setFailed(`Invalid scan-type '${scanTypeRaw}'. Valid: ${VALID_SCAN_TYPES.join(', ')}`);
      return;
    }
    const scanType = scanTypeRaw;
    let maxIterations: number;
    let timeout: number;
    let failOnSeverity: string;
    try {
      maxIterations = parseBoundedInt('max-iterations', core.getInput('max-iterations'), 10, 1, 500);
      timeout = parseBoundedInt('timeout', core.getInput('timeout'), 600, 1, 86400);
      failOnSeverity = parseFailOnSeverity(core.getInput('fail-on-severity'));
    } catch (err: unknown) {
      core.setFailed(getErrorMessage(err));
      return;
    }
    const sarifFile = core.getInput('sarif-file');
    const commentOnPr = core.getInput('comment-on-pr') !== 'false';
    const apiUrl = core.getInput('api-url') || DEFAULT_API_URL;

    core.info(`\u{1F6E1}\uFE0F Clovin Security Scan starting...`);
    core.info(`   Agent: ${persona}`);
    core.info(`   Target: ${target}`);
    core.info(`   Scan type: ${scanType}`);
    core.info(`   Max iterations: ${maxIterations}`);

    // Only for a workspace whose CI/CD run policy requires the job's verified identity.
    const oidcAudience = core.getInput('oidc-audience').trim();
    let ciOidcToken = '';
    if (oidcAudience) {
      try {
        ciOidcToken = await core.getIDToken(oidcAudience);
        core.setSecret(ciOidcToken);
      } catch (err: unknown) {
        core.setFailed(
          `Failed to obtain the OIDC token for the run policy. Ensure the job has 'permissions: id-token: write'. ` +
          `Details: ${getErrorMessage(err)}`,
        );
        return;
      }
    }

    const cloy = createCloyClient({
      onRequest: requestHeaderHook({
        sdkName: ACTION_SDK_NAME,
        sdkVersion: ACTION_SDK_VERSION,
        oidcToken: ciOidcToken || undefined,
      }),
      useOidc,
      credential: apiKey,
      apiUrl,
      timeoutSec: timeout,
      maxWaitMs: (timeout + 60) * 1000,
    });

    try {
      const health = await cloy.health();
      core.info(`   API status: ${health.status} (v${health.version})`);
    } catch (err: unknown) {
      core.warning(`API health check failed — proceeding anyway: ${getErrorMessage(err)}`);
    }

    const request: PipelineRunRequest = {
      persona,
      target,
      maxIterations,
      timeout,
      metadata: {
        source: 'github-action',
        ...ciOriginMetadata(github.context.ref),
        scanType,
        repository: `${github.context.repo.owner}/${github.context.repo.repo}`,
        ref: github.context.ref,
        sha: github.context.sha,
        workflow: github.context.workflow,
        runNumber: github.context.runNumber,
        actor: github.context.actor,
        eventName: github.context.eventName,
      },
    };

    core.info(`\u{1F680} Starting ${persona} scan on ${target}...`);

    const scanPromise = cloy.runAndWait(request, (status) => {
      core.info(
        `   [${status.status}] Progress: ${status.progress}% | Findings: ${status.findingsCount}` +
          (status.currentPhase ? ` | Phase: ${status.currentPhase}` : ''),
      );
    });

    const timeoutMs = (timeout + 120) * 1000;
    let timer: NodeJS.Timeout | undefined;
    let result: PipelineRunResult;
    try {
      result = await Promise.race([
        scanPromise,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`Scan timed out after ${timeout + 120}s`)), timeoutMs);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer); // a live timer would hold the action process open after the scan ends
    }

    core.info(`\u2705 Scan completed in ${Math.round(result.duration / 1000)}s`);

    core.setOutput('run-id', result.runId);
    core.setOutput('status', result.status);
    core.setOutput('findings-total', String(result.summary.total));
    core.setOutput('findings-critical', String(result.summary.critical));
    core.setOutput('findings-high', String(result.summary.high));
    core.setOutput('findings-medium', String(result.summary.medium));
    core.setOutput('report-url', `${REPORT_BASE_URL}/${result.runId}`);

    if (sarifFile) {
      const workspaceDir = path.resolve(process.env.GITHUB_WORKSPACE || process.cwd());
      const resolvedSarif = path.resolve(workspaceDir, sarifFile);
      if (!resolvedSarif.startsWith(workspaceDir + path.sep) && resolvedSarif !== workspaceDir) {
        core.setFailed(`sarif-file path traversal detected: '${sarifFile}'`);
        return;
      }
      const sarif = toSarif(result);
      fs.mkdirSync(path.dirname(resolvedSarif), { recursive: true });
      fs.writeFileSync(resolvedSarif, JSON.stringify(sarif, null, 2));
      core.setOutput('sarif-path', resolvedSarif);
      core.info(`\u{1F4C4} SARIF written to ${resolvedSarif}`);
    }

    if (commentOnPr && github.context.eventName === 'pull_request') {
      await postPrComment(result, core.getInput('github-token') || process.env.GITHUB_TOKEN || '');
    }

    const markdown = toMarkdown(result);
    await core.summary.addRaw(markdown).write();

    logFindings(result);

    if (failOnSeverity !== 'none') {
      const thresholdOrder = SEVERITY_ORDER[failOnSeverity];
      const unknownSeverity = result.findings.filter((f) => !(f.severity in SEVERITY_ORDER));
      if (unknownSeverity.length > 0) {
        core.setFailed(
          `Fail-closed: ${unknownSeverity.length} finding(s) have unknown severity values`,
        );
        return;
      }
      const breaching = result.findings.filter(
        (f) => SEVERITY_ORDER[f.severity] <= thresholdOrder,
      );
      if (breaching.length > 0) {
        core.setFailed(
          `\u274C ${breaching.length} finding(s) at or above '${failOnSeverity}' severity. ` +
            `Critical: ${result.summary.critical}, High: ${result.summary.high}, ` +
            `Medium: ${result.summary.medium}, Low: ${result.summary.low}`,
        );
      }
    }
  } catch (err: unknown) {
    core.setFailed(`Cloy scan failed: ${getErrorMessage(err)}`);
  }
}
