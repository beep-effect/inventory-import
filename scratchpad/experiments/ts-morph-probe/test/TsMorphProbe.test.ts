import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as S from "effect/Schema"

import { runProbe } from "../TsMorphProbe.ts"

const resultJson = S.fromJsonString(S.Unknown, { space: 2 })

// A link to an imported name: the symbol at the name is the import alias in Model.schema.ts; its declaration is in
// Rdf.vocab.ts.
const modelSchema = "packages/foundation/modeling/vocabulary/src/Model.schema.ts"
const rdfVocab = "packages/foundation/modeling/vocabulary/src/Rdf.vocab.ts"

layer(NodeServices.layer, { excludeTestServices: true })("ts-morph-probe", (it) => {
  it.effect(
    "reads every own source file of every package",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof runProbe>>,
      NodeServices.NodeServices
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = path.join(import.meta.dirname, "..", "..", "..", "..")
      const result = yield* runProbe(root)
      const state = path.join(import.meta.dirname, "..", ".state")
      yield* fs.makeDirectory(state, { recursive: true })
      const json = yield* S.encodeEffect(resultJson)(result)
      yield* fs.writeFileString(path.join(state, "result.json"), `${json}\n`)
      // This measures the actual probe, so the live monotonic clock must move.
      expect(result.millis).toBeGreaterThan(0)
      // Every file loads and is read.
      expect(result.files).toBeGreaterThan(0)
      expect(result.failures).toEqual([])
      expect(result.readings.length).toBe(result.files)
      // Every exported dual has two or more call signatures: the checker reads its type, not `any`.
      expect(
        A.filter(result.readings, (reading) => A.isReadonlyArrayNonEmpty(reading.dualsWithFewerSignatures))
      ).toEqual([])
      expect(A.reduce(result.readings, 0, (sum, reading) => sum + reading.dualExports)).toBeGreaterThan(0)
      // The only name with no symbol is the URL of a @see in tour.tsx; no import resolves nowhere.
      expect(
        A.map(
          A.filter(result.readings, (reading) => A.isReadonlyArrayNonEmpty(reading.unresolvedLinks)),
          (reading) => [reading.file, reading.unresolvedLinks]
        )
      ).toEqual([["packages/foundation/ui-system/ui/src/components/tour.tsx", ["https"]]])
      expect(A.flatMap(result.readings, (reading) => reading.linksWithoutDeclaration)).toEqual([])
      // An imported link target is read to its declaration, not to the import line.
      const model = A.findFirst(result.readings, (reading) => reading.file === modelSchema)
      O.match(model, {
        onNone: () => expect.fail("The probe did not read the model schema"),
        onSome: (reading) => {
          expect(reading.linkTargets).toContainEqual({ name: "RdfVocab", declaredIn: rdfVocab })
          expect(reading.linksThroughAlias).toBeGreaterThan(0)
        }
      })
    }),
    { timeout: 30 * 60_000 }
  )
})
