---
type: History
title: "The isolated authentication provider stage"
description: "What the two Workers receive in the local Alchemy declaration test and where the database trial starts."
---

# The dedicated stage

At kickoff, both Workers used Better Auth 1.7.29 and the Drizzle relations adapter on D1. The [site](../../../packages/access/host/src/SignIn.route.ts) owns sign-in and cookie renewal. The [model](../../../apps/model/src/SignIn.layer.ts) reads the session with migrations disabled. [Access](../../../packages/access/host/src/PeopleStore.adapter.ts) still resolves membership against D1 and retains removed actors for history. Move 6 remains pending in the [domain plan](../../alchemy-domain-uptake/PLAN.md). The highest migrated D1 folder was `20261203211430_0017_locale_records`. The migration check matched declarations, snapshot and migrated tables. The Better Auth schema check found every required table and column and reported the existing nullable member user ID used by historical rows.

The [vendor inventory](../../../vendor/alchemy/sources.json) now includes Alchemy Neon and Distilled Neon at the existing Alchemy commit `3b8fa1b`. The prior bundle already supplied D1, Hyperdrive, custom-domain routing, email sending subdomains and restricted email bindings. The Neon provider supplies managed projects and branches. Its Distilled dependency supplies the Neon API client. Drizzle ORM is already installed at `1.0.0-rc.6`. Step 2 chooses the PostgreSQL driver for an actual transaction and uses the repository's migration declarations.

## What the offline stack declares

| Resource | Declaration for `auth-integration` |
| --- | --- |
| Site | The custom hostname is `auth-integration.<AUTH_INTEGRATION_ZONE>`. The site uses that HTTPS origin for Better Auth and disables its workers.dev address. Its existing model service binding reaches the private model Worker. |
| D1 | The stage owns a fresh database with the app migrations and no rehearsal account seeds. Both Workers receive it as `DB`. Sign-up starts closed. |
| Neon | A separate project owns a default branch named `synthetic-parent`. The child explicitly names that parent's ID. Synthetic fixture loading belongs to the database trial. |
| Hyperdrive | The connection uses the child branch's origin and disables query caching. Both Workers receive this connection as `AUTH_DATABASE`. Their active auth adapters still use D1. |
| Sender | The site's `AUTH_EMAIL` binding permits the configured `AUTH_INTEGRATION_MAILBOX` and the sender `noreply@mail.auth-integration.<zone>`. The model receives neither mail binding nor sender address. Message previews on the sending subdomain are disabled. The stage output exposes its provider-reported readiness flag. |

The [offline test](../../../packages/infra/test/StackDeclarations.test.ts) executes the inventory stack and inspects the actual Worker declarations. It resolves branch and connection references with synthetic outputs, including a sender whose readiness is false. Starting the trial with its settings missing fails before the first resource is declared. The normal PR preview runs with its existing inputs and declares none of the trial resources or bindings.

Step 6 requires approval of the concrete zone, hostname, account, mailbox, permitted cost and teardown. Hosted DNS, provider entitlements, account-level sender readiness and inbox delivery remain to be verified there. Step 2 starts locally with PostgreSQL transaction rollback and a scoped SCIM request.
