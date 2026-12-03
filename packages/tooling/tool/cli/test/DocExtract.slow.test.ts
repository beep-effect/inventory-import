/**
 * The documentation extractor on this repository's catalog domain package: its model decodes against the schema,
 * holds a module record for each of its files and a record for each export, and reads back from its JSON the same.
 * Slow: the package is read in its own TypeScript program, which takes some seconds.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { DocExtractor, DocExtractorLive } from "../src/commands/Docs/DocExtract.service.ts"
import { DocModelJson } from "../src/commands/Docs/DocModel.schema.ts"

const here = new URL("../../../../../", import.meta.url).pathname

const real = DocExtractorLive.pipe(
  Layer.provideMerge(Repo.layer({ cwd: here })),
  Layer.provide(Digest.layerWebCrypto),
  Layer.provideMerge(NodeServices.layer)
)

layer(real, { timeout: "120 seconds" })("docs model of catalog-domain", (it) => {
  it.effect(
    "decodes against the schema and reads back from its JSON",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, RepoError | S.SchemaError, DocExtractor> {
        const extractor = yield* DocExtractor
        const packages = yield* extractor.packages
        const domain = A.filter(packages, (pkg) => pkg.dir === "packages/catalog/domain")
        expect(A.map(domain, (pkg) => pkg.name)).toEqual(["@inventory/catalog-domain"])
        const model = yield* extractor.model({ packages: domain, generatedAt: O.none() })
        expect(A.length(model.modules)).toBe(A.length(A.flatMap(domain, (pkg) => pkg.files)))
        expect(A.length(model.apis)).toBeGreaterThan(1000)
        const workspaceHash = yield* extractor.workspaceHash(packages)
        const hash = yield* extractor.inputHash({ packages: domain, workspaceHash })
        assertSome(model.inputHash, hash)
        const json = yield* S.encodeEffect(DocModelJson)(model)
        const again = yield* S.decodeEffect(DocModelJson)(json)
        expect(A.length(again.apis)).toBe(A.length(model.apis))
      },
      Effect.timeout("110 seconds"),
      Effect.orDie
    ),
    { timeout: 120_000 }
  )
})
