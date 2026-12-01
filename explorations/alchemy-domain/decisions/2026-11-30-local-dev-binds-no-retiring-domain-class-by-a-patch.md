---
type: Decision
title: "Under bun run dev, no Domain object moves out of an empty version 0 class: a patch to Alchemy's local Worker provider"
date: 2026-11-30
state: answered
---

**Decision:** under `bun run dev`, Alchemy's local Worker provider binds every class a Domain route lists to retire,
the empty version 0 class included (`LocalWorkerProvider.ts`). The Worker provider on Cloudflare leaves out a retiring
class the Worker never had. So locally, every object moves out of its old twin first. A saga run is one long alarm, and
a move's seal waits only 20 s for work under way, so the move of `CreateItems`' run keeps failing
(`DomainMoveFailed: sealing the old object`). `ItemsWritten` lands only about 5 minutes after the confirm, and a
take-back is refused with "still being written" until then. The options were:
- patch the local provider;
- report it upstream and wait for a new pin;
- hide the old bindings from `apps/model` when it runs locally.

**Answer:** patch the local Worker provider so it binds no retiring class the Worker never had, as Cloudflare does.
The patch is `packages/patches/cloudflare/02-…`, with its own test, by `docs/patches.md`. It is reported upstream. I
chose; the agent recommended the same.

**Why:** the change was tried by hand on the local stack. `ItemsWritten` lands, the take-back is accepted, Reopen works,
and no `DomainMoveFailed` is logged. Rejected:
- waiting for upstream, which leaves every confirm under `bun run dev` blocking the take-back for minutes;
- hiding the bindings in `apps/model`, which leans on the library's internal binding names and needs a new "local"
  signal from the stack.

**Where:** `packages/patches/cloudflare/`, `bun run dev` (`packages/infra/src/InventoryLocal.stack.ts`), and the
`CreateItems` and `TakeBackItems` runs hosted in `apps/model`.
