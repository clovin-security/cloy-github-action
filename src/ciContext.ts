/** What the server-side CI/CD run policy reads: which platform and branch a run comes from, and the job's OIDC token. */

/** Branch name for a branch ref; undefined for tag and pull-request merge refs, which are not branches. */
export function branchOf(ref: string | undefined): string | undefined {
  const prefix = 'refs/heads/';
  return ref && ref.startsWith(prefix) ? ref.slice(prefix.length) : undefined;
}

export function ciOriginMetadata(ref: string | undefined): { ciPlatform: 'github'; branch?: string } {
  const branch = branchOf(ref);
  return branch ? { ciPlatform: 'github', branch } : { ciPlatform: 'github' };
}

/** Request hook that sends the job's OIDC token with the run start only. */
export function oidcHeaderHook(token: string) {
  return (method: string, path: string, headers: Record<string, string>): void => {
    if (method === 'POST' && path === '/runs') headers['X-CI-OIDC-Token'] = token;
  };
}

/** Identification headers sent with every request, so the server can tell this action from other SDK users. */
export const SDK_NAME_HEADER = 'X-Cloy-SDK-Name';
export const SDK_VERSION_HEADER = 'X-Cloy-SDK-Version';

/** Request hook: identifies the action on every request, then applies the OIDC run-start hook when a token is given. */
export function requestHeaderHook(options: { sdkName: string; sdkVersion: string; oidcToken?: string }) {
  const oidc = options.oidcToken ? oidcHeaderHook(options.oidcToken) : undefined;
  return (method: string, path: string, headers: Record<string, string>): void => {
    headers[SDK_NAME_HEADER] = options.sdkName;
    headers[SDK_VERSION_HEADER] = options.sdkVersion;
    oidc?.(method, path, headers);
  };
}
