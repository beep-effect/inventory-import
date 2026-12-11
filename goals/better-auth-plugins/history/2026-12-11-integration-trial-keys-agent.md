---
type: History
title: "API Key and Agent Auth hosted checks (step 17)"
description: "Hosted auth-integration.yml run 48844541450 proof for step 17 (trial-keys and trial-agent) after PR #1733 and PR #1734, PostgreSQL-only store scope for Agent Auth, and verified teardown."
---

# API Key and Agent Auth hosted checks (step 17)

On 2026-12-11, `auth-integration.yml` (`proof=plugin-checks`) passed all three jobs on `main` (`cf86b9b48f28e01ee2de6aff70b7ce408d899c3b`) in run [`48844541450`](https://github.com/beep-effect/inventory-import/actions/runs/48844541450), completing the hosted proof for Step 17 (`API Key` and `Agent Auth`) per [the Step 17 scope decision](../decisions/2026-12-11-step-17-api-key-route-and-agent-auth.md).

## Implementation landed before this run

- **API Key (PR [#1733](https://github.com/beep-effect/inventory-import/pull/1733), `a5c1ccf68137b9f44db39b3495ffde7bcaadeed5`):** Mounted the read-only API-key items route and extended `bun run --silent beep app auth trial-keys` to verify Prairie organization-key reads, Northline cross-organization refusal, rotated-key refusal, removed-key refusal, and personal-key reads/refusals.
- **Agent Auth (PR [#1734](https://github.com/beep-effect/inventory-import/pull/1734), `cf86b9b48f28e01ee2de6aff70b7ce408d899c3b`):** Installed `@better-auth/agent-auth@0.6.2` (with `better-call` deduplicated to `1.4.6`), composed the read-only `list_items` capability on the PostgreSQL authentication store with single-organization constraint enforcement and a default 3600-second grant TTL when `ttl` is omitted, exposed `/.well-known/agent-configuration`, added PostgreSQL migration `20261211170000_agent_auth`, and added `bun run --silent beep app auth trial-agent` alongside `packages/access/host/test/AgentAuth.slow.test.ts`.
- **Store scope:** Agent Auth is registered on the PostgreSQL authentication store only (`PluginStores.Enum.Postgres`), backed by `20261211170000_agent_auth`. The D1 authentication construction does not register Agent Auth or add D1 Agent Auth tables, so `/.well-known/agent-configuration` and `/api/auth/agent/*` return HTTP `404` on D1.
- **Screens:** API Key and Agent Auth screens (`access-web`) were not seen on screen in this run; the hosted proof covers the live integration stage API routes (`trial-keys` and `trial-agent`), and `packages/access/host/test/AgentAuth.slow.test.ts` proves the default 3600-second grant expiry when `ttl` is omitted.

## Hosted run `48844541450`

- Workflow: `auth-integration.yml` (`proof=plugin-checks`) at revision `cf86b9b48f28e01ee2de6aff70b7ce408d899c3b`
- Job 1 ([`150193229126`](https://github.com/beep-effect/inventory-import/actions/runs/48844541450/job/150193229126)): `Verify trial provider accounts` — `success` (`18:11:31Z`–`18:12:04Z`)
- Job 2 ([`150193620358`](https://github.com/beep-effect/inventory-import/actions/runs/48844541450/job/150193620358)): `Apply the integration stage and run its plugin checks` — `success` (`18:12:07Z`–`18:29:55Z`)
- Job 3 ([`150205245078`](https://github.com/beep-effect/inventory-import/actions/runs/48844541450/job/150205245078)): `Remove the dedicated stage and verify its resource IDs` — `success` (`18:29:58Z`–`18:31:52Z`)

### Observed checks (step 17)

1. **`bun run --silent beep app auth trial-keys`** (`18:16:24Z`–`18:16:35Z`)
   - `Issued a Prairie organization key (HTTP 200) and read it back without its secret.`
   - `Verified organization key read on Prairie (HTTP 200), cross-organization refusal on Northline (HTTP 403), and rotation refusal on the replaced key (HTTP 401).`
   - `Removed the rotated organization key (HTTP 200); calling the items route again was refused (HTTP 401).`
   - `Verified a personal key on Prairie (HTTP 200), cross-organization refusal on Northline (HTTP 403), and removal refusal (HTTP 401).`
2. **`bun run --silent beep app auth trial-agent`** (`18:16:35Z`–`18:16:50Z`)
   - `Verified Agent Auth discovery (HTTP 200), capability grant, Prairie list_items execution, Northline constraint refusal, unconstrained and two-organization grant refusal (HTTP 403), short-TTL grant expiry refusal (HTTP 403), and agent revocation refusal (HTTP 403).`

Step 17 (`API Key` and `Agent Auth`) now has hosted integration evidence for every check required by [SPEC.md](../SPEC.md) lines 75–76 and moves to `done`.

## Teardown readback

Job [`150205245078`](https://github.com/beep-effect/inventory-import/actions/runs/48844541450/job/150205245078) downloaded artifact `trial-readback-48844541450-1` (ID `16554634431`, SHA256 `da7404871c1e042fcf21e9f7412e8e46cc21ebc51f2b1a1e897efd02aef925a1`), destroyed `auth-integration`, and ran `bun run --silent beep app auth trial-removed` on Cloudflare account `29979135c6a99c5286187fac6a73f005` and Neon organization `org-floral-mode-51795665`:

- Site Worker: `inventory-website-auth-integration` (`inventory-website-auth-integration.elpresidank.workers.dev`) — `Absent`
- Model Worker: `inventory-modelworker-auth-intc6c7k5u47w2sdtmeepyvxgyx` — `Absent`
- D1 database: `9156777e-7240-4067-aa91-bd263ab72655` — `Absent`
- Hyperdrive: `703aefb3c34a444086608a2032ca651e` — `Absent`
- Neon project: `dark-firefly-71572753` (parent branch `br-square-frost-ame3ggs7`, child branch `br-proud-rice-amihi2hq`) — `Absent`
- `Verified removal of both Workers, D1, Hyperdrive, both Neon branches and the project; the stage had no widget.`
