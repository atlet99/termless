# Library behaviour the code relies on

Checked against the installed sources in `node_modules`. Re-check when upgrading.

| Library | Fact | Consequence in this repository |
| --- | --- | --- |
| `openid-client` 6 | `authorizationCodeGrant(config, currentUrl, checks)` takes the callback URL and `pkceCodeVerifier`; the challenge comes from `calculatePKCECodeChallenge` | used so in `routes/auth`; a second, wrong helper was removed |
| `redis` (node-redis) 5 | emits `error` on failed reconnects and reconnects by itself | one client per process; never replace it on error |
| `redis` 5 | `SET` takes `{ condition: 'NX', expiration }` and returns `null` when not set | one-time TOTP codes |
| `argon2` 0.44 | has `hashLength`, no `saltLength` | the unknown option was removed |
| `@opentelemetry/exporter-trace-otlp-http` | reads `OTEL_EXPORTER_OTLP_ENDPOINT` and appends `/v1/traces`; an explicit `url` is used verbatim | the exporter is constructed without options |
| `@opentelemetry/instrumentation-pg` | `enhancedDatabaseReporting` attaches query parameters and results | left off |
| `@opentelemetry/sdk-node` | `pg` and `http` spans are exported from this ESM build (observed with a test collector) | no loader hook configured |
| `fastify` 5 | `forceCloseConnections: true` closes open streams on `close()`; call `reply.hijack()` before writing to `reply.raw` | event stream and shutdown |
| `@fastify/websocket` 11 | passes `options` to `ws`, whose default `maxPayload` is 100 MiB | limited to 1 MiB |
| `ws` in `injectWS` | the in-memory socket does not behave like TCP when the server closes | the shutdown test listens on a real port |
| `@fastify/type-provider-zod` 1 | `jsonSchemaTransform` is needed for zod schemas to appear in OpenAPI | bodies are declared in `route.schema` |
| `@fastify/swagger` | strips the `servers[0].url` base from paths | the server base is `/` |
| `react-resizable-panels` 4 | numeric sizes are pixels, strings are percentages | percentages as strings |
| Node `crypto` | without `authTagLength`, GCM accepts shortened tags | tag length fixed at 16 |
| `@hey-api/openapi-ts` 0.99 | needs TypeScript 5 next to it when run through `pnpm dlx` | pinned in `makefiles/openapi.mk` |
| `better-auth` 1.7 | `auth.api` calls need an `origin` header of `baseURL`; sign-in with two factors returns `twoFactorRedirect` and a cookie the second call must carry; `session.updateAge` must be below `expiresIn` | `auth/`, `routes/auth/` |
| `better-auth` memory adapter | deleting replaces the table array | `test/auth-store.ts` |

## opencode behind the egress proxy

Checked with opencode 1.19.6: its model list comes from `models.opencode.ai`. With only
`opencode.ai` allowed the proxy refused it, the interface still started, but Enter sent nothing and
the process grew to about 1.3 GB. With `.opencode.ai` allowed the free model answers and the
process stays near 630 MB. When a tool looks frozen, check
`~/.local/share/opencode/log/opencode.log` for `Proxy refused to open a tunnel`.

## Terminal search (`@xterm/addon-search` 0.16)

`onDidChangeResults` reports a position and a count only when `findNext`/`findPrevious` get
`decorations` (typings: `ISearchDecorationOptions`, colours as `#RRGGBB`). Decorations are proposed
API: without `allowProposedApi: true` on the terminal they throw. `clearDecorations()` removes them.

## Toasts (`sonner`)

`Toaster` takes `theme="light" | "dark" | "system"`; `system` follows the operating system, not the
page, so the dashboard passes the value of `data-theme`.

## TanStack Query 5: failed changes

`MutationCache`'s `onError` runs for every failed mutation; `mutation.options.onError` tells
whether the caller handles it. `queryClient.clear()` drops cached data when the account changes.

## Vite 8: code loaded on demand

When a dynamically imported file is gone (a deployment replaced it) Vite fires
`vite:preloadError` on `window` (`vite/client.d.ts`); `preventDefault()` stops the error from being
thrown. The dashboard then reloads, at most once a minute.
