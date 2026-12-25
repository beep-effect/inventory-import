/**
 * Public domain entry points follow the domain kinds in Kinds.schema.ts.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import manifest from "../package.json" with { type: "json" }

layer(NodeFileSystem.layer)("domain exports", (it) => {
  it.effect(
    "1. opens each declared public domain kind and keeps implementation files private",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
      const publicKinds = [
        "aggregate",
        "api",
        "command",
        "context",
        "event",
        "memory",
        "middleware",
        "model",
        "port",
        "rejection",
        "rewrite",
        "rules",
        "state",
        "value",
        "view"
      ]
      const fs = yield* FileSystem.FileSystem
      const files = yield* fs.readDirectory("src", { recursive: true })
      const declared = A.filter(publicKinds, (kind) => A.some(files, Str.endsWith(`.${kind}.ts`)))
      const entries = A.map(declared, (kind) => Tuple.make(`./*.${kind}`, `./src/*.${kind}.ts`))
      expect(manifest.exports).toEqual({
        "./package.json": "./package.json",
        ...R.fromEntries(entries),
        "./internal/*": null
      })
      expect(manifest.exports).not.toHaveProperty(["./*.query"])
      expect(manifest.exports).not.toHaveProperty(["./*.projection"])
    })
  )
})
