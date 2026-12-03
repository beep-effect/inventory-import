/**
 * A sample of each record of the five layers decodes, and a run's settings refuse to be filled in: a setting left
 * out is refused, never read as a default, and "unknown" must be written.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { EvidenceRefused } from "@beep/agent-record-model/AgentRecord"
import { Claim } from "@beep/agent-record-model/Claim"
import { Enrollment, Manifest, ObjectKey, Receipt, Tombstone } from "@beep/agent-record-model/Evidence"
import { Link } from "@beep/agent-record-model/Link"
import { Outcome } from "@beep/agent-record-model/Outcome"
import { RunSettings, WitnessRow } from "@beep/agent-record-model/Witness"

const hash = Str.repeat("a", 64)
const commit = Str.repeat("b", 40)
const at = "2026-12-03T10:00:00.000Z"
const unknown = { kind: "unknown" }
const writer = { person: "octocat", machine: "dankstation", account: unknown }
const source = {
  harness: "claude-code",
  repository: "example/widgets",
  root: "/home/someone/.claude/projects/-home-someone-widgets",
  capture: { kind: "appendOnly" }
}
const segment = {
  source,
  writer,
  file: "0000-session.jsonl",
  cursor: { kind: "bytes", from: 0, to: 512 },
  sha256: hash,
  size: 512,
  capturedAt: at
}
const settings = {
  modelAsked: { kind: "known", value: "model-a" },
  modelAnswered: { kind: "known", value: "model-a" },
  effort: { kind: "known", value: "medium" },
  ultracode: unknown,
  fastMode: { kind: "known", value: false },
  harnessVersion: { kind: "known", value: "1.0.0" },
  route: unknown
}
const session = { harness: "claude-code", sessionId: "s-1" }
const row = { session, turn: 0, at, parsedBy: "claude-code@1", evidence: [hash] }

const decodes =
  <A, I>(schema: S.Codec<A, I>) =>
  (samples: ReadonlyArray<unknown>) =>
    Effect.forEach(samples, (sample) => S.decodeUnknownEffect(schema)(sample), { concurrency: 1, discard: true })

describe("a sample of each record decodes", () => {
  it.effect(
    "Evidence: an enrollment, a manifest, a receipt of each coverage, a tombstone of each kind",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      yield* decodes(Enrollment)([{ person: "octocat", machine: "dankstation", repositories: ["example/widgets"] }])
      yield* decodes(Manifest)([
        { writer, createdAt: at, segments: [segment], redactions: [{ kind: "githubToken", count: 2 }] }
      ])
      yield* decodes(Receipt)([
        { source, writer, ranAt: at, coverage: { kind: "covered", segments: 1, size: 512 } },
        { source, writer, ranAt: at, coverage: { kind: "idle" } },
        { source, writer, ranAt: at, coverage: { kind: "unparsed", reason: "the file is not JSON lines" } },
        { source, writer, ranAt: at, coverage: { kind: "absent" } }
      ])
      yield* decodes(Tombstone)([
        { erased: { kind: "session", ...session }, reason: "asked to", by: writer, erasedAt: at, objects: 3 },
        { erased: { kind: "secret", fingerprint: hash }, reason: "a key slipped", by: writer, erasedAt: at, objects: 1 }
      ])
    })
  )

  it.effect("Witness: a row of each table", () =>
    decodes(WitnessRow)([
      {
        kind: "session",
        session,
        writer,
        repository: "example/widgets",
        worktree: unknown,
        branch: { kind: "known", value: "main" },
        settings,
        startedAt: at,
        parsedBy: "claude-code@1",
        evidence: [hash]
      },
      { kind: "turn", ...row, role: "person" },
      {
        kind: "modelCall",
        ...row,
        model: { kind: "known", value: "model-a" },
        effort: unknown,
        usage: { input: 10, output: 20, cacheRead: 0, cacheWrite: 5 }
      },
      { kind: "toolCall", ...row, tool: "Bash", failed: { kind: "known", value: false } },
      { kind: "skillUse", ...row, skill: "grilling" },
      { kind: "spawn", ...row, child: "agent-1", agentType: unknown },
      { kind: "wait", ...row, waited: 37_500 },
      { kind: "compaction", ...row },
      {
        kind: "unread",
        harness: "claude-code",
        file: "odd.jsonl",
        reason: "line 3 is not JSON",
        parsedBy: "claude-code@1",
        evidence: [hash]
      }
    ])
  )

  it.effect("Claim: one of each kind", () =>
    decodes(Claim)(
      A.map(["sameRun", "partOf", "spawnedBy"], (kind) => ({
        kind,
        left: session,
        right: { harness: "t3-code", sessionId: "t-1" },
        rule: { name: "own-ids", version: 1 },
        trust: "recorded"
      }))
    )
  )

  it.effect("Outcome: a merge, a rework, a revert and a unit of work", () =>
    decodes(Outcome)([
      {
        kind: "merge",
        repository: "example/widgets",
        merge: commit,
        mergedAt: at,
        pullRequest: 7,
        checks: [{ name: "check", conclusion: "unknown" }]
      },
      { kind: "rework", repository: "example/widgets", merge: commit, by: commit, lines: 4, at },
      { kind: "revert", repository: "example/widgets", merge: commit, by: commit },
      { kind: "unit", repository: "example/widgets", unitKind: "goal", id: "widgets-fast" }
    ])
  )

  it.effect("Link: a session to a merge", () =>
    decodes(Link)([
      {
        session,
        target: { kind: "merge", repository: "example/widgets", merge: commit },
        evidence: [{ kind: "gitFact", detail: "the session's branch is the pull request's head" }],
        confidence: 0.9,
        rule: { name: "branch-match", version: 1 }
      }
    ])
  )
})

describe("a run's settings take no default", () => {
  const decode = S.decodeUnknownOption(RunSettings)

  it("refuses settings with one left out", () => {
    for (const key of R.keys(settings)) {
      assertNone(decode(R.remove(settings, key)))
    }
  })

  it("reads a setting written as unknown as unknown, never as a value", () => {
    const read = decode({ ...settings, effort: unknown, ultracode: unknown })
    assertSome(
      O.map(read, ({ effort, ultracode }) => [effort.kind, ultracode.kind]),
      ["unknown", "unknown"]
    )
  })

  it("refuses a known setting with no value", () => {
    assertNone(decode({ ...settings, fastMode: { kind: "known" } }))
  })
})

describe("the store's refusals say why", () => {
  it("names an overwrite as one", () => {
    const refused = EvidenceRefused.make({ key: ObjectKey.make("evidence/a/b"), reason: "exists" })
    expect(refused.message).toBe("evidence/a/b is already stored, and the record is never overwritten")
  })
})
