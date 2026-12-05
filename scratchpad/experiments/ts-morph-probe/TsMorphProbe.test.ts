import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as S from "effect/Schema"

import { join } from "@beep/utils/Path"

import { runProbe } from "./TsMorphProbe.ts"

// The experiment's folder is scratchpad/experiments/ts-morph-probe; the repository is three folders up.
const root = join(import.meta.dirname, "..", "..", "..")

// A link to an imported name: the symbol at the name is the import alias in Model.schema.ts; its declaration is in
// Rdf.vocab.ts.
const modelSchema = "packages/foundation/modeling/vocabulary/src/Model.schema.ts"
const rdfVocab = "packages/foundation/modeling/vocabulary/src/Rdf.vocab.ts"

layer(NodeServices.layer, { excludeTestServices: true })("ts-morph-probe", (it) => {
  it.effect(
    "reads every own source file of every package",
    () =>
      Effect.gen(function* () {
        const result = yield* runProbe(root)
        const state = join(import.meta.dirname, ".state")
        const fs = yield* FileSystem.FileSystem
        yield* fs.makeDirectory(state, { recursive: true })
        const json = yield* S.encodeEffect(S.fromJsonString(S.Unknown, { space: 2 }))(result)
        yield* fs.writeFileString(join(state, "result.json"), json + "\n")
        // This measures the actual probe, so the live monotonic clock must move.
        expect(result.millis).toBeGreaterThan(0)
        // Every file loads and is read.
        expect(result.files).toBeGreaterThan(0)
        expect(result.failures).toEqual([])
        expect(result.readings.length).toBe(result.files)
        // Every exported dual has two or more call signatures: the checker reads its type, not `any`.
        expect(A.filter(result.readings, (reading) => reading.dualsWithFewerSignatures.length > 0)).toEqual([])
        expect(A.reduce(result.readings, 0, (sum, reading) => sum + reading.dualExports)).toBeGreaterThan(0)
        // The only name with no symbol is the URL of a @see in tour.tsx; no import resolves nowhere.
        expect(
          A.map(
            A.filter(result.readings, (reading) => reading.unresolvedLinks.length > 0),
            (reading) => [reading.file, reading.unresolvedLinks]
          )
        ).toEqual([["packages/foundation/ui-system/ui/src/components/tour.tsx", ["https"]]])
        expect(A.flatMap(result.readings, (reading) => reading.linksWithoutDeclaration)).toEqual([])
        // An imported link target is read to its declaration, not to the import line.
        const model = A.findFirst(result.readings, (reading) => reading.file === modelSchema)
        expect(model._tag).toBe("Some")
        if (model._tag === "Some") {
          expect(model.value.linkTargets).toContainEqual({ name: "RdfVocab", declaredIn: rdfVocab })
          expect(model.value.linksThroughAlias).toBeGreaterThan(0)
        }
      }),
    { timeout: 30 * 60_000 }
  )
})
