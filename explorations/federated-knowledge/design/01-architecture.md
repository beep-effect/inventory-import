---
type: Research
title: "Architecture"
description: "The pilot's architecture: one WorkItem instance per goal step in apps/model, the CLI and MCP routes, passkey-signed rulings, two clocks, probes, threats and what waits for later."
---

# Architecture

This document says where each part of the pilot runs, what commits together, who may call what, and how a reader
asks "what did we know then". Names come from [the spine](00-spine.md). The package's files are in [the domain
design](02-domain-design.md), the fields in [the entity model](04-entity-model-and-data-dictionary.md), the words in
[the taxonomy](05-taxonomy-and-words.md) and the order of work in [the plan](06-build-vendor-and-phased-plan.md).

Claim ids such as `[opus-7]` are report 07's checked verdicts ([report 07][R07], section 8). Library line numbers
come from those verdicts and direct reads of the vendored tarball `vendor/alchemy/alchemy.run-domain-bd9d55b.tgz`.
Repository lines were opened on 2026-12-09.

## 1. The boundary

The pilot answers one question for one person and his agents: is goal step `goals/<slug>#<step>` blocked, from when,
and since when did we know it ([D02], [D07]). Agents propose answers. Benjamin rules on them. Every reader gets the
accepted answer as fields rendered into words, never an agent's own sentence ([D10]).

Inside the boundary:

- the `WorkItem` aggregate, one instance per goal step, and its four commands ([D06]);
- the reads: one item at two times, the review queue, own proposals, open blockers, the pulse and the measures
  ([D19]);
- the probes that witness a Cleared or a Refuted, and the recheck that raises challenges ([D12], [D13]);
- the passkey assertion that proves a ruling is Benjamin's act ([D16]).

Outside it, reached only through ports and only by pointer:

- the evidence: git, GitHub pull requests and checks, `PLAN.md` rows, `agent-record` session segments
  ([kimi-30+muse-12]);
- the goal plans themselves, which keep their prose ([D08]);
- the identity system in `packages/access`, which signs members in and holds passkeys
  ([`Passkey.config.ts:18-31`][passkey]).

The plans remain the place a person writes a blocker in prose. When a plan and the accepted publication disagree,
the publication is the state and the disagreement becomes a challenge for Benjamin ([D08]).

## 2. The components

```mermaid
flowchart TB
  subgraph WS[DankStation: one machine, one shell, shared credentials]
    AG[Agent sessions: Claude, Codex, Grok, others]
    BJ[Benjamin]
  end
  AG -- "beep knowledge propose (knowledge:propose)" --> SITE
  AG -- "reads (knowledge:read): CLI or read-only MCP" --> SITE
  BJ -- "signing page: one passkey touch per ruling" --> SITE
  BJ -- "later: apps/knowledge screens" --> APP
  subgraph CF[Cloudflare]
    SITE[Site Worker: Knowledge.http.ts, McpItems route]
    APP[apps/knowledge: screens Worker, goal 3]
    subgraph MODEL[apps/model: fourth model]
      API[KnowledgeServer.api and KnowledgeMember.api]
      DO[(WorkItem Durable Object, one per goal step)]
      CRON[ProbeRecheck.cron.ts]
      PJ[VersionRows and ProposalRows projections]
    end
    D1[(D1 read tables)]
  end
  SITE -- service binding --> API
  APP -- service binding --> API
  API --> DO
  CRON --> API
  DO -- "outbox, at least once" --> PJ --> D1
  DO -. pointers only .-> EV[git, GitHub, PLAN.md, agent-record]
```

| Component | Runs in | Holds | Source |
| --- | --- | --- | --- |
| `WorkItem` instances | `apps/model`, one SQLite Durable Object each | proposals, versions, head, withdrawal | [D04], [D06], [opus-7] |
| Projections into D1 | `apps/model` | rows for lists across items | [opus-11+opus-12], [astra-21] |
| Routes | the site Worker in goal 2, `apps/knowledge` in goal 3 ([D05]) | nothing; they read ports and send commands | spine, "Every command" |
| CLI | `packages/knowledge/host/src/bin.main.ts`, forwarded by `bun run beep knowledge` | nothing; explicit `propose` route call plus `toCli` reads | [D14], [opus-13+opus-14+opus-15] |
| MCP | a read-only route beside `McpItems.http.ts` through `toMcp` | nothing | [D14], [D15] |
| Recheck | a cron in the model host | nothing; it proposes challenges | [D12], [R08] survivor 3 |
| Signing page | goal 2, then inside `apps/knowledge` ([D05]) | nothing; it produces one assertion | [D16] |

`apps/model` already hosts Usage, Usernames and Catalog ([`Models.host.ts:41-46,123-134`][models-host], [own-9]) and
keeps receipts forever through `modelRetention = { receipts: "forever" }` ([`Retention.data.ts:19`][retention],
[opus-18]). The knowledge model is its fourth ([D04]), added to [`HostedModel.schema.ts:35`][hosted-model]. Because
`apps/model` builds one platform from `modelRetention` ([`ModelRuntime.host.ts:26-29`][model-runtime],
[`ModelServices.layer.ts:81`][model-services], [`Models.host.ts:103`][models-host],
`DurableObjects.ts:3792,4090`), a fourth model inherits forever receipts by construction; goal 2's host suite still
proves it at runtime with a resend 31 days later on the test clock ([the plan](06-build-vendor-and-phased-plan.md)).
The Durable Object adapter's default is 30 days ([astra-16]), which is why the knowledge model does not get a Worker
of its own.

`apps/model` has no public address of its own ([`Model.route.ts:2-9`][model-route]); the site Worker already serves
the read-only items MCP route ([`McpItems.http.ts:275-290`][mcp-items]). Goal 2 mounts `Knowledge.http.ts` there,
which [`Kinds.schema.ts:679`][kinds] allows (`http` is `importedBy: ["app"]`) and
[`App.layer.ts:32,37`][app-layer] already does for `AccessHttp` and `CatalogHttp`.

## 3. One instance per goal step, and why the journal is gone

### What commits together

An accept must change four things at once: the proposal moves from pending to ruled, a new version is added, the
head moves on, and the receipt and outbox entries are written ([astra-1+kimi-45]). Each `WorkItem` instance is one
Durable Object that commits its events, state, receipt and outbox in one transaction ([opus-7]; the library's
`DurableObjects.ts:1532-1543`). So `AcceptProposal` emits `ProposalAccepted` and `PublicationVersionPublished` in
one commit, and there is no state in which a proposal is accepted with no version, or the reverse.

The key is `<organizationId>/<item>`, for example `<organizationId>/goals/forms#7`, as the catalog's `Item`
aggregate keys by organization and SKU ([`Item.aggregate.ts:62-83`][item-aggregate]). Beta.88 has no command target,
so `keyOf` reads `organizationId` and `item` from every command's input ([grok-38a]; `Aggregate.ts:190-194`).

### What the captures built, and what replaces it

The captures asked for "one scoped journal that can allocate ordered positions" (`capture/03:51`), with
CommandReceipt, DomainEvent with a position, OutboxEntry and ProjectionCheckpoint (`capture/04:63-66`). The pinned
library already gives each of these per instance:

| The captures build | The pinned library gives | Claim |
| --- | --- | --- |
| A scoped journal with positions | per-instance commit; each event has stream, `seq` and `at` | [opus-7], [opus-3] |
| CommandReceipt | fingerprinted receipts, kept forever in `apps/model` | [opus-4+opus-5], [opus-18] |
| OutboxEntry | an outbox written in the same transaction | [opus-7] |
| ProjectionCheckpoint | a projection version, replay, and `atLeast` waits on Views and waiting Queries | [opus-11+opus-12], `Query.ts:24-45,134,250` |
| DomainEvent `position` | an envelope of id, stream, seq, at, commandId, correlationId | [opus-3] |

A hand-built journal would be a second commit authority that Prove and Verify know nothing about ([R07], section 2,
item 1). It is not built ([D06]).

### The shapes that lost

- **One instance per organization** would give an organization-wide order from one stream, at the cost of one
  serialized writer and a state that grows with every step. No pilot read needs that order. Goal 1's fixture asks
  `ListOpenBlockers` at a cutoff to show that per-item order gives the same answer ([D06]).
- **Two aggregates joined by a `Domain.Decision`** commits by two-phase commit across instances ([gemini-1]). A
  resend under a known command id returns the cached receipt whatever the new input, and `decide` does not run again
  ([gemini-2+astra-15]). Held instances fail after about 13 seconds while the primary is down, and a decision that
  keeps losing races fails after about 20 seconds and records nothing ([opus-8+opus-9+opus-10]).

### Retries

On one aggregate a resend under the same command id returns the first receipt, different input under it fails
`CommandIdReused`, and a rejected command is decided again ([opus-4+opus-5]). The fingerprint covers the encoded
command and leaves out the actor ([opus-6]), so every command carries its actor in its input: `proposer` on a
submit, `ruler` on a ruling. A second principal who reuses a command id with their own actor then fails
`CommandIdReused` instead of receiving the first principal's receipt.

## 4. The routes

### Who sends what

Callers never send a command directly. The four commands sit only on `KnowledgeServer.api.ts`; a route sends each
after it has read what only the server may fill, as the catalog's confirm does through `CatalogServerApi`
([`CatalogServer.api.ts:27-48`][catalog-server-api]). This keeps `decide` pure and means a crafted request cannot
claim a probe answer, a source label or a signature. If `EvidenceReader` cannot read a pointer, the `Propose` route
fails `EvidenceNotFound` before sending `SubmitProposal`.

| Route | Caller | Reads before sending | Sends |
| --- | --- | --- | --- |
| `Propose` | an agent with `knowledge:propose`; an editor or admin member | `EvidenceReader`, `ProbeReader`, credential | `SubmitProposal` |
| `Accept` | an admin person with a passkey; never an agent credential | `ProbeReader` again; the assertion | `AcceptProposal` |
| `Reject` | as `Accept` | the assertion | `RejectProposal` |
| `Withdraw` | as `Accept` | the assertion | `WithdrawPublication` |
| `ProbeRecheck.cron.ts` | the model host's schedule | `ProbeReader` over current versions | `SubmitProposal` (a challenge) |

### The write route for agents

Every machine credential in `packages/access` is read-only today: the MCP issuer and device-grant handler grant one
scope, `items:read` ([`McpIssuer.config.ts:32,81,100`][mcp-issuer],
[`DeviceGrant.config.ts:60,69-72`][device-grant], [opus-23]). Goal 2 adds `knowledge:propose` and `knowledge:read`
in both places. An agent proposes with `bun run beep knowledge propose` ([D14]). Because `KnowledgeMember.api.ts`
holds reads only (`SubmitProposal` lives on `KnowledgeServer.api.ts` behind the `Propose` HTTP route) and
`@beep/repo-cli` imports no product package ([`commands-only.md:28-37`][commands-only],
[`Groups.command.ts:119`][groups-command]), the host exposes `packages/knowledge/host/src/bin.main.ts`
([`docs/map.md:73`][map]), combining an explicit `propose` CLI command (that calls the `Propose` HTTP route with
`knowledge:propose`) with `toCli(KnowledgeMemberApi)` read commands (`get-work-item`, `list-my-proposals`;
`Cli.ts:486,501`, [opus-13+opus-14+opus-15]), and `bun run beep knowledge` forwards to it. Nothing on main imports
`toCli` or `toMcp` yet ([opus-16]), and the npm ceiling check covered only the 208 blocks main imports ([opus-37]);
goal 2 checks each new block against npm beta.88 before using it.

The MCP server stays read-only ([D14]). Its tools are the reads an agent may ask: `GetWorkItem` and
`ListMyProposals`. Authorization lives in the host, since MCP authorization is optional and stdio servers read
credentials from the environment ([kimi-27+kimi-26]). The briefings MCP server is untouched ([kimi-28+kimi-29]).

### The read routes

Agents read by work item, only when they ask ([D15]). Nothing is injected at session start, through hooks or memory
files. A read returns fields and pointers; it never returns an excerpt, a note or another session's pending text
([D10]; the queue is Benjamin's only, [grok-31]).

## 5. Proving a ruling is Benjamin's

An agent shares Benjamin's machine, shell and service account, and git shows one author for both: the last 200
commits on main have one author name ([own-10]). A rule that rests on the caller saying "I am a person" holds only
by convention here. The passkey is the one control an agent cannot produce ([D16]).

### What is signed

The signing page asks for one WebAuthn assertion per ruling. Its challenge field carries the ruling digest:

- for an accept or a reject, the digest of `{ organizationId, proposalId, proposalDigest, head, ruling, commandId }`;
- for a withdrawal, the digest of `{ organizationId, item, head, ruling, commandId }`.

Two submissions of the same claim can share a proposal digest. Signing `proposalId` binds the reviewer’s choice
to the submission whose provenance will appear in the publication.

The proposal digest is the JCS (RFC 8785) form of the proposal's claim fields, with support and probes sorted by the
profile itself, since JCS has no sets and keeps Unicode as it is ([astra-30]). Including `organizationId` prevents
cross-tenant replay, and the command id consumes the assertion, so a replayed assertion meets a used command id. One
touch signs one ruling; there is no batch ([D16], [D18]).

### What the host checks

```mermaid
sequenceDiagram
  participant B as Benjamin
  participant P as Signing page
  participant R as Accept route
  participant K as Passkey verifier (packages/access)
  participant W as WorkItem instance
  B->>P: opens proposal, reviews digest at head
  P->>P: ruling digest = digest(org, proposalId, proposalDigest, head, Accept, commandId)
  P->>B: passkey prompt
  B->>P: touch
  P->>R: assertion, proposalId, digest, head, commandId
  R->>K: verify assertion against Benjamin's passkeys, challenge = ruling digest
  K-->>R: keyId, or failure
  R->>R: ProbeReader answers each probe again
  R->>W: AcceptProposal with ruler.signed = {keyId, digest}
  W->>W: decide: CurrentActor matches ruler, OnlyAPersonRules, OnlyAnAdminRules,<br/>rulingDigest matches commandId, AcceptedAtTheReviewedHead, probes hold
  W-->>R: receipt: ProposalAccepted + PublicationVersionPublished
```

The host verifies; `decide` checks that `CurrentActor` matches `organizationId` and `ruler`, that a `Signed` is
present and that `signed.digest` equals the ruling digest it recomputes over `ctx.commandId` (the transition rule
`EveryRulingIsSigned` checks `Signed` is present and `signedWith` matches `keyId`, since `Transition` receives no
`commandId`, `Aggregate.ts:133-141`). Passkeys exist today for sign-in, registered only for signed-in members with
user verification required ([`Passkey.config.ts:18-25`][passkey], [own-6]), and only on PostgreSQL
(`stores: PluginStores.Enum.Postgres`, [`Passkey.config.ts:28`][passkey],
[`AuthComposition.config.ts:88-89`][auth-composition], [`TrialSchema.config.ts:140-158`][trial-schema]). Whether
the Better Auth plugin can verify an assertion over an arbitrary challenge is not checked. Goal 2 proves it first,
before any other goal 2 work ([D16]), and settles where passkeys are stored (open below). If verification cannot
work there, the fallback is a new decision, never a silent drop to a credential check.

### Benjamin's own claims

Benjamin submits like anyone else and then accepts with a touch. The version is self-accepted when its proposer is a
person whose member id is the ruler's ([D17]). His own Cleared and Refuted may carry no probe; an agent's may not
([D12], [D13]).

## 6. The two clocks

| Clock | Field | Read argument | Set by |
| --- | --- | --- | --- |
| Valid time | `validFrom` | `validAt` | the proposer; Benjamin reviews it |
| Recorded time | `recordedAt` | `knownAt` | the commit of the accept |

Every time is a UTC instant; a screen may show days ([astra-9]). `decide` computes `recordedAt = max(lastRecordedAt,
ctx.now)` (`Aggregate.ts:40-51`, [own-2]) and writes the full version fields onto `PublicationVersionPublished`;
`evolve` also receives each event's envelope ([own-1]; `Aggregate.ts:222-227`) and guards `lastRecordedAt` with
`max(lastRecordedAt, envelope.at)`. Whether ordinary commits already keep `envelope.at` non-decreasing when the host
clock steps back is not checked ([R07], section 1); the max keeps the rule true either way.

A version has a start and no end ([D09]). A proposal with an end date fails to decode.

### The query

`GetWorkItem(item, validAt, knownAt)` folds the versions in `AsOf.rules.ts`:

1. If the item is withdrawn, the answer is `Withdrawn`, at every time.
2. Keep the versions whose `recordedAt` is at or before `knownAt`.
3. Drop every version whose revision is named by `refutes` of any version kept in step 2 (so refuting a refutation
   does not resurrect the first version).
4. Keep those whose `validFrom` is at or before `validAt`.
5. If none is left, the answer is `NotKnown`; otherwise the version with the latest `validFrom` (breaking ties by
   highest revision) answers.

Both times are required on every read; a screen fills them with "now" but the domain never assumes it. The T-17
fixture and its wrong-start variant are tabled in [the spine](00-spine.md#the-two-clocks) and tested in goal 1.
Lists across items run the same fold over `VersionRows` rows in D1, so `ListOpenBlockers` and `GetPulse` agree with
`GetWorkItem` by construction.

A reviewer reading his own write waits `atLeast` the accepted stream's version (`Query.ts:24-45,134,250`,
[opus-11+opus-12]). Projections are delivered at least once, so each applies an event once by its id ([astra-25]).
In D1 a zero-row conditional update succeeds inside `batch()`, so a projection's guard fails as a constraint or a
required insert ([astra-21]). D1 is never the commit authority ([astra-22]).

## 7. Probes and challenges

A probe is a machine-checked fact from a closed set: `PullRequestState`, `GoalDone`, `CheckConclusion`,
`FileDigestAtHead` and `DecisionAnswered` ([D12]). `ProbeReader` answers each with `Holds`, `Fails` or `NotChecked`
(shown on screen as "Could not check" so it never collides with the pulse's "Not checked").

- An agent's Cleared names a probe on the dependency the current Blocked version names. It must hold at submit and
  again at accept, or the command is refused with `ProbeDoesNotHold` ([D12]).
- An agent's Refuted needs a passing probe; without one only Benjamin may propose it ([D13]).
- `ProbeRecheck.cron.ts` re-asks the probes of current versions on the model host's schedule, following
  [`ConfirmPlanSweep.host.ts:180-184`][confirm-sweep] and [`ConfirmPlanExpiry.rules.ts:36-53`][confirm-expiry] under
  a system `CurrentActor` with an `editor`-capped `AgentRun`. A `Fails` on a Cleared version (or a `Holds` on a
  Blocked version's dependency probe) submits a challenge: a `ProposalSubmitted` whose proposer is
  `Recheck { result, against }` carrying the current version's `support` pointers. It changes no publication. A
  `NotChecked` raises nothing, and a failing `FileDigestAtHead` on a Blocked version never proposes Cleared without
  a dependency probe ([D12]).
- `AlreadyChallenged` stops the recheck raising the same version, probe and answer twice.

Probe answers come from GitHub, git and the goal files. A probe is a read; it never writes outside the instance.

## 8. The security model

| Threat | Control | Test that proves it |
| --- | --- | --- |
| A session sends an accept under Benjamin's credential | `decide` checks `rulingDigest` and `CurrentActor`; `EveryRulingIsSigned`; host verifies passkey | goal 2: an accept without a valid assertion is refused |
| A signed assertion is replayed for another proposal | ruling digest binds org, proposalId, proposalDigest, head, ruling, commandId | goal 1: `NotSigned` on a mismatched or stale digest |
| A proposal changes between review and accept | `DigestChanged` and `HeadMoved` | goal 1: `WorkItem.story.test.ts` |
| A reused command id returns another principal's receipt | actor in every input; one instance per item | goal 1: resend with another `ruler` fails `CommandIdReused` |
| An instruction rides in a published sentence | fields and a closed reason only; notes on the queue only | goal 1: a note's unique token is in no other read |
| Five sessions echo one poisoned plan line | sources counted, not sessions | goal 1: `Reads.story.test.ts`, "3 sessions, 1 source" |
| A false Cleared sends agents forward | a probe that holds at submit and accept | goal 1: probe true at submit, false at accept, refused |
| Model output re-admitted as evidence | pointer kinds are records the repository keeps; no model kind | goal 1: no `Pointer` case for model output |
| `Client.import` or `Rewrite` reachable from an Api | never on an Api ([own-3], [own-4]) | goal 1: Api surface test lists four commands |
| An agent sees pending text of another session | `ListMyProposals` filters by member and agent name | goal 1: `Reads.story.test.ts` |
| A stdio MCP server or hook authorizes | authorization in the host only ([kimi-27+kimi-26]) | goal 2: MCP over HTTP refuses without a grant |
| An offline copy outlives a withdrawal | no offline reads or queue ([D20]) | none needed: nothing is cached |

The residual risk is Benjamin himself accepting a wrong claim. The design cuts what reaches him (grouping, source
counts, probes, the Behind mark) and measures his load from day one ([D18]); it does not cap it before a month of
measures.

## 9. Failure and recovery

| Failure | What happens | What the caller sees |
| --- | --- | --- |
| Network down at submit | the call fails; nothing is queued ([D20]) | "Not sent: no connection." |
| Resend after a lost reply | the first receipt returns ([opus-4+opus-5]) | the same proposal id |
| Head moved between review and accept | `HeadMoved` | the queue row marked Behind |
| Probe fails between submit and accept | `ProbeDoesNotHold` | the row says the probe no longer holds |
| Passkey assertion fails to verify | `NotSigned`; nothing committed | the signing page asks again |
| Projection lags | reads wait `atLeast` the stream version | a short wait, never an older answer for one's own write |
| Projection consumer redelivered | applied once by event id ([astra-25]) | nothing |
| ProbeReader cannot reach GitHub | `NotChecked`; no challenge raised | the probe column says "Could not check" |
| A D1 table is lost | projections replay from their version ([opus-11+opus-12]) | lists rebuild; instances are untouched |

Instances are the store of record. D1 tables can be rebuilt; the instances cannot be rebuilt from D1.

## 10. Absent from the pilot, on purpose

| Absent | Why | Decision or claim |
| --- | --- | --- |
| A journal, receipts table, outbox, checkpoints, organization-wide positions | the library gives them per instance | [D06], [opus-7] |
| Bounded versions, `validUntil` | Changed and Refuted cover corrections | [D09] |
| The agent's sentence in a publication | it is an instruction channel | [D10] |
| Private and released source classes | no second reader exists | [D11] |
| An offline queue or offline reads | no machine shown to work disconnected | [D20], [grok-39+opus-17+kimi-15] |
| A write MCP server | the CLI is the smaller surface | [D14] |
| Injection at session start | memory both rescues and harms agents | [D15], [grok-6+grok-7+grok-8] |
| Caps or expiry on the queue | no measured volume | [D18] |
| Retrieval, vectors, PROV-O, OWL | evidence does not carry them | [R07], section 2, items 6 and 7 |
| `@alchemy.run/ai`, the substrate ports, the ontology PR | not needed, not on main | [opus-33+opus-34+gemini-13+kimi-32] |

## 11. The destination, each part with its gate

The captures' wider design (personal, team and organization spaces; six planes; exports) stays the destination
([D01]). Each part comes when its gate is met:

| Later | When |
| --- | --- |
| A second person who rules | Benjamin names one ([D02]); "who rules" is then a role (open below) |
| Private and released sources | a second reader exists ([D11]) |
| An offline submit queue in local SQLite | a machine is shown to work disconnected ([D20]) |
| A write MCP server | the CLI route is proven ([D14]) |
| A list served at session start | the paired run counts more rescues than regressions ([D15]) |
| A queue cap | a month of measures ([D18]) |
| Versions with an end | a new decision ([D09]) |
| Keyword or vector retrieval | a measured miss rate ([R07], section 6) |
| Markdown, JSON-LD, PROV-O | a reader that is not a model, and the ontology generator admits `prov:` ([gemini-9+gemini-11]) |
| The epistemics and text ports | the substrate ports merge to main |

## 12. Not checked

- Whether a fourth model's inherited `modelRetention` survives a 31-day resend at runtime ([D04]; inherited in
  source per [`ModelRuntime.host.ts:26-29`][model-runtime] and `DurableObjects.ts:3792,4090`).
- Whether the passkey plugin verifies an assertion over an arbitrary challenge ([D16]).
- Whether `agent-record` can name the session that wrote a commit ([D11]); until it can, such a source is
  "author unknown".
- Whether `envelope.at` is already non-decreasing per stream.
- Nothing in this document was run. Hosted CI proves each claim in turn ([D03]).

## Open, for Benjamin

1. **Where the routes are mounted in goal 2.**
   - Recommended: the site Worker, beside `McpItems.http.ts`; it already has a public address and the MCP route, and
     [`Kinds.schema.ts:679`][kinds] allows an `app` to import a context host's `.http.ts`.
   - A public route on `apps/model` itself, which today has none.
2. **How often the recheck runs.**
   - Recommended: hourly; a pull request merge is noticed within the hour and GitHub reads stay small.
   - Every ten minutes.
   - Daily.
3. **Where passkeys are stored in goal 2** (the spine's open question 11).
   - Recommended: on the existing PostgreSQL auth store where [`Passkey.config.ts:28`][passkey] already runs
     (`PluginStores.Enum.Postgres`), avoiding a second passkey table.
   - Add a D1 `Passkey.table.ts` and switch `Passkey.config.ts` to `PluginStores.Enum.Both`.
4. **Who rules, in code** (the spine's open question 10).
   - Recommended: any admin of the organization with a registered passkey.
   - Benjamin's member id only.

[D01]: ../decisions/2026-12-09-the-packet-covers-the-whole-design-pilot-first.md
[D02]: ../decisions/2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md
[D03]: ../decisions/2026-12-09-the-primitives-are-built-in-the-first-goal.md
[D04]: ../decisions/2026-12-09-the-knowledge-model-is-a-fourth-model-in-apps-model.md
[D05]: ../decisions/2026-12-09-the-app-is-a-new-app-apps-knowledge.md
[D06]: ../decisions/2026-12-09-one-work-item-aggregate-instance-per-item.md
[D07]: ../decisions/2026-12-09-a-work-item-is-a-goal-step.md
[D08]: ../decisions/2026-12-09-publications-hold-blocked-and-plans-challenge.md
[D09]: ../decisions/2026-12-09-a-correction-is-changed-or-refuted-on-open-ended-versions.md
[D10]: ../decisions/2026-12-09-a-publication-holds-fields-and-a-closed-reason.md
[D11]: ../decisions/2026-12-09-a-proposal-carries-one-support-set-with-labelled-sources.md
[D12]: ../decisions/2026-12-09-every-cleared-carries-a-witness.md
[D13]: ../decisions/2026-12-09-a-refuted-correction-needs-a-witness-or-is-benjamins-own.md
[D14]: ../decisions/2026-12-09-agents-propose-through-a-cli-with-a-propose-scope.md
[D15]: ../decisions/2026-12-09-agents-read-accepted-claims-only-when-they-ask.md
[D16]: ../decisions/2026-12-09-a-passkey-touch-signs-each-decision.md
[D17]: ../decisions/2026-12-09-benjamins-own-claims-take-two-steps-and-say-self-accepted.md
[D18]: ../decisions/2026-12-09-the-review-load-is-measured-before-it-is-capped.md
[D19]: ../decisions/2026-12-09-per-agent-numbers-are-on-a-private-page-not-the-pulse.md
[D20]: ../decisions/2026-12-09-the-pilot-has-no-offline-queue.md
[R07]: ../research/07-the-lanes-merged-and-checked.md
[R08]: ../research/08-a-divergent-run-on-six-frames.md
[map]: ../../../docs/map.md
[commands-only]: ../../../docs/standards/commands-only.md
[kinds]: ../../../packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
[groups-command]: ../../../packages/tooling/tool/cli/src/Groups.command.ts
[passkey]: ../../../packages/access/host/src/Passkey.config.ts
[auth-composition]: ../../../packages/access/host/src/AuthComposition.config.ts
[trial-schema]: ../../../packages/access/host/src/TrialSchema.config.ts
[device-grant]: ../../../packages/access/host/src/DeviceGrant.config.ts
[models-host]: ../../../apps/model/src/Models.host.ts
[model-runtime]: ../../../apps/model/src/ModelRuntime.host.ts
[model-services]: ../../../apps/model/src/ModelServices.layer.ts
[model-route]: ../../../apps/model/src/Model.route.ts
[hosted-model]: ../../../apps/model/src/HostedModel.schema.ts
[retention]: ../../../apps/model/src/Retention.data.ts
[confirm-sweep]: ../../../apps/model/src/ConfirmPlanSweep.host.ts
[confirm-expiry]: ../../../packages/catalog/domain/src/Confirm/ConfirmPlanExpiry.rules.ts
[app-layer]: ../../../apps/inventory/src/server/App.layer.ts
[mcp-items]: ../../../packages/access/host/src/McpItems.http.ts
[mcp-issuer]: ../../../packages/access/host/src/McpIssuer.config.ts
[item-aggregate]: ../../../packages/catalog/domain/src/Item/Item.aggregate.ts
[catalog-server-api]: ../../../packages/catalog/domain/src/CatalogServer.api.ts
