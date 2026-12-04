---
type: Goal
title: "redacted-audit"
description: Every secret and every email is an effect/Redacted from the schema that decodes it; a path is said from the repository root; a log line carries a Cause or a tagged error; each sensitive value the census found has a verdict, and laws keep it so.
status: active
from: explorations/ideal-architecture
---

# `redacted-audit`

Opened by Benjamin's request of 2026-12-03 and
[its decision](../../explorations/ideal-architecture/decisions/2026-12-03-redacted-audit-audits-then-fixes.md),
without a brief. He named two schemas, `AccountEmail` and `SignUpEmail`, as personal data held in the clear, and
asked for the same look at OS paths, passwords, keys and whatever else is sensitive. A [census](census/) of that day
read 157 sites in seven areas, what `effect/Redacted` does in the installed source
([effect-api](census/effect-api.md)), and what the readers missed ([critic](census/critic.md)).

## What the census found

- **No email and no name reaches a log or a span today.** The span registry has no key for either, and a refusal's
  log line says its tag, never its reason.
- **Secrets are mostly `Redacted` already**, at 11 declaration sites. The gaps: `Credentials.password` and
  `NewAccount.password` are plain strings in the Better Auth driver, the signing secret and the OpenRouter key are
  opened far from their use, and the CI cache token is a plain string before it is wrapped.
- **Traced exposures**: what a person types in Items search rides the browser's HTTP span once browser telemetry is
  on (the redacted names are set on the server only); absolute paths with the home folder in CLI failures, and one
  committed in `goals/defaults-at-boundaries/VERDICTS.md`; 40 log calls that pass a whole failure or an unknown
  object to the json logger.
- **Read and left as they are, by recorded decisions**: the client's address and user agent on server spans; actor
  and organization ids on every line; the local test-account password, which is public; the session named in a pull
  request's footer.

## Objective

A secret or an email cannot be printed by accident: it is a `Redacted` from the schema that decodes it to the one
place that opens it, on the server and in the browser. An email's schema is `@beep/schema`'s. A failure names a file
without naming the machine or its user. A log line cannot carry a value nobody chose to log. Every site of the census
has a verdict a reader can find, and the next change cannot bring the old shapes back, because a law refuses them.

## Non-goals

- Person names, file rows and what a person typed are not `Redacted`; `DisplayName` is not split. They stay clear on
  screen, in Activity, in the left-out reasons and in D1, as the import rules require.
- The client's address and user agent stay on server spans, and ids stay on every line (observability decisions).
- The item's key stays in `domain.id`; the standard records the exception.
- No path is held as `Redacted`. An absolute path inside Effect's own `PlatformError` cause is left. Git history is
  not rewritten.
- No encryption at rest or change to what is stored in D1. `Redacted` protects diagnostics without changing the wire representation.
- No erasing of saved progress at sign-out without Benjamin's answer; step 7 brings him the question.
- No change to Better Auth's own tables.

## Constraints

- Each step is its own pull request on a fresh branch from `main`, and `bun run check:changed` passes before each
  commit. Benjamin allowed each to merge through the gate when green (dialog, 2026-12-03).
- No step is built until Benjamin starts it.
- Schema first, then the service contract, then the code. Every Effect API is read in the installed source before it
  is written; [effect-api](census/effect-api.md) names the lines, and its Traps bind:
  - `S.RedactedFromValue`, never `S.Redacted`, wherever the encoded side must be a string (a contract, a D1 row, a
    form), and never `disallowEncode` on a field the contract sends.
  - A test compares two `Redacted` values with `Equal.equals` or by opening both: `deepStrictEqual`, `assertSome` and
    `toEqual` pass on any two.
  - The text is normalized before it is wrapped, since equality is strict on what is inside.
  - No `reportInput: true` on a decode of a redacted field.
- The wire, the D1 columns and the OpenAPI document are byte-for-byte what they were, with one
  [exception](../../decisions/2026-12-03-sign-out-can-read-my-member-id-in-each-organization.md). The session's
  organization choices can carry the signed-in person's own member IDs for clearing saved progress at sign-out.
  `packages/access/contract/test/AccessOpenApi.test.ts` pins the contract.
- `@beep/schema/Email` arrives by `bun run beep vendor sync`, never by copying.
- Which emails are accepted, and what a person sees, are Benjamin's: step 2 counts and asks before step 3 builds.
- A change to what a person sees is looked at in the headless browser.
- A verdict is one of `redact`, `guard` (kept clear, kept out of a sink by a named rule or law), `leave` (with the
  recorded decision or the reason) or `fix` (a traced exposure of another kind), and names the step that carries it.
- The census files are the readers' reports and are not edited after this packet; verdicts live in the ledger.

## Acceptance

In [the plan](PLAN.md), one line a step, each naming its command or screen.

## Decisions

Asked by dialog on 2026-12-03, one file each.

In [the architecture log](../../explorations/ideal-architecture/decisions/):

- [The goal audits, then fixes](../../explorations/ideal-architecture/decisions/2026-12-03-redacted-audit-audits-then-fixes.md)
- [Secrets and emails are Redacted by type; names, rows and typed text stay clear](../../explorations/ideal-architecture/decisions/2026-12-03-secrets-and-emails-are-redacted-by-type-names-and-rows-stay-clear.md)
- [An email is Redacted end to end](../../explorations/ideal-architecture/decisions/2026-12-03-an-email-is-redacted-end-to-end-and-opened-at-the-screen-and-the-sql-bind.md)
- [The email schema is @beep/schema's; access keeps its names](../../explorations/ideal-architecture/decisions/2026-12-03-the-email-schema-is-beep-schemas-and-access-keeps-its-names.md)
- [A path is said from the root or with ~](../../explorations/ideal-architecture/decisions/2026-12-03-a-path-is-said-from-the-root-or-with-a-tilde.md)
- [DisplayName is not split](../../explorations/ideal-architecture/decisions/2026-12-03-displayname-is-not-split.md)
- [The sinks outside Effect are audited, and a leak is fixed](../../explorations/ideal-architecture/decisions/2026-12-03-the-sinks-outside-effect-are-audited-and-a-leak-is-fixed.md)
- [An item's key in domain.id is the one row value in telemetry](../../explorations/ideal-architecture/decisions/2026-12-03-an-items-key-in-domain-id-is-the-one-row-value-in-telemetry.md)
- [A SIGN_UP entry that is no email stops the deploy](../../explorations/ideal-architecture/decisions/2026-12-03-a-sign-up-entry-that-is-no-email-stops-the-deploy.md)
- [A stored email the kit refuses is an accepted risk](../../explorations/ideal-architecture/decisions/2026-12-03-a-stored-email-the-kit-refuses-is-an-accepted-risk.md)

In [the product log](../../decisions/):

- [An email with no dot after the @ is refused at the box](../../decisions/2026-12-03-an-email-with-no-dot-after-the-at-is-refused-at-the-box.md)

In [the observability log](../../explorations/observability/decisions/):

- [A log line carries a Cause or a tagged error, by law](../../explorations/observability/decisions/2026-12-03-a-log-line-carries-a-cause-or-a-tagged-error-by-law.md),
  which reverses one part of the decision of 2026-11-29.
- [A span never carries what the person typed](../../explorations/observability/decisions/2026-11-29-spans-redact-search.md),
  which step 7 carries to the browser.

A step that meets a new question asks it by dialog and writes it in the log it belongs to.
