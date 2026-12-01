/**
 * The schema index extractor is loaded lazily, when the index is generated. A missing extractor or dependency is a
 * `RepoError` naming the extractor, which the CLI says as it says any file it cannot use, not a defect with a stack.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"

import { vi } from "vitest"

import { throwInTest } from "@beep/test-throw"

import { RepoError } from "../src/Cli.errors.ts"
import type { IdiomIndexFile } from "../src/commands/IdiomIndex/IdiomIndex.schema.ts"
import { generateSchemaIndexFiles } from "../src/commands/SchemaIdioms/SchemaIdioms.task.ts"

// Asking for the extractor rejects, as it does when it or one of its dependencies is not installed.
vi.mock("../src/commands/SchemaIdioms/SchemaIndexExtract.task.ts", () =>
  throwInTest(new TypeError("Cannot find package 'ts-morph' imported from SchemaIndexExtract.task.ts"))
)

layer(NodeServices.layer)("the schema index extractor, loaded lazily", (it) => {
  it.effect(
    "is a RepoError naming the extractor when its import is rejected",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      ReadonlyArray<IdiomIndexFile>,
      FileSystem.FileSystem | Path.Path
    > {
      // A defect would end the test here: only a failure is flipped into a value.
      const failure = yield* Effect.flip(generateSchemaIndexFiles("/repo"))
      expect(failure).toBeInstanceOf(RepoError)
      expect(failure).toMatchObject({
        path: "packages/tooling/tool/cli/src/commands/SchemaIdioms/SchemaIndexExtract.task.ts"
      })
      expect(failure.message).toContain(
        "packages/tooling/tool/cli/src/commands/SchemaIdioms/SchemaIndexExtract.task.ts, the schema index extractor, could not be loaded: "
      )
      expect(failure.message).toContain("Cannot find package 'ts-morph'")
    })
  )
})
