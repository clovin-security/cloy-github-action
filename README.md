# Clovin Security Scan (GitHub Action)

Run AI security agents from [Clovin Security](https://www.clovinsec.com) against a target as part of your CI/CD pipeline. The action starts a scan, waits for it to finish, writes a job summary, optionally comments on the pull request and writes SARIF for GitHub Code Scanning, and fails the job when findings reach the severity you set.

## Quick start

```yaml
name: Security scan
on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read
  pull-requests: write      # only needed for the PR comment
  security-events: write    # only needed to upload SARIF to Code Scanning

jobs:
  cloy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: clovin-security/cloy-github-action@v1
        id: scan
        with:
          api-key: ${{ secrets.CLOY_API_KEY }}
          target: https://staging.example.com
          persona: pentester
          scan-type: quick_scan
          fail-on-severity: high
          sarif-file: cloy.sarif
      - uses: github/codeql-action/upload-sarif@v3
        if: always() && hashFiles('cloy.sarif') != ''
        with:
          sarif_file: cloy.sarif
```

Pin to the major tag (`@v1`) to receive fixes, or to a full commit SHA for the strictest supply-chain posture.

## Authentication

**Recommended: GitHub OIDC (no stored secret).** The job exchanges its short-lived GitHub identity token for access, so there is no key to leak or rotate. Enable GitHub OIDC for your Cloy workspace, then:

```yaml
permissions:
  contents: read
  id-token: write

steps:
  - uses: clovin-security/cloy-github-action@v1
    with:
      oidc-auth: true
      target: https://staging.example.com
```

**Alternative: API key.** Store a Cloy API key (`cloy_live_...` or `cloy_test_...`) as a repository or environment secret named `CLOY_API_KEY` and pass it with `api-key: ${{ secrets.CLOY_API_KEY }}`.

API key hygiene:

- Pass the key only through `secrets.*`. Never write it in the workflow file, a script argument or a log line; the action never prints it and registers it with the runner as a secret so it is masked.
- Use a key limited to the scans you need, scope it to the repository or an environment, and rotate it on a schedule.
- Do not pass the key to untrusted steps or to workflows triggered by forks.

Every request from the action carries the headers `X-Cloy-SDK-Name: cloy-github-action` and `X-Cloy-SDK-Version` (the action version), so you can recognise its traffic in your logs.

## Inputs

| Input | Default | Description |
| --- | --- | --- |
| `api-key` | none | Cloy API key. Required unless `oidc-auth` is `true`. Falls back to the `CLOY_API_KEY` environment variable. |
| `oidc-auth` | `false` | Authenticate with the GitHub OIDC token instead of an API key. Needs `id-token: write`. |
| `oidc-audience` | none | Audience from your workspace's CI/CD run policy card. Sends the job's OIDC token with the run so a policy requiring a verified identity accepts it. Needs `id-token: write`. |
| `target` | required | Public URL or application name to scan. Private and internal addresses are rejected. |
| `persona` | `pentester` | Agent to run: `pentester`, `socAnalyst`, `redTeamer`, `securityArchitect`, `securityResearcher`, `compliance`, `malwareAnalyst`, `forensics`, `threatIntel`, `aiSecurity`, `cloudSecurity`, `threatHunter`, `secureCodeReview`, `secOpsManager`, `riskManager`, `incidentResponder`, `personalSecurity`, `vciso`. |
| `scan-type` | `quick_scan` | `full_scan`, `quick_scan`, `targeted`, `retest`, `recon`, `compliance_check`. |
| `max-iterations` | `10` | Agent iterations, 1 to 500. Higher means a deeper scan. |
| `timeout` | `600` | Scan timeout in seconds, 1 to 86400. |
| `fail-on-severity` | `high` | Fail the job at or above this severity: `critical`, `high`, `medium`, `low`, `info`, or `none`. |
| `sarif-file` | none | Path (inside the workspace) to write SARIF to. |
| `comment-on-pr` | `true` | Post or update one results comment on pull requests. |
| `github-token` | `${{ github.token }}` | Token for the PR comment. Needs `pull-requests: write`. |
| `api-url` | `https://api.clovinsec.com` | Change only for a dedicated or self-hosted deployment. |

## Outputs

| Output | Description |
| --- | --- |
| `run-id` | Cloy pipeline run ID |
| `status` | Final scan status |
| `findings-total` | Total findings |
| `findings-critical` | Critical findings |
| `findings-high` | High findings |
| `findings-medium` | Medium findings |
| `sarif-path` | Absolute path of the SARIF file, when `sarif-file` is set |
| `report-url` | Link to the full report in the Cloy dashboard |

## Permissions and least privilege

- Set `permissions:` explicitly. The action itself needs only `contents: read`; add `pull-requests: write` for the PR comment, `security-events: write` for SARIF upload, and `id-token: write` only when using OIDC.
- Store the API key as a secret scoped to the repository or an environment, never in the workflow file. Use a key limited to the scans you need and rotate it on a schedule.
- Pull requests from forks do not receive secrets or a write token; the action will report a failed scan or skip the comment there. Run scans on `push` or on trusted branches.
- Scan only systems you own or are authorised to test.

## Behaviour notes

- The job fails when any finding is at or above `fail-on-severity`, when a finding has an unknown severity, or when the scan fails or times out.
- High and critical findings whose location is a repository path become file annotations; URL locations are listed in the log and summary only.
- The API key and OIDC tokens are registered as secrets so they are masked in logs.

## Runtime

The action runs on the Node.js 24 runtime provided by GitHub-hosted runners (`runs.using: node24`). Self-hosted runners need a runner version that supports Node 24.

## Development

```bash
npm ci
npm test
npm run lint
npm run build   # regenerates dist/, which must be committed
```

## License

MIT. See [LICENSE](LICENSE).
