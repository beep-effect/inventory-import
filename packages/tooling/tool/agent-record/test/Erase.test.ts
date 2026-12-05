/**
 * Invented manifest entries exercise the physical extent of a session erase without touching any store.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { ErasedSession, EvidenceSender, Manifest, Segment, Tombstone } from "@beep/agent-record-model/Evidence"
import { RunName } from "@beep/agent-record-model/Ingest"

import type { SessionEraseChanges } from "../src/Erase.rules.ts"
import { eraseSession, sessionErasePlan } from "../src/Erase.rules.ts"

const segment = (file: string) => (sha256: string) =>
  S.decodeEffect(Segment)({
    source: { harness: "ClaudeCode", repository: "sample/repo", root: "/invented", capture: { kind: "AppendOnly" } },
    writer: { person: "sample", machine: "fixture", account: { kind: "Unknown" } },
    file,
    sha256,
    cursor: { kind: "Bytes", from: 0, to: 1 },
    size: 1,
    capturedAt: "2031-01-01T00:00:00Z"
  })

const plan = (sessionId: string) => (segments: ReadonlyArray<Segment>) =>
  sessionErasePlan({ target: ErasedSession.make({ harness: "ClaudeCode", sessionId }), segments })

describe("Claude Code session erase selection", () => {
  it.effect(
    "keeps sibling sessions and any bytes they still reference",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const shared = Str.repeat("a", 64)
      const unique = Str.repeat("b", 64)
      const segments = yield* Effect.all(
        [
          segment("run.jsonl")(shared),
          segment("run/subagents/agent-1.jsonl")(unique),
          segment("run/workflows/part.json")(unique),
          segment("run-next.jsonl")(shared),
          segment("other/run.jsonl")(shared)
        ],
        { concurrency: 1 }
      )
      const result = plan("run")(segments)
      expect(A.map(result.retained, (entry) => entry.file)).toEqual(["run-next.jsonl", "other/run.jsonl"])
      expect(result.removed.length).toBe(3)
      expect(result.unreferenced).toEqual([unique])
    })
  )

  it.effect(
    "selects nothing for a path supplied as a session identifier",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const segments = [yield* segment("run/subagents/agent-1.jsonl")(Str.repeat("c", 64))]
      expect(plan("run/subagents/agent-1")(segments).removed).toEqual([])
    })
  )
})

describe("sender-scoped erase transaction", () => {
  it.effect(
    "refuses ambiguity before writes, then removes only the chosen sender's objects",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const unique = Str.repeat("d", 64)
      const shared = Str.repeat("e", 64)
      const first = yield* segment("sample.jsonl")(unique)
      const companion = yield* segment("sample/subagents/a.jsonl")(shared)
      const sibling = yield* segment("sibling.jsonl")(shared)
      const sender = yield* S.decodeEffect(EvidenceSender)({ person: "fixture-a", machine: "north" })
      const other = yield* S.decodeEffect(EvidenceSender)({ person: "fixture-b", machine: "south" })
      const run = RunName.make("2031-01-01T00-00-00-000Z-000001")
      const manifest = Manifest.make({
        writer: first.writer,
        createdAt: first.capturedAt,
        segments: [first, companion, sibling],
        redactions: []
      })
      const captures = [
        { sender, run, manifest },
        { sender: other, run, manifest }
      ]
      const located = (owner: EvidenceSender) => (file: string) =>
        `evidence/${owner.person}/${owner.machine}/${run}/${file}`
      const contents = yield* S.encodeEffect(S.fromJsonString(Manifest))(manifest)
      const before = HashMap.fromIterable(
        A.flatMap(captures, (capture) => [
          [located(capture.sender)("manifest.json"), contents] as const,
          [located(capture.sender)(`segments/${unique}.seg`), "invented private bytes"] as const,
          [located(capture.sender)(`segments/${shared}.seg`), "invented shared bytes"] as const
        ])
      )
      let objects = before
      const commit = Effect.fnUntraced(function* (changes: SessionEraseChanges): Effect.fn.Return<void, S.SchemaError> {
        let changed = objects
        for (const update of changes.updates) {
          for (const key of update.blobs) changed = HashMap.remove(changed, key)
          if (O.isNone(update.retained)) changed = HashMap.remove(changed, update.manifestKey)
          else {
            const encoded = yield* S.encodeEffect(S.fromJsonString(Manifest))(update.retained.value)
            changed = HashMap.set(changed, update.manifestKey, encoded)
          }
        }
        const record = yield* S.encodeEffect(S.fromJsonString(Tombstone))(changes.tombstone)
        objects = HashMap.set(changed, "tombstone", record)
      })
      const erase = (target: ErasedSession) =>
        eraseSession({
          captures,
          target,
          by: first.writer,
          erasedAt: first.capturedAt,
          reason: "fixture cleanup",
          commit
        }).pipe(Effect.result)
      const target = ErasedSession.make({ harness: "ClaudeCode", sessionId: "sample" })
      const refused = yield* erase(target)
      assertFailure(refused, [sender, other])
      expect(objects).toBe(before)
      const erased = yield* erase(ErasedSession.make(Struct.assign(target, { sender })))
      assertSuccess(erased, undefined)
      expect(HashMap.has(objects, located(sender)(`segments/${unique}.seg`))).toBe(false)
      expect(HashMap.has(objects, located(sender)(`segments/${shared}.seg`))).toBe(true)
      expect(HashMap.get(objects, located(other)("manifest.json"))).toEqual(O.some(contents))
      expect(HashMap.has(objects, located(other)(`segments/${unique}.seg`))).toBe(true)
      const kept = yield* objects.pipe(
        HashMap.get(located(sender)("manifest.json")),
        O.getOrElse(() => ""),
        S.decodeEffect(S.fromJsonString(Manifest))
      )
      expect(A.map(kept.segments, (entry) => entry.file)).toEqual(["sibling.jsonl"])
      const receipt = yield* objects.pipe(
        HashMap.get("tombstone"),
        O.getOrElse(() => ""),
        S.decodeEffect(S.fromJsonString(Tombstone))
      )
      expect(receipt.erased).toEqual(ErasedSession.make(Struct.assign(target, { sender })))
      expect(receipt.objects).toBe(1)
      expect(receipt.by).toEqual(first.writer)
    })
  )
})
