# Migration of authentication to better-auth

Goal: replace the self-written login code with [better-auth](https://www.better-auth.com) (MIT,
pinned to 1.7.29). Behaviour was read in its installed sources.

## Findings

| Topic | better-auth | What we do |
| --- | --- | --- |
| Passwords | scrypt by default, `password.hash`/`verify` replaceable | argon2id stays, existing hashes work |
| Sessions | database table `session` | model `AuthSession`: `Session` is a terminal session |
| Two factors | `twoFactor` plugin, encrypted backup codes, lockout | used; a TOTP code is additionally burnt in Redis, the plugin accepts it again |
| Forced password change | not provided | `mustChangePassword` and its API gate stay ours |
| Admin plugin | includes impersonation | not used: an ADMIN must not act as another user |
| HTTP handler | mounts its own routes | not mounted: our `/auth/*` routes call `auth.api`, so dashboard, CLI, rate limits and audit keep their contract |
| Sign-up | enabled by default | `disableSignUp` |
| Telemetry | off unless enabled | set to `false` explicitly |

## What changed for users

- Everybody signs in again. Two factors enabled before the migration are not carried over.
- The login cookie is `termless.session_token`; the CLI sends the token as `Bearer`.
- Backup codes are generated when the setup starts and shown once the first code is confirmed.
  Switching two factors off needs the password only (the plugin's contract).
- Enabling, disabling and changing the password replace the login: other terminals of that user close.
- Single sign-on creates a new account only for `OIDC_ALLOWED_EMAILS`.

## State

| Step | Contents | State |
| --- | --- | --- |
| 1 | Dependency, tables, backfill of password and OIDC accounts, account operations, database tests | done |
| 2 | `/auth/*` on better-auth; session lookup in `plugins/auth.ts`; password gate, origin check, rate limits, audit | done |
| 3 | Terminals end when the login ends (`closeWhenLoggedOut` watches `AuthSession`) | done |
| 4 | Dashboard and CLI (unchanged contract, two-factor settings adjusted) | done |
| 5 | Admin routes: create, delete, force logout, 2FA reset | done |
| 6 | SSO (OIDC, including Google) with an allowlist for new accounts; the flow stays on `openid-client` | done |
| 7 | Own session and TOTP code removed from `packages/auth` | done |
| 8 | Drop the unused columns `passwordHash`, `totp*` of `User` | open: after a release that is not rolled back |

Rolling back: the old columns are untouched, so the previous release works with the old passwords.
Passwords changed after the migration live only in `Account`.

## Verification

```bash
sh hack/test-db.sh    # throwaway PostgreSQL, migrations, database tests
```
