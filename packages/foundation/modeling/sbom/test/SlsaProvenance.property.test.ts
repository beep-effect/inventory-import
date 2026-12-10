import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Str from "effect/String"

import {
  GitHubWorkflowProvenance,
  SlsaBuildDefinition,
  SlsaProvenance,
  SlsaRunDetails
} from "@beep/sbom/SlsaProvenance"

import { defaultRuns, roundTrips } from "./support/fcRuns.ts"

describe("SlsaProvenance property floor", () => {
  roundTrips("SlsaBuildDefinition", SlsaBuildDefinition)
  roundTrips("SlsaRunDetails", SlsaRunDetails)
  roundTrips("GitHubWorkflowProvenance", GitHubWorkflowProvenance)
  roundTrips("SlsaProvenance", SlsaProvenance)
})

it.effect.prop(
  "workflow extraction preserves the first occurrence and the first-at path boundary",
  [Arbitrary.schema(GitHubWorkflowProvenance)],
  Effect.fnUntraced(function* ([input]): Effect.fn.Return<void> {
    const provenance = SlsaProvenance.forGitHubWorkflow(input)
    const expected = pipe(
      input.workflowRef,
      Str.replace(`${input.repository}/`, ""),
      Str.split("@"),
      A.take(1),
      A.join("")
    )
    assert.strictEqual(provenance.buildDefinition.externalParameters.workflow.path, expected)
    assert.strictEqual(
      provenance.buildDefinition.externalParameters.workflow.repository,
      `${input.serverUrl}/${input.repository}`
    )
    assert.deepStrictEqual(provenance.buildDefinition.resolvedDependencies, [
      { uri: `git+${input.serverUrl}/${input.repository}@${input.ref}`, digest: { gitCommit: input.sha } }
    ])
  }),
  defaultRuns
)
