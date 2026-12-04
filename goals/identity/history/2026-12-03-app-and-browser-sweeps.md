---
type: History
title: The inventory applications and browser packages adopt package identity
description: Seven workspaces name their schemas, errors and services through their package composers.
date: 2026-12-03
---

The sweep covers `apps/inventory`, `apps/model`, `packages/access/web`, `packages/client`, `packages/review`,
`packages/foundation/ui-system/ui` and `packages/foundation/ui-system/form`. The inventory web, Worker, CLI and
Node build projects include the same app composer.

The review draft tests assert the shortened package names and escaped JSON Schema references alongside the
stored-value checks. Access web tests assert the new package root for schemas and the client service.
Client tests assert the shortened transport codec identifiers and the new expected-type text for status kind.
The sign-up refusal-code test now names its codec. The form tests still require field errors to name the
underlying type, including within unions, lazy members and literal discriminants. The formatter uses
Effect's AST renderer for structural type text and passes it to the issue formatter.

## Descriptions taken from declaration comments

- Inventory CLI and journeys. `CommandFailed`, `ToolExited`, `ToolUnstarted`, `CheckFailed`, `StepThrew`,
  `BrowserMissing`, `ServerStopped`, `ServerLate` and `JourneyFailed`.
- Inventory server and build. `SourcesUnreachable`, `CounterFailed`, `ModelsUnreachable`,
  `UnreadablePage` and `SafeRedirectPath`.
- Model Worker. `SweepStepFailed`.
- Access web. `OrganizationNameField` and `RefusedBox`.
- Review. `Count`, `Cells`, `HeldBy`, `GroupPatches`, `GroupRows`, `CheckedEditText` and `FileNotKept`.
- UI. `OrderingOperators`.

## Descriptions written from fields and callers

- Client. `FailureText` describes the message catalog, and `ModelTrouble`, `DraftBusy`, `FileProblem`,
  `ReadFailed` and `FileNotKept` describe the incoming shapes the catalog handles.
- Review. `PhoneDrawerChunkNotLoaded` describes a failed load of the drawer code.
- UI. `ColumnVariants` and `NavigationDirections` describe the grid's column behavior and keyboard movement.
  `FilterVariants` and `FilterOperators` describe the table's filter controls and comparisons.

## Names settled

The search box's private class uses `TableSearchText`. The exported cell-to-text schema takes `SearchText`.
The internal `FixGroupData`, `ColumnData` and `EditTextShape` names now match their declarations.
`FixGroup` and `CheckedEditText` take their own names at their schema boundaries. `FormPressFailed`
uses the literal tag at its declaration.

OpenAPI drops the former identity spelling. A numbered component can now fold into its short-named
original after dependent references shorten, with a regression test for that case. Component descriptions
and examples remain part of the equality check.

## Verification

| Workspace | Fast tests passed |
| --- | ---: |
| Inventory app | 271 |
| Model app | 111 |
| Access web | 228 |
| Client | 203 |
| Review | 334 |
| UI | 115 |
| Form | 95 |

Type checks, lint and the fast suites passed locally, as did the boundaries law. The inventory HTTP test
requires every reference to resolve, every component to have a short name, and `LeadDaysCount`,
`ReorderAtCount` and `NewSavedDecisions` to keep their descriptions and examples.
