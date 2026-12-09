
import { CloyClient } from '@cloy/sdk';

import { ENV_CLOY_API_KEY } from './config';

export function resolveApiKey(inputKey: string): string {
  return (inputKey || process.env[ENV_CLOY_API_KEY] || '').trim();
}

export function createCloyClient(options: {
  useOidc: boolean;
  credential: string;
  apiUrl: string;
  timeoutSec: number;
  maxWaitMs?: number;
  onRequest?: (method: string, path: string, headers: Record<string, string>) => void;
}): CloyClient {
  const { useOidc, credential, apiUrl, timeoutSec } = options;
  const clientConfig = {
    baseUrl: apiUrl,
    timeout: timeoutSec * 1000,
    maxWaitMs: options.maxWaitMs,
    onRequest: options.onRequest,
  };

  if (useOidc) {
    return new CloyClient({ apiKey: '', bearerToken: credential, ...clientConfig });
  }

  return new CloyClient({ apiKey: credential, ...clientConfig });
}
