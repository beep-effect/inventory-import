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
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { Mismatch } from "../ProtocolReplay.ts"
import { replay, stepsOf } from "../ProtocolReplay.ts"
import { TraceText } from "../Trace.schema.ts"

const folder = new URL("../traces/", import.meta.url)

/** Every trace file, by name, with its text decoded. */
const traces = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const names = A.sort(A.filter(yield* fs.readDirectory(folder.pathname), Str.endsWith(".itf.json")), Str.Order)
  return yield* Effect.forEach(
    names,
    (name) =>
      fs.readFileString(new URL(name, folder).pathname).pipe(
        Effect.flatMap(S.decodeUnknownEffect(TraceText)),
        Effect.map((trace) => ({ name, trace }))
      ),
    { concurrency: 1 }
  )
}).pipe(Effect.provide(NodeFileSystem.layer))

describe("the model's traces, replayed on the real writer and walk", () => {
  it.effect(
    "every step stores what the model says",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError | S.SchemaError> {
      const all = yield* traces
      expect(all.length).toBeGreaterThan(0)
      const found = yield* Effect.forEach(
        all,
        ({ name, trace }) =>
          Effect.scoped(replay(stepsOf(trace))).pipe(
            Effect.map(O.map((mismatch): Mismatch & { readonly trace: string } => ({ ...mismatch, trace: name })))
          ),
        { concurrency: 1 }
      )
      const mismatches = A.getSomes(found)
      expect(mismatches, JSON.stringify(A.take(mismatches, 3), null, 2)).toEqual([])
    }, Effect.orDie),
    120_000
  )
})
