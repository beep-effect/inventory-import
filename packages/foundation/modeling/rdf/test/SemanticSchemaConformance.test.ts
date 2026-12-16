import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertFailure, assertNone, assertSome, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { semanticSpecificationsFromConformance } from "@beep/rdf/SemanticSchemaConformance"
import type { SemanticSchemaMetadata } from "@beep/rdf/SemanticSchemaMetadata"
import {
  SemanticSchemaSpecification,
  annotateSemanticSchema,
  collectSemanticSchemaMetadata,
  collectSemanticSchemaMetadataResult,
  getSemanticSchemaMetadata,
  getSemanticSchemaMetadataResult,
  makeSemanticSchemaMetadata,
  makeSemanticSchemaMetadataResult
} from "@beep/rdf/SemanticSchemaMetadata"
import { makeAnnotation } from "@beep/schema/Conformance"
import { defect } from "@beep/utils/Defect"

import { mapResultFailureTag } from "./helpers/FailureTags.ts"

const decodeUnknownSemanticSchemaSpecificationResult = S.decodeUnknownResult(SemanticSchemaSpecification)
const encodeSemanticSchemaSpecificationResult = S.encodeResult(SemanticSchemaSpecification)

const semanticMetadata = {
  kind: "Identifier",
  canonicalName: "RootIdentifier",
  overview: "Root identifier metadata.",
  status: "Stable",
  specifications: [{ name: "Example Profile", disposition: "Informative" }],
  equivalenceBasis: "String equality."
} satisfies SemanticSchemaMetadata.Encoded

const conformanceAnnotation = {
  sources: [
    {
      id: "primary-spec",
      title: "Primary Specification",
      role: "primarySpecification",
      canonicalUrl: "https://example.com/spec",
      revision: { kind: "release", version: "1.0" },
      contentSha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    },
    {
      id: "best-practice",
      title: "Best Practice Guide",
      role: "bestPractice",
      canonicalUrl: "https://example.com/guide",
      revision: { kind: "datedSnapshot", date: "2026-08-30" },
      contentSha256: "ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb"
    }
  ],
  profiles: [
    {
      id: "example",
      title: "Example",
      version: "1.0",
      description: "Example conformance profile.",
      sourceIds: ["primary-spec", "best-practice"],
      invariantIds: ["example.rule"]
    }
  ],
  invariants: [
    {
      id: "example.rule",
      title: "Example rule",
      statement: "The value satisfies the example rule.",
      strength: "must",
      scope: "value",
      decidability: "localRuntime",
      enforcement: [{ kind: "runtime", validator: "Example.validate" }],
      references: [{ sourceId: "primary-spec" }, { sourceId: "best-practice" }]
    }
  ]
} satisfies Parameters<typeof makeAnnotation>[0]

const revisionAnnotation = {
  sources: [
    {
      id: "git-source",
      title: "Git Source",
      role: "primarySpecification",
      canonicalUrl: "https://example.com/git",
      revision: {
        kind: "gitCommit",
        repository: "https://example.com/repository.git",
        commit: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
      },
      contentSha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      license: "CC-BY-4.0",
      scope: "Sections 1-3"
    },
    {
      id: "release-source",
      title: "Release Source",
      role: "normativeDependency",
      canonicalUrl: "https://example.com/release",
      revision: { kind: "release", version: "pkg@1" },
      contentSha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    },
    {
      id: "dated-source",
      title: "Dated Source",
      role: "conformanceCorpus",
      canonicalUrl: "https://example.com/dated",
      revision: { kind: "datedSnapshot", date: "2026-08-30" },
      contentSha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    },
    {
      id: "registry-source",
      title: "Registry Source",
      role: "registry",
      canonicalUrl: "https://example.com/registry",
      revision: { kind: "registryVersion", registry: "example@registry", version: "1:2" },
      contentSha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    },
    {
      id: "retrieved-source",
      title: "Retrieved Source",
      role: "bestPractice",
      canonicalUrl: "https://example.com/retrieved",
      revision: { kind: "retrievedSnapshot", retrievedOn: "2026-08-30" },
      contentSha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    },
    {
      id: "package-source",
      title: "Package Source",
      role: "implementationReference",
      canonicalUrl: "https://example.com/package",
      revision: { kind: "packageRevision", packageName: "pkg", version: "1" },
      contentSha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    }
  ],
  profiles: [
    {
      id: "revision-profile",
      title: "Revision Profile",
      version: "1.0",
      description: "Exercises every supported revision identity.",
      sourceIds: [
        "git-source",
        "release-source",
        "dated-source",
        "registry-source",
        "retrieved-source",
        "package-source"
      ],
      invariantIds: ["revision.rule"]
    }
  ],
  invariants: [
    {
      id: "revision.rule",
      title: "Revision rule",
      statement: "Every registered authority retains its exact revision identity.",
      strength: "must",
      scope: "value",
      decidability: "localRuntime",
      enforcement: [{ kind: "runtime", validator: "semanticSpecificationsFromConformance" }],
      references: [
        { sourceId: "git-source" },
        { sourceId: "release-source" },
        { sourceId: "dated-source" },
        { sourceId: "registry-source" },
        { sourceId: "retrieved-source" },
        { sourceId: "package-source" }
      ]
    }
  ]
} satisfies Parameters<typeof makeAnnotation>[0]

describe("semantic schema conformance", () => {
  it("preserves the legacy first-result accessor and exposes all nested metadata", () => {
    const Child = annotateSemanticSchema(S.String, {
      ...semanticMetadata,
      canonicalName: "ChildIdentifier"
    })
    const Root = Child.pipe(S.Array, annotateSemanticSchema(semanticMetadata))

    expect(A.map(collectSemanticSchemaMetadata(Root), ({ canonicalName }) => canonicalName)).toEqual([
      "RootIdentifier",
      "ChildIdentifier"
    ])
    assertSome(
      Root.pipe(
        getSemanticSchemaMetadata,
        O.map(({ canonicalName }) => canonicalName)
      ),
      "RootIdentifier"
    )
    deepStrictEqual(
      pipe(getSemanticSchemaMetadataResult(Root), Result.map(O.map(({ canonicalName }) => canonicalName))),
      Result.succeed(O.some("RootIdentifier"))
    )
  })

  it("validates collected annotation payloads before exposing them", () => {
    const Invalid = S.String.annotate(R.singleton<string, string>("semanticSchemaMetadata", "not-metadata"))

    const collectedResult = collectSemanticSchemaMetadataResult(Invalid)
    const metadataResult = makeSemanticSchemaMetadataResult({ kind: "Unknown" })

    assertFailure(mapResultFailureTag(collectedResult), "SchemaError")
    Result.match(collectedResult, {
      onSuccess: () => expect.unreachable(),
      onFailure: (failure) => expect(failure).toBeInstanceOf(S.SchemaError)
    })
    expect(() => collectSemanticSchemaMetadata(Invalid)).toThrow(S.SchemaError)
    assertFailure(mapResultFailureTag(metadataResult), "SchemaError")
    Result.match(metadataResult, {
      onSuccess: () => expect.unreachable(),
      onFailure: (failure) => expect(failure).toBeInstanceOf(S.SchemaError)
    })
    expect(() => makeSemanticSchemaMetadata({ ...semanticMetadata, canonicalName: "" })).toThrow(S.SchemaError)
  })

  it("returns a schema failure when a Suspend thunk throws during metadata traversal", () => {
    class BrokenThunkError extends S.TaggedError<BrokenThunkError, { readonly brand: unique symbol }>()(
      "BrokenThunkError",
      {
        message: S.String
      }
    ) {}
    const Broken = S.suspend((): S.Codec<string> => defect(BrokenThunkError.make({ message: "boom" })))

    const result = collectSemanticSchemaMetadataResult(Broken)

    assertFailure(mapResultFailureTag(result), "SchemaError")
    Result.match(result, {
      onSuccess: () => expect.unreachable(),
      onFailure: (failure) => expect(failure).toBeInstanceOf(S.SchemaError)
    })
    expect(() => collectSemanticSchemaMetadata(Broken)).toThrow(S.SchemaError)
  })

  it("projects source order, revision labels, and normative disposition", () => {
    const specifications = semanticSpecificationsFromConformance(makeAnnotation(conformanceAnnotation))

    expect(A.map(specifications, ({ name }) => name)).toEqual(["Primary Specification", "Best Practice Guide"])
    deepStrictEqual(
      A.map(specifications, ({ version }) => version),
      [O.some("release:1.0"), O.some("datedSnapshot:2026-08-30")]
    )
    expect(A.map(specifications, ({ disposition }) => disposition)).toEqual(["Normative", "Informative"])
    deepStrictEqual(
      A.map(specifications, ({ sourceId }) => sourceId),
      [O.some("primary-spec"), O.some("best-practice")]
    )
  })

  it("retains every provenance field and distinguishes all revision variants", () => {
    const specifications = semanticSpecificationsFromConformance(makeAnnotation(revisionAnnotation))
    const labels = A.map(specifications, ({ version }) => O.getOrThrow(version))

    expect(labels).toEqual([
      "gitCommit:https%3A%2F%2Fexample.com%2Frepository.git#aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "release:pkg%401",
      "datedSnapshot:2026-08-30",
      "registryVersion:example%40registry@1%3A2",
      "retrievedSnapshot:2026-08-30",
      "packageRevision:pkg@1"
    ])
    expect(A.dedupe(labels)).toHaveLength(6)
    expect(A.map(specifications, ({ sourceId }) => O.getOrThrow(sourceId))).toEqual(
      revisionAnnotation.profiles[0].sourceIds
    )
    expect(A.map(specifications, ({ sourceRole }) => O.getOrThrow(sourceRole))).toEqual([
      "primarySpecification",
      "normativeDependency",
      "conformanceCorpus",
      "registry",
      "bestPractice",
      "implementationReference"
    ])
    expect(A.map(specifications, ({ revision }) => O.getOrThrow(revision).kind)).toEqual([
      "gitCommit",
      "release",
      "datedSnapshot",
      "registryVersion",
      "retrievedSnapshot",
      "packageRevision"
    ])
    expect(
      A.map(specifications, ({ revision }) => revision.pipe(O.getOrThrow, (value) => Struct.assign(value, {})))
    ).toEqual(A.map(revisionAnnotation.sources, ({ revision }) => revision))
    const firstSpecification = specifications[0]
    const secondSpecification = specifications[1]
    assertDefined(firstSpecification)
    assertDefined(secondSpecification)
    assertSome<string>(
      firstSpecification.contentSha256,
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    )
    assertSome(firstSpecification.license, "CC-BY-4.0")
    assertSome(firstSpecification.scope, "Sections 1-3")
    assertNone(secondSpecification.license)

    const roundTrip = pipe(
      encodeSemanticSchemaSpecificationResult(firstSpecification),
      Result.flatMap(decodeUnknownSemanticSchemaSpecificationResult)
    )
    deepStrictEqual(roundTrip, Result.succeed(firstSpecification))
  })
})
