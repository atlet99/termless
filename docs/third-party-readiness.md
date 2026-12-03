# Before the first outside user

## Claude Code terms

From [Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance) (read the current
page; it can change):

- Running Claude Code inside your own product requires agreeing to Anthropic's Commercial Terms of
  Service, unless agreed otherwise.
- Do not modify the binary, and do not remove or restrict its authentication methods.
- Do not pay for, resell or intermediate Claude usage for end users: each one authenticates with
  their own API key, subscription or third-party provider credential.
- Do not offer a claude.ai login in your own interface.
- Do not use the Claude or Anthropic names or logos in your product or company name.

How Termless fits: the workspace image installs the unmodified npm package; users add their own
keys under Env Vars or sign in inside the CLI; no shared key is passed to containers. Accepting the
terms is an action of the operator and is **not done**. Check the terms of the other tools you ship
(OpenCode and any model provider) the same way.

## Checklist

| Item | State |
| --- | --- |
| Commercial Terms accepted | operator |
| `userns-remap` enabled ([isolation.md](isolation.md)) | operator, untested by the project |
| `WORKSPACE_RUNTIME=runsc` | operator, untested by the project |
| `make verify-isolation` passes on the production host | operator |
| Disk quotas on the Docker data root | operator, `hack/xfs-quota.sh` |
| TLS with a domain (`SITE_ADDRESS`) | operator |
| `ADMIN_IP_ALLOWLIST` set | operator |
| Review of `infra/egress/allowlist.txt` | operator |
| `packages` profile (roles OPERATOR/ADMIN) only for trusted people | policy |
| Retention periods and privacy notice ([data-retention.md](data-retention.md)) | operator |
| Off-host, encrypted, rotated backups and a tested restore | operator |
| External penetration test | operator |

## Penetration test scope

Use [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/) as the
baseline and ask for these in particular:

1. Escape from a user container, in both profiles.
2. Reaching the runner, database, Redis, host or metadata service from a container, including
   through the egress proxy (DNS rebinding, `CONNECT` abuse).
3. Access to another user's terminal, recording, files or variables, including share and invite
   links and their revocation.
4. Authentication: optional TOTP (decide whether to require it for privileged roles),
   OIDC account linking, session revocation, API tokens.
5. Webhook server-side request forgery.
6. Denial of service by one tenant against others: processes, memory, disk, recordings, requests.

## Known gaps

- Pending webhook retries are lost when the API restarts.
- No per-user quota on network traffic.
- Audit entries are ordinary database rows: an administrator with database access can alter them.
- CI scans dependencies and secrets; container images are not scanned.
