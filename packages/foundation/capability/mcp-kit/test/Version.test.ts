/**
 * `VERSION` mirrors the package.json `version` field.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"

import { VERSION } from "@beep/mcp-kit/Version"

layer(NodeFileSystem.layer)("@beep/mcp-kit VERSION", (it) => {
  it.effect(
    "matches the package.json version",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      FileSystem.FileSystem
    > {
      const fs = yield* FileSystem.FileSystem
      const text = yield* fs.readFileString(new URL("../package.json", import.meta.url).pathname)
      const packageJson = yield* S.decodeEffect(
        // The part of a package.json read here: its version.
        S.fromJsonString(S.Struct({ version: S.String }))
      )(text)

      expect(VERSION).toBe(packageJson.version)
    })
  )
})
