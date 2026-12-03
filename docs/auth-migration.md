# Migration of authentication to better-auth

Goal: replace the self-written login code with [better-auth](https://www.better-auth.com) (MIT,
pinned to 1.7.29). Behaviour was read in its installed sources.

## Findings

| Topic | better-auth | Consequence |
| --- | --- | --- |
| Passwords | scrypt by default, `password.hash`/`verify` replaceable | argon2id stays, existing hashes work |
| Sessions | database table `session` | model `AuthSession`: `Session` is a terminal session |
| Two factors | `twoFactor` plugin, backup codes can be stored encrypted | replaces our TOTP code and backup codes |
| Forced password change | not provided | `mustChangePassword` and its API gate stay ours |
| Admin plugin | includes impersonation | not used: an ADMIN must not act as another user |
| Sign-up | enabled by default | `disableSignUp`: accounts are created by an administrator |
| Telemetry | off unless enabled | set to `false` explicitly |

## Steps

| Step | Contents | State |
| --- | --- | --- |
| 1 | Dependency, tables, backfill of password and OIDC accounts, configured instance, database test | done |
| 1b | Account operations the routes need (create, end sessions, 2FA reset, CLI token), tested on PostgreSQL | done |
| 2 | Route `/auth/*` to better-auth; session lookup in `plugins/auth.ts`; keep the password gate, origin check, rate limits, audit | open |
| 3 | Terminals end when the login ends: `closeWhenRevoked` watches `AuthSession` instead of the Redis key | open |
| 4 | Dashboard (better-auth client) and CLI (`bearer` plugin) | open |
| 5 | Admin routes: create, delete, force logout, 2FA reset | open |
| 6 | Google sign-in with an allowlist of addresses; OIDC through `generic-oauth` | open |
| 7 | Remove `packages/auth` sessions and TOTP, drop the old columns | open |

Until step 2 the instance is not routed: the running application is unchanged.

## Open points

- Existing TOTP secrets are encrypted in our own format and are not carried over: users with two
  factors enrol again.
- Everybody signs in again when step 2 is deployed.
- API tokens (`ttls_`) stay as they are until their plugin has been evaluated.
- Step 2 needs its own secret, `BETTER_AUTH_SECRET`, in `.env` and in `make env`.

## Verification

```bash
sh hack/test-db.sh    # throwaway PostgreSQL, migrations, database tests
```
