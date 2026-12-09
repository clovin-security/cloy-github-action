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
