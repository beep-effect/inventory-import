/**
 * Creates an empty package using its family’s layout and registers it in the workspace.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { createPackageSentence } from "./CreatePackage.rules.ts"
import { FamilyName, FoundationKind, LayerName, PackageDescription, PackageRequest } from "./CreatePackage.schema.ts"
import { createPackage, rootFormat, rootInstall } from "./CreatePackage.task.ts"

const name = Argument.String("name").pipe(
  Argument.withDescription(
    "The package's name, or for a context's layer the context's: small letters and digits, in words joined by hyphens (pricing, stock-count)"
  )
)
const family = Flag.Literals("family", FamilyName.literals).pipe(
  Flag.withDescription(
    "The family: context, drivers, foundation, tooling or ui-system (kernel, infra, ontology, web-kit and app are refused, with the reason)"
  )
)
const layer = Flag.Literals("layer", LayerName.literals).pipe(
  Flag.withDescription("The layer: contract, domain, host or web for a context; review or library for ui-system"),
  Flag.optional
)
const kind = Flag.Literals("kind", FoundationKind.literals).pipe(
  Flag.withDescription("The kind of a foundation package: browser, capability, modeling, primitive, testing or typing"),
  Flag.optional
)
const firstModule = Flag.String("module").pipe(
  Flag.withDescription(
    "The folder name of the first module of a package with module folders, a context's web layer or a ui-system review package, named for what the person sees there (Notices): its package.json lists it in beep.modules and its first test sits in test/<Module>/. Refused for any other package"
  ),
  Flag.optional
)
const description = Flag.String("description").pipe(
  Flag.withDescription("Required. When to use the package, for package.json and the README lead"),
  Flag.withSchema(PackageDescription)
)
const dryRun = Flag.Boolean("dry-run").pipe(
  Flag.withDescription("Say the files and the root edits, and write nothing"),
  Flag.withDefault(false)
)

/**
 * `create-package <name> --family <family> [--layer <layer>] [--kind <kind>] [--module <Module>] --description <text> [--dry-run]`.
 *
 * @category programs
 */
export const createPackageCommand = Command.make(
  "create-package",
  { name, family, layer, kind, module: firstModule, description, dryRun },
  (flags) =>
    Effect.flatMap(
      createPackage(PackageRequest.make(flags), { install: rootInstall, format: rootFormat }),
      emit(createPackageSentence)
    )
).pipe(
  Command.withShortDescription(
    "Make an empty package of a family, with the files its siblings have, registered in the root's workspaces, fallow's projects and, with screens, the app's two lists; then config-sync and the install"
  ),
  Command.withDescription(
    "Give `--description` a one-line purpose for the manifest and README. Make an empty package of an offered family (context with `--layer contract|domain|host|web`, drivers, foundation with `--kind browser|capability|modeling|primitive|testing|typing`, tooling, ui-system with `--layer review|library`; a context's web layer and a review package also take `--module <Module>`, their first module, listed in `beep.modules` with its data file `src/<Module>/<Module>.data.ts` and the first test in `test/<Module>/`, and no other package takes it): the files its siblings have, its place in the root's workspaces, fallow's projects (`.fallowrc.jsonc`) and, with screens, the app's two lists, then the formatter, `config-sync` and the install, and the steps left to a person. `--dry-run` says it all and writes nothing; a refused run writes nothing. `docs/standards/new-packages.md`"
  ),
  examples([
    {
      words: 'pricing --family context --layer domain --description "Calculate prices before tax."',
      does: "Makes the pricing context's domain package, registers it, then runs config-sync and the install"
    },
    {
      words: 'pricing --family context --layer domain --description "Calculate prices before tax." --dry-run',
      does: "Says the files and the root edits it would make, and writes nothing"
    }
  ])
)
