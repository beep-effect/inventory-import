/**
 * A sample of each record of the five layers decodes, and a run's settings refuse to be filled in: a setting left
 * out is refused, never read as a default, and "Unknown" must be written.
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
const unknown = { kind: "Unknown" }
const writer = { person: "octocat", machine: "dankstation", account: unknown }
const source = {
  harness: "ClaudeCode",
  repository: "example/widgets",
  root: "/home/someone/.claude/projects/-home-someone-widgets",
  capture: { kind: "AppendOnly" }
}
const segment = {
  source,
  writer,
  file: "0000-session.jsonl",
  cursor: { kind: "Bytes", from: 0, to: 512 },
  sha256: hash,
  size: 512,
  capturedAt: at
}
const settings = {
  modelAsked: { kind: "Known", value: "model-a" },
  modelAnswered: { kind: "Known", value: "model-a" },
  effort: { kind: "Known", value: "medium" },
  ultracode: unknown,
  fastMode: { kind: "Known", value: false },
  harnessVersion: { kind: "Known", value: "1.0.0" },
  route: unknown
}
const session = { harness: "ClaudeCode", sessionId: "s-1" }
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
        { writer, createdAt: at, segments: [segment], redactions: [{ kind: "GitHubToken", count: 2 }] }
      ])
      yield* decodes(Receipt)([
        { source, writer, ranAt: at, coverage: { kind: "Covered", segments: 1, size: 512 } },
        { source, writer, ranAt: at, coverage: { kind: "Idle" } },
        { source, writer, ranAt: at, coverage: { kind: "Unparsed", reason: "the file is not JSON lines" } },
        { source, writer, ranAt: at, coverage: { kind: "Absent" } }
      ])
      yield* decodes(Tombstone)([
        { erased: { kind: "Session", ...session }, reason: "asked to", by: writer, erasedAt: at, objects: 3 },
        { erased: { kind: "Secret", fingerprint: hash }, reason: "a key slipped", by: writer, erasedAt: at, objects: 1 }
      ])
    })
  )

  it.effect(
    "reads the original manifest and receipt spellings and writes current tags without changing a source path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const originalWriter = { ...writer, account: { kind: "unknown" } }
      const originalSource = {
        ...source,
        root: "/archive/unknown",
        harness: "claude-code",
        capture: { kind: "appendOnly" }
      }
      const oldSegment = {
        ...segment,
        source: originalSource,
        writer: originalWriter,
        cursor: { kind: "bytes", from: 0, to: 512 }
      }
      const read = yield* Manifest.decodeUnknownEffect({
        writer: originalWriter,
        createdAt: at,
        segments: [oldSegment],
        redactions: [{ kind: "githubToken", count: 2 }]
      })
      const next = yield* Manifest.encodeEffect(read)
      expect(next.writer.account.kind).toBe("Unknown")
      expect(next.segments[0].source).toEqual({ ...source, root: "/archive/unknown" })
      expect(next.segments[0].cursor.kind).toBe("Bytes")
      expect(next.redactions).toEqual([{ kind: "GitHubToken", count: 2 }])
      const receipt = yield* Receipt.decodeUnknownEffect({
        source: originalSource,
        writer: originalWriter,
        ranAt: at,
        coverage: { kind: "idle" }
      })
      expect((yield* Receipt.encodeEffect(receipt)).coverage.kind).toBe("Idle")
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
        branch: { kind: "Known", value: "main" },
        settings,
        startedAt: at,
        parsedBy: "claude-code@1",
        evidence: [hash]
      },
      { kind: "turn", ...row, role: "Person" },
      {
        kind: "modelCall",
        ...row,
        model: { kind: "Known", value: "model-a" },
        effort: unknown,
        usage: { input: 10, output: 20, cacheRead: 0, cacheWrite: 5 }
      },
      { kind: "toolCall", ...row, tool: "Bash", failed: { kind: "Known", value: false } },
      { kind: "skillUse", ...row, skill: "grilling" },
      { kind: "spawn", ...row, child: "agent-1", agentType: unknown },
      { kind: "wait", ...row, waited: 37_500 },
      { kind: "compaction", ...row },
      {
        kind: "unread",
        harness: "ClaudeCode",
        file: "odd.jsonl",
        reason: "line 3 is not JSON",
        parsedBy: "claude-code@1",
        evidence: [hash]
      }
    ])
  )

  it.effect("Claim: one of each kind", () =>
    decodes(Claim)(
      A.map(["SameRun", "PartOf", "SpawnedBy"], (kind) => ({
        kind,
        left: { session, writer, repository: "example/widgets", root: "/fixture", file: "s-1.jsonl" },
        right: {
          session: { harness: "T3Code", sessionId: "t-1" },
          writer,
          repository: "example/widgets",
          root: "/fixture",
          file: "t-1.jsonl"
        },
        rule: { name: "own-ids", version: 1 },
        evidence: [hash],
        trust: "Recorded"
      }))
    )
  )

  it.effect("Outcome: one of each kind", () =>
    decodes(Outcome)([
      {
        kind: "Merge",
        repository: "example/widgets",
        merge: commit,
        mergedAt: at,
        pullRequest: 7,
        checks: [{ name: "check", conclusion: "Unknown" }]
      },
      { kind: "Rework", repository: "example/widgets", merge: commit, by: commit, lines: 4, at },
      { kind: "Revert", repository: "example/widgets", merge: commit, by: commit },
      { kind: "Unit", repository: "example/widgets", unitKind: "goal", id: "widgets-fast" },
      {
        kind: "Decision",
        repository: "example/widgets",
        through: commit,
        decision: "decisions/2026-12-03-example.md",
        agreement: "Unknown"
      }
    ])
  )

  it.effect("Link: a session to a merge", () =>
    decodes(Link)([
      {
        session,
        target: { kind: "Merge", repository: "example/widgets", merge: commit },
        evidence: [{ kind: "GitFact", detail: "the session's branch is the pull request's head" }],
        confidence: 0.9,
        rule: { name: "branch-match", version: 1 }
      }
    ])
  )
})

describe("a run's settings take no default", () => {
  it("refuses settings with one left out", () => {
    for (const key of R.keys(settings)) {
      assertNone(RunSettings.decodeUnknownOption(R.remove(settings, key)))
    }
  })

  it("reads a setting written as unknown as unknown, never as a value", () => {
    const read = RunSettings.decodeUnknownOption({ ...settings, effort: unknown, ultracode: unknown })
    assertSome(
      O.map(read, ({ effort, ultracode }) => [effort.kind, ultracode.kind]),
      ["Unknown", "Unknown"]
    )
  })

  it("refuses a known setting with no value", () => {
    assertNone(RunSettings.decodeUnknownOption({ ...settings, fastMode: { kind: "Known" } }))
  })
})

describe("the store's refusals say why", () => {
  it("names an overwrite as one", () => {
    const refused = EvidenceRefused.make({ key: ObjectKey.make("evidence/a/b"), reason: "Exists" })
    expect(refused.message).toBe("evidence/a/b is already stored, and the record is never overwritten")
  })
})
