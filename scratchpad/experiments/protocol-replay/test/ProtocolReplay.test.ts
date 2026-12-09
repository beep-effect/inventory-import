/**
 * Replays every trace Quint wrote of `model/confirmWalk.qnt` on the catalog's real model (the registered writer and
 * walk on the memory host), comparing what is stored with the model's state after each step. The traces are files
 * of `traces/`, written by:
 *
 * quint run --main=asCoded --mbt --max-samples=80 --n-traces=80 --max-steps=12 --seed=0x7472696131
 * --invariant=allRules --out-itf='traces/trace{seq}.itf.json' model/confirmWalk.qnt
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { replay, stepsOf } from "../ProtocolReplay.ts"
import { TraceText } from "../Trace.schema.ts"

const folder = new URL("../traces/", import.meta.url)

/** Every trace file, by name, with its text decoded. */
const traces = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const listed = yield* fs.readDirectory(folder.pathname)
  const names = A.sort(A.filter(listed, Str.endsWith(".itf.json")), Str.Order)
  return yield* Effect.forEach(
    names,
    (name) =>
      fs.readFileString(new URL(name, folder).pathname).pipe(
        Effect.flatMap(S.decodeUnknownEffect(TraceText)),
        Effect.map((trace) => ({ name, trace }))
      ),
    { concurrency: 1 }
  )
})

layer(NodeFileSystem.layer)("the model's traces, replayed on the real writer and walk", (it) => {
  it.effect(
    "every step stores what the model says",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError | StorageUnavailable,
      FileSystem.FileSystem
    > {
      const all = yield* traces
      expect(all.length).toBeGreaterThan(0)
      const found = yield* Effect.forEach(
        all,
        ({ name, trace }) =>
          Effect.scoped(replay(stepsOf(trace))).pipe(Effect.map(O.map((mismatch) => ({ trace: name, ...mismatch })))),
        { concurrency: 1 }
      )
      const differ = A.getSomes(found)
      const first = Formatter.formatJson(A.take(differ, 1), { space: 2 })
      expect(differ, `${differ.length} of ${all.length} traces differ; the first: ${first}`).toEqual([])
    }),
    120_000
  )
})
