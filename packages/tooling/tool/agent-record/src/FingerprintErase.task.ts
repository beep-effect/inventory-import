/**
 * Scan complete objects and contiguous ranges of one sender's file. Keep the original file boundaries for deletion.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"

import { TextSetting } from "@beep/agent-record-model/Common"
import { EraseEdit } from "@beep/agent-record-model/EraseApi"
import { Cursor, Manifest } from "@beep/agent-record-model/Evidence"

import { RebuildStopped } from "./AgentRecordTool.errors.ts"
import type { EraseSnapshot, LocalEvidence } from "./EraseSnapshot.task.ts"
import type { Fingerprint } from "./Fingerprint.task.ts"
import { scanChunks } from "./Fingerprint.task.ts"

interface Range {
  readonly key: string
  readonly source: string
  readonly from: number
  readonly to: number
  readonly object: LocalEvidence
}
const byOffset = Order.mapInput(Num.Order, (range: Range) => range.from)
const incomplete = (key: string) =>
  RebuildStopped.make({
    reason: `A capture range is missing or ambiguous at ${key}. Its boundary could not be scanned. No erase started.`
  })

/**
 * Include every physical replica of a matching range without joining different snapshots, people or files.
 *
 * @category getters
 */
export const fingerprintEdits = Effect.fn("erase.fingerprintEdits")(function* (input: {
  readonly snapshot: EraseSnapshot
  readonly target: Fingerprint
}): Effect.fn.Return<
  ReadonlyArray<EraseEdit>,
  PlatformError.PlatformError | RebuildStopped,
  FileSystem.FileSystem | Digest.Digest
> {
  const { snapshot, target } = input
  const fs = yield* FileSystem.FileSystem
  let standalone = HashSet.empty<string>()
  for (const object of HashMap.values(snapshot.objects)) {
    const bytes = yield* fs.readFile(object.path)
    const matches = yield* scanChunks({ target, chunks: [{ bytes, key: object.key }] })
    standalone = HashSet.union(standalone, matches)
  }
  let referenced = HashSet.empty<string>()
  const ranges: Array<Range> = []
  for (const { sender, run, manifest } of snapshot.captures) {
    const prefix = `evidence/${sender.person}/${sender.machine}/${run}`
    for (const [index, segment] of manifest.segments.entries()) {
      const key = `${prefix}/segments/${segment.sha256}.seg`
      referenced = HashSet.add(referenced, key)
      if (!Cursor.guards.Bytes(segment.cursor)) continue
      const object = HashMap.get(snapshot.objects, key)
      if (O.isNone(object)) return yield* incomplete(key)
      const account = segment.writer.account
      const source = A.join(
        A.map(
          [
            sender.person,
            sender.machine,
            account.kind,
            ...(TextSetting.guards.Known(account) ? [account.value] : []),
            segment.source.harness,
            segment.source.repository,
            segment.source.root,
            segment.file
          ],
          (value) => `${value.length}:${value}`
        ),
        ""
      )
      ranges.push({
        key: `${prefix}:${index}`,
        source,
        from: segment.cursor.from,
        to: segment.cursor.to,
        object: object.value
      })
    }
  }
  for (const object of HashMap.values(snapshot.objects)) {
    if (Str.endsWith(object.key, ".seg") && !HashSet.has(referenced, object.key)) return yield* incomplete(object.key)
  }
  let joined = HashSet.empty<string>()
  for (const group of R.values(A.groupBy(ranges, (range) => range.source))) {
    let prior: Range | undefined
    let suffix: Array<{ readonly bytes: Uint8Array; readonly key: string }> = []
    const aliases = A.groupBy(group, (range): string => `${range.from}:${range.to}:${range.object.digest}`)
    const ordered = A.sort(A.map(R.values(aliases), A.headNonEmpty), byOffset)
    for (const range of ordered) {
      if (range.from !== (prior?.to ?? 0) || range.to < range.from) return yield* incomplete(range.object.key)
      const bytes = yield* fs.readFile(range.object.path)
      if (bytes.length !== range.to - range.from) return yield* incomplete(range.object.key)
      const key = `${range.from}:${range.to}:${range.object.digest}`
      // A crossing window needs at most length-1 new bytes and length-1 earlier bytes.
      const boundary = yield* scanChunks({
        target,
        chunks: [...suffix, { key, bytes: bytes.subarray(0, target.byteLength - 1) }]
      })
      for (const id of boundary) {
        for (const occurrence of aliases[id] ?? []) joined = HashSet.add(joined, occurrence.key)
      }
      suffix.push({ key, bytes })
      let left = target.byteLength - 1
      const keep = []
      for (const piece of A.reverse(suffix)) {
        if (left === 0) break
        const tail = new Uint8Array(piece.bytes.subarray(Math.max(0, piece.bytes.length - left)))
        keep.push({ key: piece.key, bytes: tail })
        left -= tail.length
      }
      suffix = A.reverse(keep)
      prior = range
    }
  }
  let edits = HashMap.empty<string, EraseEdit>()
  for (const key of standalone) {
    const entry = HashMap.get(snapshot.objects, key)
    if (O.isSome(entry)) edits = HashMap.set(edits, key, EraseEdit.make({ key, before: entry.value.digest }))
  }
  for (const { sender, run, manifest } of snapshot.captures) {
    const prefix = `evidence/${sender.person}/${sender.machine}/${run}`
    const key = `${prefix}/manifest.json`
    const old = HashMap.get(snapshot.objects, key)
    if (O.isNone(old)) return yield* incomplete(key)
    const retained = A.filter(
      manifest.segments,
      (segment, index) =>
        !HashSet.has(standalone, `${prefix}/segments/${segment.sha256}.seg`) &&
        !HashSet.has(joined, `${prefix}:${index}`)
    )
    if (HashSet.has(standalone, key) && A.isReadonlyArrayNonEmpty(retained))
      return yield* RebuildStopped.make({
        reason: "The fingerprint matches a manifest that also describes surviving evidence. No erase started."
      })
    if (retained.length === manifest.segments.length) continue
    const kept = HashSet.fromIterable(A.map(retained, (segment) => segment.sha256))
    for (const segment of manifest.segments) {
      if (HashSet.has(kept, segment.sha256)) continue
      const blob = HashMap.get(snapshot.objects, `${prefix}/segments/${segment.sha256}.seg`)
      if (O.isNone(blob)) return yield* incomplete(key)
      edits = HashMap.set(edits, blob.value.key, EraseEdit.make({ key: blob.value.key, before: blob.value.digest }))
    }
    const replacement =
      A.isReadonlyArrayNonEmpty(retained) && !HashSet.has(standalone, key)
        ? { retained: Manifest.make({ ...manifest, segments: retained }) }
        : {}
    edits = HashMap.set(edits, key, EraseEdit.make({ key, before: old.value.digest, ...replacement }))
  }
  return edits.pipe(HashMap.values, A.fromIterable)
})
