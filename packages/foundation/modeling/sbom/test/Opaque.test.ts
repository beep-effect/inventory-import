import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { InTotoStatementInput, InTotoSubject, InTotoSubjectInput, Sha256Digest } from "@beep/sbom/InTotoStatement"
import { NtiaElement } from "@beep/sbom/NtiaReport"
import { SbomInput, SbomJsonOptions } from "@beep/sbom/Sbom"
import { Component, Contact, ExternalReference, SbomDocument, SbomMetadata, Supplier } from "@beep/sbom/SbomDocument"
import { ComponentInput, CopyrightYears, SbomMetadataOptions } from "@beep/sbom/SbomMetadataSource"
import { SigstoreBundle } from "@beep/sbom/SigstoreBundle"
import {
  GitHubWorkflowProvenance,
  SlsaBuildDefinition,
  SlsaProvenance,
  SlsaRunDetails
} from "@beep/sbom/SlsaProvenance"

const DIGEST = Result.getOrThrow(Sha256Digest.parseResult(Str.repeat(32)("ab")))

const component = { type: "library", name: "lib", version: "1.0.0" } as const
const contact = { name: "Ada", email: "ada@example.com" }
const supplier = { name: "Acme", url: ["https://acme.example"], contact: [contact] }
const metadata = { timestamp: "2026-01-01T00:00:00Z", component, supplier, authors: [contact] }
const claims = {
  serverUrl: "https://github.com",
  repository: "acme/app",
  ref: "refs/heads/main",
  sha: "0123456789abcdef0123456789abcdef01234567",
  eventName: "push",
  workflowRef: "acme/app/.github/workflows/release.yml@refs/heads/main",
  jobWorkflowRef: "acme/app/.github/workflows/release.yml@refs/heads/main",
  repositoryId: "1",
  repositoryOwnerId: "2",
  runnerEnvironment: "github-hosted",
  runId: "3",
  runAttempt: "1"
}
const buildDefinition = {
  buildType: "https://actions.github.io/buildtypes/workflow/v1",
  externalParameters: {
    workflow: { ref: "refs/heads/main", repository: "https://github.com/acme/app", path: "x.yml" }
  },
  internalParameters: {
    github: { event_name: "push", repository_id: "1", repository_owner_id: "2", runner_environment: "github-hosted" }
  },
  resolvedDependencies: [{ uri: "git+https://github.com/acme/app@refs/heads/main", digest: { gitCommit: "abc" } }]
}
const runDetails = { builder: { id: "https://github.com/acme/app" }, metadata: { invocationId: "https://x" } }

interface OpaqueCase {
  readonly name: string
  readonly checkStructure: () => boolean
  readonly admit: () => unknown
  readonly value: object
}

const opaqueCase = <A extends object, I extends object>(entry: {
  readonly name: string
  readonly is: (value: unknown) => value is A
  readonly make: (input: I) => A
  readonly value: I
}): OpaqueCase => ({
  name: entry.name,
  checkStructure: () => entry.is(entry.value),
  admit: () => entry.make(entry.value),
  value: entry.value
})

const cases: ReadonlyArray<OpaqueCase> = [
  opaqueCase({
    name: "ExternalReference",
    is: ExternalReference.is,
    make: ExternalReference.make,
    value: { type: "vcs", url: "https://x" }
  }),
  opaqueCase({ name: "Contact", is: Contact.is, make: Contact.make, value: contact }),
  opaqueCase({ name: "Supplier", is: Supplier.is, make: Supplier.make, value: supplier }),
  opaqueCase({ name: "Component", is: Component.is, make: Component.make, value: component }),
  opaqueCase({ name: "SbomMetadata", is: SbomMetadata.is, make: SbomMetadata.make, value: metadata }),
  opaqueCase({
    name: "SbomDocument",
    is: SbomDocument.is,
    make: SbomDocument.make,
    value: { bomFormat: "CycloneDX", specVersion: "1.6", version: 1, metadata, components: [component] }
  }),
  opaqueCase({
    name: "NtiaElement",
    is: NtiaElement.is,
    make: NtiaElement.make,
    value: { id: "timestamp", satisfied: false }
  }),
  opaqueCase({
    name: "SigstoreBundle",
    is: SigstoreBundle.is,
    make: SigstoreBundle.make,
    value: { mediaType: "application/x", verificationMaterial: {}, dsseEnvelope: {} }
  }),
  opaqueCase({
    name: "SlsaBuildDefinition",
    is: SlsaBuildDefinition.is,
    make: SlsaBuildDefinition.make,
    value: buildDefinition
  }),
  opaqueCase({ name: "SlsaRunDetails", is: SlsaRunDetails.is, make: SlsaRunDetails.make, value: runDetails }),
  opaqueCase({
    name: "SlsaProvenance",
    is: SlsaProvenance.is,
    make: SlsaProvenance.make,
    value: { buildDefinition, runDetails }
  }),
  opaqueCase({
    name: "InTotoSubject",
    is: InTotoSubject.is,
    make: InTotoSubject.make,
    value: { name: "w", digest: { sha256: DIGEST } }
  }),
  opaqueCase({
    name: "SbomInput",
    is: SbomInput.is,
    make: SbomInput.make,
    value: { root: Component.make(component), components: [] }
  }),
  opaqueCase({ name: "SbomJsonOptions", is: SbomJsonOptions.is, make: SbomJsonOptions.make, value: { space: 0 } }),
  opaqueCase({
    name: "SbomMetadataOptions",
    is: SbomMetadataOptions.is,
    make: SbomMetadataOptions.make,
    value: { supplier }
  }),
  opaqueCase({
    name: "ComponentInput",
    is: ComponentInput.is,
    make: ComponentInput.make,
    value: { name: "@acme/core" }
  }),
  opaqueCase({ name: "CopyrightYears", is: CopyrightYears.is, make: CopyrightYears.make, value: { year: 2026 } }),
  opaqueCase({
    name: "InTotoStatementInput",
    is: InTotoStatementInput.is,
    make: InTotoStatementInput.make,
    value: { subject: [], predicateType: "https://x", predicate: {} }
  }),
  opaqueCase({
    name: "InTotoSubjectInput",
    is: InTotoSubjectInput.is,
    make: InTotoSubjectInput.make,
    value: { name: "w", digest: DIGEST, predicateType: "https://x", predicate: {} }
  }),
  opaqueCase({
    name: "GitHubWorkflowProvenance",
    is: GitHubWorkflowProvenance.is,
    make: GitHubWorkflowProvenance.make,
    value: claims
  })
]

describe("the Opaque records — branded plain values, never class instances", () => {
  it("cover the 10 member-less classes, 2 static-only records and 8 option and input structs", () => {
    assert.lengthOf(cases, 20)
  })

  for (const entry of cases) {
    it(`${entry.name}: a plain record of the right shape is a member — S.is is structural`, () => {
      assertTrue(entry.checkStructure(), "membership is the schema structural check, not instanceOf")
    })

    it(`${entry.name}: make validates and copies — the result is equal but never the input`, () => {
      const admitted = entry.admit()
      assert.deepStrictEqual(admitted, entry.value)
      assert.notStrictEqual(admitted, entry.value, "make copies its input, so no caller may rely on reference identity")
    })
  }

  it("a nested value is copied too, so no caller sees its own object come back", () => {
    const root = Component.make(component)
    const document = SbomDocument.make({ bomFormat: "CycloneDX", specVersion: "1.6", version: 1, components: [root] })
    assert.deepStrictEqual(document.components[0], root)
    assert.notStrictEqual(document.components[0], root)
  })
})
