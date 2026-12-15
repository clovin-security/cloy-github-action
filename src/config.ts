
import pkg from '../package.json';

/** Sent as X-Cloy-SDK-Name / X-Cloy-SDK-Version; the version is read from package.json. */
export const ACTION_SDK_NAME = 'cloy-github-action';
export const ACTION_SDK_VERSION: string = pkg.version;

export const DEFAULT_API_URL = 'https://api.clovinsec.com';

export const ENV_CLOY_API_KEY = 'CLOY_API_KEY';
export const DEFAULT_FAIL_ON_SEVERITY = 'high';

export const OIDC_AUDIENCE = 'https://api.clovinsec.com';

export const REPORT_BASE_URL = 'https://app.clovinsec.com/pipeline/runs';

export const PR_COMMENT_MARKER = '<!-- cloy-security-scan -->';

export const SEVERITY_ORDER: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4,
  none: 5,
};

export const PRIVATE_HOST_PATTERNS = [
  /^(localhost|127\.|0\.0\.0\.0|::1$)/,
  /^10\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^169\.254\./,
  /^(metadata\.google\.internal|metadata\.internal)$/,
] as const;
