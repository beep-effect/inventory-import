/**
 * Gate 11 reads one confirmed batch from stdin and prints a receipt only on success.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"

import { UnknownValue } from "@beep/schema/Wire"

import { ConfirmedRead, validateCatalog } from "./Catalog.rules.ts"

Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const stdio = yield* Stdio.Stdio
  const input = yield* stdio.stdin.pipe(Stream.decodeText(), Stream.mkString)
  const read = yield* ConfirmedRead.fromJson(input).pipe(Effect.flatMap(ConfirmedRead.encode))
  const source = yield* path.fromFileUrl(new URL("../generated/inventory.shacl.ttl", import.meta.url))
  const shapes = yield* fs.readFileString(source)
  const receipt = yield* validateCatalog({ read, shapes, expectedCount: 155 })
  yield* UnknownValue.FromJson.encodeEffect(receipt).pipe(Effect.flatMap(Console.log))
}).pipe(Effect.provide(BunServices.layer), BunRuntime.runMain)
