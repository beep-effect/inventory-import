---
type: History
title: "The workflow package is @beep/workflow"
description: "Step 1 records the package the command made, and the extra problem tags a total save-time check needs."
---

# Step 1, the package

`bun run beep create-package workflow --family foundation --kind modeling` made `@beep/workflow` at
`packages/foundation/modeling/workflow`. The family is foundation and the kind is modeling, the same place as the
other schema libraries that hold no runtime of their own. One package holds the schemas, the pure check and reducer,
and the in-memory contracts. Nothing in the app imports it yet.

The eight schemas of the first acceptance line are `WorkflowDefinition`, `WorkflowState`, `Transition`,
`CatalogName`, `WorkflowEvent`, `DefinitionProblem`, `WorkflowSnapshot` and `StepOutcome`. `DefinitionProblem` and
`StepOutcome` are tagged unions. A snapshot embeds the whole definition it started on. The version is a positive
integer. A missing list of transitions, guards, actions or taken steps decodes as empty. Whether names are in a
catalogue, and whether the states connect, is left to the save-time check so a generated definition stays locally
checkable.

The four problems the objective names are `UnreachableState`, `UnknownName` (role `Guard` or `Action`),
`NoEndingState` and `DuplicateTransition`. The check is total, so the union also has `DuplicateStateName`,
`UnknownInitial`, `UnknownFrom` and `UnknownTo`. A refusal from the reducer also has `Ambiguous`,
`GuardNotAnswered`, `UnknownState` and `UnknownDestination`, beside `AlreadyFinished`, `NoTransition` and
`GuardRefused`. Those extras are the implementer's choice so a dangling value is refused as data.
