/**
 * Each kind's guide, by its ending: the one file of it to copy and the laws that hold a file of it. `docs map` prints
 * both on the map page, and refuses a file that is not there or not of its kind and a law that `bun run beep laws`
 * does not have.
 *
 * **Details**
 *
 * Both are this record beside `kinds`, not fields of a kind, keyed by the same closed list of
 * endings (`KindEnding`), so the type-check still refuses a kind with no guide, the registry's header still names no
 * file by its path, and a lane that changes what a kind holds does not meet a lane that changes its example on one
 * hunk. A file to copy is one of the Items example where the kind has one, and one of the access context's People
 * screen for a UI kind. A kind no file of the repository has yet names none, and the map says so.
 *
 * decision: each-kind-names-the-one-file-to-copy
 * decision: each-kind-lists-the-laws-that-hold-it
 * decision: a-kinds-copy-file-and-laws-live-in-a-file-beside-the-registry
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type { KindEnding } from "@beep/doc-model/KindEnding.schema"

import { KindGuide } from "./KindGuides.schema.ts"

// The laws that hold every kind's file: its ending and layer (block-files) and who may import it (boundaries).
const placed = ["block-files", "boundaries"] as const
// A schema's: an opaque class with its types under its own name, its written-out Encoded compared with its own.
const schemaLaws = ["opaque-structs", "schema-types", "encoded"] as const
// A block of a model, which verify reads.
const blockLaws = [...placed, "model-inputs"] as const
// A file of a UI package that opens it to others by its pattern key.
const opened = [...placed, "pattern-keys"] as const
// A file of components.
const componentLaws = ["component-names", "props-types", "event-props", "ref-callbacks", "fast-refresh"] as const

/**
 * The guide of every kind, by its ending.
 *
 * @category constants
 */
export const kindGuides: { readonly [Ending in KindEnding]: KindGuide } = {
  id: KindGuide.make({
    copy: O.some("packages/catalog/contract/src/values/ConfirmId.id.ts"),
    laws: [...placed, "module-folders", ...schemaLaws]
  }),
  value: KindGuide.make({
    copy: O.some("packages/catalog/contract/src/Item/values/Count.value.ts"),
    laws: [...opened, "module-folders", ...schemaLaws]
  }),
  schema: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Item/ItemText.schema.ts"),
    laws: [...opened, ...schemaLaws]
  }),
  read: KindGuide.make({
    copy: O.some("packages/catalog/contract/src/Item/Item.read.ts"),
    laws: [...placed, ...schemaLaws]
  }),
  payload: KindGuide.make({
    copy: O.some("packages/catalog/contract/src/Item/ItemQuery.payload.ts"),
    laws: [...placed, ...schemaLaws]
  }),
  catalog: KindGuide.make({
    copy: O.some("packages/catalog/contract/src/Import/RowReason.catalog.ts"),
    laws: [...placed]
  }),
  contract: KindGuide.make({
    copy: O.some("packages/catalog/contract/src/Catalog.contract.ts"),
    laws: [...placed]
  }),
  rejection: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Item/Item.rejection.ts"),
    laws: [...placed, "reporting", "schema-types"]
  }),
  command: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Item/commands/CreateItem.command.ts"),
    laws: [...placed, "module-folders", "scripts"]
  }),
  event: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Item/events/ItemCreated.event.ts"),
    laws: [...placed, "module-folders", ...schemaLaws]
  }),
  state: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Item/Item.state.ts"),
    laws: [...opened]
  }),
  transition: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Item/Item.transition.ts"),
    laws: [...placed]
  }),
  union: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Item/events/ItemEvent.union.ts"),
    laws: [...placed, "unions"]
  }),
  sealed: KindGuide.make({ laws: [...placed, "unions"] }),
  rules: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Item/ItemSearch.rules.ts"),
    laws: [...opened, "dual", "words"]
  }),
  aggregate: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Item/Item.aggregate.ts"),
    laws: [...blockLaws]
  }),
  decision: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Review/Deciding.decision.ts"),
    laws: [...blockLaws]
  }),
  reference: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Review/ItemsOfRow.reference.ts"),
    laws: [...blockLaws]
  }),
  context: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Actor/Actor.context.ts"),
    laws: [...placed]
  }),
  model: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Catalog.model.ts"),
    laws: [...blockLaws]
  }),
  middleware: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Actor/Session.middleware.ts"),
    laws: [...placed]
  }),
  api: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Catalog.api.ts"),
    laws: [...blockLaws]
  }),
  view: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Import/ImportStatus.view.ts"),
    laws: [...blockLaws]
  }),
  query: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Draft/ImportOutcomes.query.ts"),
    laws: [...blockLaws]
  }),
  stream: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Draft/ImportActs.stream.ts"),
    laws: [...blockLaws]
  }),
  projection: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Item/ItemRows.projection.ts"),
    laws: [...blockLaws]
  }),
  policy: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Item/WriteOnConfirm.policy.ts"),
    laws: [...blockLaws]
  }),
  saga: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Item/CreateItems.saga.ts"),
    laws: [...blockLaws]
  }),
  rewrite: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Item/ForgetItem.rewrite.ts"),
    laws: [...blockLaws]
  }),
  compaction: KindGuide.make({ laws: [...blockLaws] }),
  external: KindGuide.make({ laws: [...blockLaws] }),
  port: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Item/ItemPages.port.ts"),
    laws: [...placed, "service-shape"]
  }),
  ports: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Catalog.ports.ts"),
    laws: [...placed, "service-shape"]
  }),
  handler: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Import/Imports.handler.ts"),
    laws: [...placed]
  }),
  handlers: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Catalog.handlers.ts"),
    laws: [...placed]
  }),
  memory: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Item/HeldItems.memory.ts"),
    laws: [...placed, "service-shape"]
  }),
  adapter: KindGuide.make({
    copy: O.some("packages/catalog/host/src/ItemPages.adapter.ts"),
    laws: [...placed, "service-shape"]
  }),
  http: KindGuide.make({
    copy: O.some("packages/catalog/host/src/Catalog.http.ts"),
    laws: [...placed, "reporting"]
  }),
  "test-layer": KindGuide.make({
    copy: O.some("packages/catalog/host/src/CatalogTest.test-layer.ts"),
    laws: [...placed]
  }),
  host: KindGuide.make({
    copy: O.some("packages/catalog/host/src/Catalog.host.ts"),
    laws: [...placed]
  }),
  cron: KindGuide.make({ laws: [...placed] }),
  singleton: KindGuide.make({ laws: [...placed] }),
  cli: KindGuide.make({ laws: [...placed] }),
  toolkit: KindGuide.make({ laws: [...placed] }),
  mcp: KindGuide.make({
    copy: O.some("packages/agent-briefings/host/src/Witness.mcp.ts"),
    laws: [...placed]
  }),
  route: KindGuide.make({
    copy: O.some("apps/model/src/Model.route.ts"),
    laws: [...placed]
  }),
  config: KindGuide.make({
    copy: O.some("apps/inventory/src/server/Settings.config.ts"),
    laws: [...placed, "defaults"]
  }),
  table: KindGuide.make({
    copy: O.some("packages/catalog/host/src/ItemRow.table.ts"),
    laws: [...placed]
  }),
  relations: KindGuide.make({
    copy: O.some("packages/access/host/src/Auth.relations.ts"),
    laws: [...placed]
  }),
  screen: KindGuide.make({
    copy: O.some("packages/access/web/src/People/PeoplePage.screen.tsx"),
    laws: [...opened, "component-names", "fast-refresh", "ref-callbacks", "screens"]
  }),
  atoms: KindGuide.make({
    copy: O.some("packages/access/web/src/People/People.atoms.ts"),
    laws: [...placed, "atom-names", "atom-builds"]
  }),
  runtime: KindGuide.make({
    copy: O.some("packages/access/web/src/Access.runtime.ts"),
    laws: [...placed, "atom-builds", "runs"]
  }),
  form: KindGuide.make({
    copy: O.some("packages/access/web/src/People/AddPerson.form.ts"),
    laws: [...placed]
  }),
  service: KindGuide.make({
    copy: O.some("packages/tooling/tool/cli/src/Repo.service.ts"),
    laws: [...placed, "service-shape"]
  }),
  errors: KindGuide.make({
    copy: O.some("packages/tooling/tool/cli/src/Cli.errors.ts"),
    laws: [...placed, "reporting", "die"]
  }),
  layer: KindGuide.make({
    copy: O.some("apps/inventory/src/server/App.layer.ts"),
    laws: [...placed, "loggers"]
  }),
  main: KindGuide.make({
    copy: O.some("packages/tooling/tool/cli/src/bin.main.ts"),
    laws: [...placed, "scripts"]
  }),
  stack: KindGuide.make({
    copy: O.some("packages/infra/src/Inventory.stack.ts"),
    laws: [...placed]
  }),
  data: KindGuide.make({
    copy: O.some("packages/access/web/src/Access.data.ts"),
    laws: [...placed, "words"]
  }),
  vocab: KindGuide.make({
    copy: O.some("packages/foundation/primitive/observability/src/Keys.vocab.ts"),
    laws: [...placed, "ontology-terms"]
  }),
  metrics: KindGuide.make({
    copy: O.some("packages/catalog/domain/src/Import/Import.metrics.ts"),
    laws: [...placed, "metrics"]
  }),
  component: KindGuide.make({
    copy: O.some("packages/access/web/src/People/PeopleTable.component.tsx"),
    laws: [...opened, ...componentLaws]
  }),
  hook: KindGuide.make({
    copy: O.some("packages/review/src/SavedProgress/SavedProgress.hook.ts"),
    laws: [...opened, "exports"]
  }),
  browser: KindGuide.make({
    copy: O.some("packages/access/web/src/Session/Session.browser.ts"),
    laws: [...placed, "runs"]
  }),
  check: KindGuide.make({
    copy: O.some("packages/tooling/tool/cli/src/commands/Docs/Help.check.ts"),
    laws: [...placed]
  }),
  task: KindGuide.make({
    copy: O.some("packages/tooling/tool/cli/src/commands/Alchemy/AlchemyCeiling.task.ts"),
    laws: [...placed]
  }),
  fixture: KindGuide.make({
    copy: O.some("packages/tooling/tool/app-map/src/Playwright.fixture.ts"),
    laws: [...placed]
  })
}
