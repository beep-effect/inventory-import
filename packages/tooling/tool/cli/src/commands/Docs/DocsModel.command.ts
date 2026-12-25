/**
 * `docs model`, the documentation model of every package or of one, in a file of its own: the shared pass before the
 * documentation laws, the site's build and each package's `docs:model` script start it, so the entry loads it alone
 * with the repository and no other command of the `docs` group (`Groups.command.ts`); the group lists the same command
 * under the whole tree.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { DocExtractorLive } from "./DocExtract.service.ts"
import { ModelFinding, docsModel } from "./DocModel.task.ts"

/**
 * `docs model [--package <folder or name>] [--published] [--inputs-only] [--workspace-inputs-only] [--use-prepared-inputs] [--force]`: the documentation model of every package, or of one, read from
 * the sources' syntax trees and written to `.data/docs/`. It fails only when a package cannot be read; each link that
 * resolves to no record is listed, not refused.
 *
 * @category programs
 */
export const docsModelCommand = Command.make(
  "model",
  {
    package: Flag.String("package").pipe(
      Flag.withDescription(
        "One package to read, by its folder (packages/catalog/domain) or its name; every package when left out"
      ),
      Flag.optional
    ),
    published: Flag.Boolean("published").pipe(
      Flag.withDescription(
        "Read only the modules the packages export, for the documentation site, and write .data/docs/site.json"
      ),
      Flag.withDefault(false)
    ),
    inputsOnly: Flag.Boolean("inputs-only").pipe(
      Flag.withDescription("Write the compiler input hash beside the model for the package cache"),
      Flag.withDefault(false)
    ),
    workspaceInputsOnly: Flag.Boolean("workspace-inputs-only").pipe(
      Flag.withDescription("Write the fingerprint shared by every package's documentation task"),
      Flag.withDefault(false)
    ),
    usePreparedInputs: Flag.Boolean("use-prepared-inputs").pipe(
      Flag.withDescription(
        "Use the prerequisite fingerprint in a Turbo package task; direct package runs compute fresh inputs"
      ),
      Flag.withDefault(false)
    ),
    force: Flag.Boolean("force").pipe(
      Flag.withDescription("Write the model even when its sources are unchanged since it was last written"),
      Flag.withDefault(false)
    )
  },
  (flags) =>
    Config.option(Config.String("TURBO_HASH")).pipe(
      Effect.flatMap((taskHash) =>
        docsModel({ ...flags, usePreparedInputs: flags.usePreparedInputs && O.isSome(taskHash) })
      ),
      (model) =>
        DocExtractorLive.pipe(
          Layer.build,
          Effect.flatMap((extractor) => Effect.provideContext(model, extractor))
        ),
      Effect.flatMap(emit(ModelFinding.modelSentence))
    )
).pipe(
  Command.withShortDescription(
    "The documentation model of every package, or of one: a record for each module and export, each link resolved; written to .data/docs/"
  ),
  Command.withDescription(
    "Read every package under `packages/` and `apps/` (or the one `--package` names, by folder or name) from its syntax trees with ts-morph, never importing a module, and write the documentation model to `.data/docs/model.json` (one package: `.data/docs/<folder with - for />.json`; `.data/` is git-ignored): a record for each module and for each export, namespace and member, its block split into lead, When to use, Details and Gotchas, its `**Example** (Title)` fences, its tags and its links resolved to a record. A model whose sources are unchanged is not written again unless `--force`; each link that resolves to no record is printed with its file and line. With `--published`, only the modules the packages export are read, for the documentation site, and the model is `.data/docs/site.json`: a link to a module left out resolves to no record there, and `laws doc-links`, which reads every module, is what refuses a broken one. What in a block breaks the layout is kept in its record's diagnostics, an example heading with the title inside the bold among it. Fails only when a package cannot be read."
  ),
  examples([
    { does: "Writes .data/docs/model.json, the model of every package, when its sources changed" },
    {
      words: "--package packages/catalog/domain",
      does: "Writes the model of one package, .data/docs/packages-catalog-domain.json"
    },
    { words: "--published", does: "Writes .data/docs/site.json, the published modules the documentation site shows" },
    { words: "--force", does: "Writes the model of every package even when its sources are unchanged" },
    { words: "--package . --inputs-only", does: "Writes the current package's compiler input hash" },
    { words: "--workspace-inputs-only", does: "Writes the input fingerprint shared by the package tasks" }
  ])
)
