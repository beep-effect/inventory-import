/**
 * A saved schema with an enum of no values still authorizes operations; any other invalid schema does not.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"

import * as G from "graphql"

import { readCaptureSchema } from "../src/CaptureSchema.task.ts"

const emptyEnum = "type Query { logo: Logo, name: String }\nenum Logo"
const emptyObject = "type Query { name: String }\ntype Empty"

layer(NodeServices.layer)("saved capture schemas", (it) => {
  it.effect(
    "admits an enum of no values, validates operations against it, and refuses any other invalid schema",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const directory = yield* fs.makeTempDirectoryScoped()
      yield* fs.writeFileString(paths.join(directory, "enum.graphql"), emptyEnum)
      yield* fs.writeFileString(paths.join(directory, "object.graphql"), emptyObject)
      const schema = yield* readCaptureSchema({ directory, file: "enum.graphql" })
      const name = G.validate(schema, G.parse("{ name }"))
      expect(name).toHaveLength(0)
      const unknown = G.validate(schema, G.parse("{ missing }"))
      expect(unknown).toHaveLength(1)
      const failure = yield* Effect.flip(readCaptureSchema({ directory, file: "object.graphql" }))
      expect(failure).toBe("The saved GraphQL schema is invalid. Capture cannot authorize GraphQL operations with it.")
    })
  )
})
