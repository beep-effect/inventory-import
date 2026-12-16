/**
 * The documentation lens can name only editable source excerpts, and verification must account for every finding.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { SubscriptionPlan, subscriptionSession } from "@beep/agent-record-model/AgentRouting"

import type { RepoError } from "../src/Cli.errors.ts"
import { docGotchas } from "../src/commands/Docs/DocBlock.rules.ts"
import { reviewEvidence, validateDocFindings, validateDocVerdicts } from "../src/commands/Docs/DocLoopReview.rules.ts"
import type { DocReviewTarget } from "../src/commands/Docs/DocLoopReview.schema.ts"
import { DocFinding } from "../src/commands/Docs/DocLoopReview.schema.ts"
import { docLoopWorkstation, reviewDocTargets, verifyDocFindings } from "../src/commands/Docs/DocLoopReview.task.ts"

const block: DocReviewTarget = {
  id: "quantity",
  file: "packages/catalog/domain/src/Quantity.rules.ts",
  line: 12,
  kind: "DocBlock",
  text: `/**
 * Rounds the quantity to a whole number.
 *
 * **Gotchas**
 *
 * A fractional quantity in Each is refused.
 *
 * **Example** (Quantity)
 *
 * \`\`\`ts
 * const quantity = 1
 * \`\`\`
 *
 * @category getters
 */`,
  code: "export const quantity = (value: number) => value"
}

const hazard: DocReviewTarget = {
  ...block,
  id: "hazard",
  kind: "ProseComment",
  text: "// hazard: a fractional quantity is meaningful for metres."
}

const finding = DocFinding.make({
  id: "old-prose",
  targetId: block.id,
  kind: "StaleProse",
  evidence: "Rounds the quantity to a whole number.",
  reason: "The function returns value unchanged."
})

const example = DocFinding.make({
  id: "example",
  targetId: block.id,
  kind: "WeakExample",
  evidence: "const quantity = 1",
  reason: "A whole number would also match the old description."
})

const confirmed = { findingId: finding.id, decision: "Confirmed", reason: "The expression returns the input." }
const refuted = { findingId: example.id, decision: "Refuted", reason: "The example illustrates the supported units." }

describe("documentation loop findings", () => {
  it("keeps optional source context and excludes caller metadata from the model input", () => {
    const evidence = { ...block, context: "Related declaration" }
    const target = { ...evidence, privateNote: "local only" }
    expect(reviewEvidence(target)).toStrictEqual(evidence)
    expect(reviewEvidence(block)).toStrictEqual(block)
  })

  it.effect("keeps unique evidence outside Gotchas, including examples after a warning", () =>
    validateDocFindings({ targets: [block], payload: { findings: [finding, example] } }).pipe(
      Effect.map((findings) => expect(findings).toEqual([finding, example]))
    )
  )

  it.effect(
    "refuses instructions outside the proposed excerpt",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const unrelated = Struct.assign(finding, { suggestion: "Remove the whole Gotchas section." })
      const result = yield* Effect.result(validateDocFindings({ targets: [block], payload: { findings: [unrelated] } }))
      assertFailure(
        Result.mapError(result, (error) =>
          Str.startsWith("The documentation lens returned an invalid report.")(error.message)
        ),
        true
      )
    })
  )

  it.effect(
    "refuses marked hazards, Gotchas, and proposals spanning a warning",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const warning = Struct.assign(finding, { evidence: "A fractional quantity in Each is refused." })
      const removeBlock = Struct.assign(finding, { evidence: block.text })
      const removeHazard = Struct.assign(finding, { targetId: hazard.id, evidence: hazard.text })
      const results = yield* Effect.forEach(
        [warning, removeBlock, removeHazard],
        (proposal) =>
          Effect.result(validateDocFindings({ targets: [block, hazard], payload: { findings: [proposal] } })),
        { concurrency: 1 }
      )
      expect(results).toEqual([
        Result.fail(expect.objectContaining({ message: expect.stringContaining("protected Gotchas") })),
        Result.fail(expect.objectContaining({ message: expect.stringContaining("protected Gotchas") })),
        Result.fail(expect.objectContaining({ message: expect.stringContaining("hazard comment") }))
      ])
    })
  )

  it("ignores heading-shaped text inside an example fence", () => {
    const raw = `/**
 * Prints the warning heading.
 *
 * **Example** (Warning)
 *
 * \`\`\`ts
 * **Gotchas**
 * \`\`\`
 */`
    expect(docGotchas(raw)).toEqual([])
  })

  it("keeps a warning after heading-shaped text in an indented code block", () => {
    const raw = `/**
 * **Gotchas**
 *
 * The marker below is literal text.
 *
 *     **Details**
 *
 * Keep this warning.
 *
 * @category getters
 */`
    const sections = A.map(docGotchas(raw), ({ start, end }) => Str.slice(start, end)(raw))
    expect(sections).toEqual([expect.stringContaining("Keep this warning.")])
  })

  it("protects an opening-line heading and repeated warning sections", () => {
    const raw = `/** **Gotchas**
 * The first warning.
 *
 * **Gotchas**
 * The second warning.
 *
 * @category getters
 */`
    expect(A.map(docGotchas(raw), ({ start, end }) => Str.slice(start, end)(raw))).toEqual([
      "**Gotchas**\n * The first warning.\n *\n * ",
      "**Gotchas**\n * The second warning.\n *\n * "
    ])
  })

  it.effect(
    "refuses invented, missing, repeated, and overlapping evidence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const unknown = Struct.assign(finding, { targetId: "invented" })
      const missing = Struct.assign(finding, { evidence: "changed without rounding" })
      const overlapping = Struct.assign(finding, { id: "overlap", evidence: "Rounds the quantity" })
      const repeated = Struct.assign(finding, { id: "repeated", evidence: "quantity" })
      const results = yield* Effect.forEach(
        [[unknown], [missing], [finding, finding], [finding, overlapping], [repeated]],
        (findings) => Effect.result(validateDocFindings({ targets: [block], payload: { findings } })),
        { concurrency: 1 }
      )
      expect(results).toEqual([
        Result.fail(expect.objectContaining({ message: expect.stringContaining("unknown target") })),
        Result.fail(expect.objectContaining({ message: expect.stringContaining("unique, nonblank excerpt") })),
        Result.fail(expect.objectContaining({ message: expect.stringContaining("Duplicate finding") })),
        Result.fail(expect.objectContaining({ message: expect.stringContaining("overlaps an earlier finding") })),
        Result.fail(expect.objectContaining({ message: expect.stringContaining("unique, nonblank excerpt") }))
      ])
    })
  )
})

describe("documentation loop verdicts", () => {
  it.effect("preserves both decisions in input finding order", () =>
    validateDocVerdicts({ findings: [finding, example], payload: { verdicts: [refuted, confirmed] } }).pipe(
      Effect.map((verdicts) => expect(verdicts).toEqual([confirmed, refuted]))
    )
  )

  it.effect(
    "fails when identifiers are absent, unknown, or duplicated",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const results = yield* Effect.forEach(
        [[confirmed], [confirmed, { ...refuted, findingId: "invented" }], [confirmed, refuted, confirmed]],
        (verdicts) => Effect.result(validateDocVerdicts({ findings: [finding, example], payload: { verdicts } })),
        { concurrency: 1 }
      )
      expect(results).toEqual([
        Result.fail(expect.objectContaining({ message: expect.stringContaining("Missing verdict") })),
        Result.fail(expect.objectContaining({ message: expect.stringContaining("unknown finding") })),
        Result.fail(expect.objectContaining({ message: expect.stringContaining("Duplicate verdict") }))
      ])
    })
  )

  it.effect(
    "rejects malformed decisions, blank reasons, and extra fields",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const results = yield* Effect.forEach(
        [
          { ...confirmed, decision: "confirmed" },
          { ...confirmed, reason: "   " },
          { ...confirmed, patch: "mine" }
        ],
        (verdict) => Effect.result(validateDocVerdicts({ findings: [finding], payload: { verdicts: [verdict] } })),
        { concurrency: 1 }
      )
      expect(results).toEqual([
        Result.fail(expect.objectContaining({ message: expect.stringContaining("invalid report") })),
        Result.fail(expect.objectContaining({ message: expect.stringContaining("invalid report") })),
        Result.fail(expect.objectContaining({ message: expect.stringContaining("invalid report") }))
      ])
    })
  )

  it.effect("refuses model execution in CI before invoking any provider", () =>
    docLoopWorkstation.pipe(
      Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ CI: "true" })),
      Effect.result,
      Effect.map((result) =>
        expect(result).toEqual(Result.fail(expect.objectContaining({ message: expect.stringContaining("outside CI") })))
      )
    )
  )
})

layer(NodeServices.layer)("documentation review providers", (it) => {
  it.effect(
    "skips both provider calls when the only review target is a hazard",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, RepoError | Config.ConfigError, ChildProcessSpawner.ChildProcessSpawner> {
        const input = { cwd: ".", targets: [hazard] }
        const findings = yield* reviewDocTargets(input)
        expect(findings).toEqual([])
        const verdicts = yield* verifyDocFindings({ ...input, findings })
        expect(verdicts).toEqual([])
      },
      Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ CI: "true" }))
    )
  )
})

describe("documentation isolation", () => {
  it.effect(
    "accepts first-party OAuth only on a named tool-free subscription and still requires isolation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
      const auth = '{"loggedIn":true,"authMethod":"oauth_token","apiProvider":"firstParty"}'
      const help =
        "--restricted --safe-mode --setting-sources --no-session-persistence --no-chrome --tools --strict-mcp-config --mcp-config --effort --model --json-schema --output-format --system-prompt"
      const input = { auth, help, files: false }
      const refused = Result.fail("A Claude Code subscription sign-in is required.")
      expect(SubscriptionPlan.is("../claude")).toBe(false)
      expect(subscriptionSession(input)).toEqual(refused)
      expect(subscriptionSession({ ...input, plan: "Active" })).toEqual(refused)
      expect(subscriptionSession({ ...input, plan: "Oip", files: true })).toEqual(refused)
      expect(subscriptionSession({ ...input, plan: "Oip", auth: Str.replace("firstParty", "proxy")(auth) })).toEqual(
        refused
      )
      expect(subscriptionSession({ ...input, plan: "Oip", auth: Str.replace("oauth_token", "apiKey")(auth) })).toEqual(
        refused
      )
      expect(subscriptionSession({ ...input, plan: "Oip", help: "" })).toEqual(
        Result.fail("The installed adapter lacks required isolation controls.")
      )
      const active = yield* Effect.fromResult(
        subscriptionSession({ ...input, auth: Str.replace("oauth_token", "claude.ai")(auth) })
      )
      assertSuccess(subscriptionSession({ ...input, plan: "Oip" }), active)
    })
  )

  it("refuses missing controls and API authentication before preparing a prompt", () => {
    const auth = '{"loggedIn":true,"authMethod":"claude.ai","apiProvider":"firstParty"}'
    expect(subscriptionSession({ auth, help: "--tools", files: false })).toEqual(
      Result.fail("The installed adapter lacks required isolation controls.")
    )
    expect(subscriptionSession({ auth: Str.replace("claude.ai", "apiKey")(auth), help: "", files: false })).toEqual(
      Result.fail("A Claude Code subscription sign-in is required.")
    )
  })
})
