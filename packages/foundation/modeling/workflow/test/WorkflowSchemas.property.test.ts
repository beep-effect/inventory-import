/**
 * Each workflow schema generates only values it accepts.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import * as R from "effect/Record"
import * as TestSchema from "effect/testing/TestSchema"

import { CatalogName } from "@beep/workflow/CatalogName"
import { DefinitionProblem } from "@beep/workflow/DefinitionProblem"
import { StepOutcome } from "@beep/workflow/StepOutcome"
import { Transition, WorkflowDefinition, WorkflowEvent, WorkflowState } from "@beep/workflow/WorkflowDefinition"
import { WorkflowSnapshot } from "@beep/workflow/WorkflowSnapshot"

for (const [name, schema] of R.toEntries({
  CatalogName,
  WorkflowState,
  Transition,
  WorkflowDefinition,
  WorkflowEvent,
  DefinitionProblem,
  WorkflowSnapshot,
  StepOutcome
})) {
  it(`${name} generates only valid values`, () => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration({ runs: 20 })
  })
}
