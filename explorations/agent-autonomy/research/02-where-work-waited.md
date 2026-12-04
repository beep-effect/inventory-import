---
type: Research
title: Where work waited
description: Operational waits in Inventory Import sessions from November 29 through December 4, 2026, and the repository rules that kept them in place.
---

# Where work waited

## Method and coverage

On 2026-12-04, four GPT-6.2 Sol readers on high effort inventoried waits in Inventory Import from November 29
through December 4, 2026, inclusive in America/Chicago. The three Claude readers searched separate sets of 37
listed main-checkout transcripts each. The third reader also searched 81 matching worktree transcripts. They
reviewed surrounding messages, structured asks, tool results, and the plans that agents cited.

The fourth reader checked handoff artifacts, the T3 project message projection and typed runtime requests, and
Codex rollouts. The T3 store exposed 2,081 updated threads and 35,174 dated messages. The older store had no matching
project. Codex triage attributed 936 files to the project in the window and reviewed procedural signals in 55
sessions. It also checked local Grok CLI, Cursor transcripts and SDK records, Junie session files, Antigravity
conversations, and Muse and Kimi logs. Cursor supplied one quota row. The T3 evidence also covered a multi-provider
recovery involving Grok Build, Junie and Kimi. Cloud-only records, remote worker files and live account settings
were outside this read. The row-level inventories were not committed.

An occurrence is a reported dependency grouped within its source thread. Different threads may report the same
incident, and the table includes documented plan holds and manual overrides. It counts reports of waits, including
those without measured duration. Product and architecture decisions, ordinary CI and agent waits without an
operator dependency are excluded. The T3/Codex reader joined identifiable corroboration inside its inventory.
Across the four reports, the same incident can still contribute multiple rows.

## Counts by kind

The original category totals were normalized by their primary dependency. Merge includes admin overrides.
Publication exceptions and harness access or tool permissions count with pushes. Local server and check scheduling
count together. Secret verification and vault access count with provisioning. Other includes start, repair and
checkout approvals and hosted proof without an operator trial.

| Kind | Claude A | Claude B | Claude C | Other sources | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Merge approval | 20 | 22 | 37 | 21 | 100 |
| Push and tool approval prompts | 11 | 18 | 6 | 42 | 77 |
| Dev-server ports and check slots | 12 | 13 | 8 | 9 | 42 |
| Deploy approval | 6 | 9 | 5 | 6 | 26 |
| Console and account settings | 15 | 13 | 9 | 16 | 53 |
| Secret writes and credential provisioning | 5 | 8 | 4 | 7 | 24 |
| Sign-ins | 4 | 2 | 1 | 7 | 14 |
| Cleanup | 5 | 0 | 10 | 0 | 15 |
| Quota and session hand-offs | 6 | 6 | 7 | 1 | 20 |
| Operator-run trials | 3 | 0 | 3 | 2 | 8 |
| External publication | 6 | 3 | 3 | 0 | 12 |
| Other | 21 | 9 | 17 | 6 | 53 |
| **Total** | **114** | **103** | **110** | **117** | **444** |

The merge decision cites 74 of 327 Claude rows in the original merge categories. The normalized Claude subtotal
is 79 because it includes three admin bypasses and two manual merge overrides. The last column adds 21 non-Claude
merge rows. The 117 other-source rows comprise 11 handoff artifacts, 94 T3 entries, 11 Codex entries and the Cursor
quota failure.

## Longest waits

Elapsed time runs from the first cited report or request to the dated observation. An open wait has only a lower
bound. Intervals can include CI, scheduling or other dependencies and can overlap across threads.

| Dependency | Elapsed | Observation |
| --- | --- | --- |
| Turbo cache credentials and GitHub stack | 3d 20h 31m to vault receipt, 3d 20h 57m to stack readback | Nov 29 11:13 UTC to Dec 3 07:44 and 08:10 UTC. The first explicit script request was about 77h 33m before the successful receipt. |
| Operations participant and session record | At least 3d 19h 37m | The first report was Nov 29 11:13 UTC. There was still no participant record Dec 3 06:50 UTC. |
| GitHub organization merge-queue eligibility | About 2d 12h | Diagnosis to confirmation of the organization location. A later ruleset deployment took up to 15h 39m from its own request. |
| Cloudflare Preview Access | At least 22h 22m in the portfolio record | The setting appeared in seven Claude A threads. One infra record marked Access enabled about 4h 19m after a Nov 29 refusal. A portfolio report again showed Access off Dec 4. The wider inventory counted 16 dashboard-access rows, including signed-in verification. |
| Extra dev server for access-web | Up to 12h 16m | Request to observed relay. UI Grammar separately recorded a 2h 02m request-to-relay interval. |
| DankStation GitHub CLI sign-in | 4h 29m | Dec 4 14:10 to 18:39 UTC before an authenticated command was reported working. |
| Workstation check slots | At least 4h 39m across the Dec 3–4 queue | The other-source reader saw slot handoffs from 00:52 through at least 05:31 UTC. This is a queue window across branches. |
| Drizzle production D1 export | 3h 51m | Dec 4 13:40 to 17:31 UTC from reported hold to execution. The interval includes login and scheduling. |
| Cloud preview email PIN | 45m 36s | First secure request to successful response after two expirations. |

One Claude session displayed a quota reset on Dec 9 at 21:00 Central after stopping Dec 3. No successor launch or
resumption was verified there, so the displayed reset is not a measured wait.

## T3 command approvals

T3 recorded 145 command prompts on Nov 29. Operators accepted 144 and declined one. All 145 appear in the
reader's feature-branch push or head-refresh groups. The summed request-to-resolution time was 2h 06m 24s across
sessions and the longest single prompt took 8m 14s. The store also recorded 862 input dialogs and three secret request cards in the window. The 145
individual approvals sit behind grouped occurrence rows and are not added to the 444. Claude B separately saw
54 temporary Bash grants across nine transcripts.

## Standing blockers in the repository

The statuses below are dated transcript or repository evidence. The console and deployment work belongs to
[consoles-as-code](../../../goals/consoles-as-code/SPEC.md). The other rows show dependencies governed by the
authority, sign-in and write-route decisions, as well as work that still takes a human decision or participant.

| Path | What waited on Benjamin | Status at the cutoff |
| --- | --- | --- |
| `goals/ci-cache/PLAN.md`, `goals/ci-speed/PLAN.md` and `SPEC.md` | Store three cache principals, set references and deploy GitHub variables, secrets and environments, then run the credentialed probes | Deployed Dec 3. Cross-team 403 and workstation-to-CI replay still unwitnessed. |
| `goals/infra/PLAN.md` and `SPEC.md`, `docs/commands.md` | Cloudflare accounts, Alchemy profiles and state, live setup approval, GitHub environments and rulesets | Accounts, state and environments recorded done. Dedicated test stage unwitnessed, model key bypassed, HTTPS redirect outstanding. |
| `goals/infra/PLAN.md`, `docs/operations.md`, `goals/alchemy-uptake/PLAN.md`, `goals/alchemy-domain-uptake/PLAN.md`, `goals/change-classification/PLAN.md` | Initialize preview Zero Trust and PIN login, scope Access editing, save email-list references and ship config | Enabled Nov 29 and later read back. Access-off failure recurred Dec 4 without a later successful readback in the inventory. |
| `docs/releasing.md`, `goals/infra/PLAN.md` | Rotate preview-account Cloudflare token, store and rerun staging setup | Conditional procedure. No rotation receipt in the window. |
| `docs/releasing.md`, `goals/drizzle/PLAN.md`, `goals/pascal-case-literals/PLAN.md` | Production release and migration rollout, plus initial staging setup | Production gate stands. Drizzle rebuild step 12 pending. |
| `docs/operations.md`, `docs/commands.md`, `docs/standards/tables.md`, `goals/drizzle/PLAN.md` | Approve exact production D1 export and real-account operation | One export approved and completed Dec 4 with zero violations. Standing production export approval remains. |
| `goals/reference-grade/PLAN.md` and decisions, `explorations/ideal-architecture/decisions/` | Transfer repository, deploy stack and rulesets, enable the queue | Transfer and live ruleset readback recorded Dec 3. Queue integration proof remained separate. |
| `goals/doc-site/PLAN.md` and `SPEC.md` | Authorize step 6 deployment | No deployment receipt found. |
| `explorations/ideal-architecture/README.md`, `goals/alchemy-domain-uptake/PLAN.md`, `explorations/alchemy-domain/BRIEF.md` | Hosted moves, timing witness, pool gateway, Resend, Discord and analytics credentials, and pin widening | Dec 3 staging and Access readback. Group act and confirm timing still held. Later credentials and deployment were conditional. |
| `goals/repository-acceptance/PLAN.md` | Write staging admin credential and configure signup allowlist | Desktop workaround and staging setup recorded Dec 3. |
| `docs/commands.md`, `goals/ui-grammar/PLAN.md` | Ask for a second dev server or an existing server for UI proof | Standing instruction. Later step 12 contains browser evidence. |
| `goals/person-session/PLAN.md` and `SPEC.md`, `goals/focus-and-friction/PLAN.md` | Bring an operations participant and post the observed session record | Participant and record still missing. |
| `goals/agent-loop/PLAN.md` and `SPEC.md`, `explorations/agent-metrics/BRIEF.md` | Start after prerequisites and merge or close each harness change | Conditional start and review rule. |
| `goals/identity/PLAN.md`, `explorations/identity/decisions/` | Release held rows and approve reserved merges | Closing merge landed Dec 3. |
| `goals/defaults-at-boundaries/PLAN.md`, `goals/defaults-closeout/SPEC.md`, `explorations/ideal-architecture/decisions/` | Approve lock-held bodies and the closeout merge | List drawn up. Approval still pending in the decision. |
| `goals/redacted-audit/PLAN.md` and decisions | Approve start and a frozen-log exception, supply working preview for log proof | Exception approved Dec 3. Closed via #1056 Dec 4. |
| `goals/quality-shortlist-build/PLAN.md`, `SPEC.md` and decisions | Start gated work, approve reserved merges and direct upstream follow-up | Five starts released by delegation. Spec still reserves merges. |
| `goals/idiom-rules/PLAN.md`, `goals/change-classification/PLAN.md`, `goals/package-quality-loop/PLAN.md` | Merge held heads or issue a red-gate override | #139 and #142 merged Nov 29. #469 merged red Dec 1 and #472 repaired the timeout. Historical hold. |
| `goals/focus-and-friction/PLAN.md` | Approve auto-merge and branch deletion settings and remove verified clean worktrees | Resolved Nov 26–27. Agent set repo settings when given scope. |
| `goals/drizzle/PLAN.md`, `goals/module-kinds-everywhere/PLAN.md`, `explorations/i18n/README.md` and `BRIEF.md` | Send prepared upstream notes | Drafted. No delivery receipts found. |
| `explorations/observability/BRIEF.md`, `explorations/traits/BRIEF.md`, `goals/traits/PLAN.md`, `docs/standards/traits.md` | Supply collector URL, approve possible allowlist and separately budgeted key | Conditional. Dec 3 Traits trial chose an existing key. |
| `explorations/fallow/DECISIONS.md` | Run `fallow similar-code setup --local` on DankStation | Goal close recorded. The specific command receipt was not established. |
| `explorations/ideal-architecture/DECISIONS.md`, `CLAUDE.md` | Protected push authority and former feature-branch approval | Feature-branch publication delegated. Main, release, tag and force pushes remain protected. |
| `goals/locale-foundations/SPEC.md` | Ask at the 12-PR cap | Conditional. Ownership note recorded completion Dec 3. |

## Rules agents cited

- `CLAUDE.md` required merge or deploy permission in the current message. A changed head, closeout PR, new lane
  or grant relayed through an orchestrator could prompt another ask. Plans and locks sometimes assigned a specific
  merge to Benjamin even after the gate went green.
- The projected Asking Benjamin block required a same-turn dialog. Claude's Stop hook enforced it, and sub-agents
  sent questions to their orchestrator under **Needs Benjamin**. These rules governed a handoff once an agent
  decided that Benjamin owned the action.
- The dev-server rule in generated `docs/commands.md` required an ask before starting another server. Local
  check-slot instructions serialized ready branches, sometimes alongside a ban on pushing until full checks ran.
- The service-account fallback in `AGENTS.md` required an operator-run script and a status receipt. `docs/releasing.md`
  and infra plans put browser login, vault writes and hosted setup approvals in the same handoff.
- Plans that reserved sending upstream messages or supplying an operations participant distinguished a finished
  draft or prepared test from the observed action.
