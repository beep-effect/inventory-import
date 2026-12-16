/**
 * Creates a package or opens a verified public import in an existing workspace.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { RepoError } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import { emit, out } from "../../Report.schema.ts"
import { createPackageSentence } from "./CreatePackage.rules.ts"
import { FamilyName, FoundationKind, LayerName, PackageDescription, PackageRequest } from "./CreatePackage.schema.ts"
import { createPackage, rootFormat, rootInstall } from "./CreatePackage.task.ts"
import { publicModule } from "./PublicModule.task.ts"

const name = Argument.String("name").pipe(
  Argument.withDescription(
    "For --public-module, the existing workspace name including its scope. Otherwise the package's name, or for a context's layer the context's: small letters and digits, in words joined by hyphens (pricing, stock-count)"
  )
)
const family = Flag.Literals("family", FamilyName.literals).pipe(
  Flag.withDescription(
    "The family: context, drivers, foundation, tooling or ui-system (kernel, infra, ontology, web-kit and app are refused, with the reason)"
  ),
  Flag.optional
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
  Flag.withDescription("Required for a new package. When to use the package, for package.json and the README lead"),
  Flag.withSchema(PackageDescription),
  Flag.optional
)
const publicPath = Flag.String("public-module").pipe(
  Flag.withDescription(
    "Create a public source file under src/ and verify its import. Give the path with extension, e.g. ConfigSnapshot.ts. Preview with --dry-run."
  ),
  Flag.optional
)
const adopt = Flag.Boolean("adopt").pipe(
  Flag.withDescription("Expose an existing --public-module without changing its contents"),
  Flag.withDefault(false)
)
const accept = Flag.String("accept-exposure").pipe(
  Flag.withDescription("Accept exactly the extra paths shown by --dry-run using its digest"),
  Flag.optional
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
  { name, family, layer, kind, module: firstModule, description, dryRun, publicPath, adopt, accept },
  (flags) => {
    const refuse = (message: string) => Effect.fail(RepoError.make({ path: flags.name, message }))
    if (O.isSome(flags.publicPath)) {
      if (
        O.isSome(flags.family) ||
        O.isSome(flags.description) ||
        O.isSome(flags.module) ||
        O.isSome(flags.kind) ||
        O.isSome(flags.layer)
      ) {
        return refuse("Use --public-module with an existing workspace name and omit package creation flags")
      }
      return publicModule({
        name: flags.name,
        path: flags.publicPath.value,
        adopt: flags.adopt,
        dryRun: flags.dryRun,
        accept: flags.accept
      }).pipe(Effect.flatMap(emit(out)))
    }
    if (flags.adopt || O.isSome(flags.accept))
      return refuse("Give --public-module <path> to adopt or accept additional exports")
    if (O.isNone(flags.family) || O.isNone(flags.description))
      return refuse("Give --family and --description to create a package")
    return createPackage(
      PackageRequest.make({
        name: flags.name,
        family: flags.family.value,
        description: flags.description.value,
        layer: flags.layer,
        kind: flags.kind,
        module: flags.module,
        dryRun: flags.dryRun
      }),
      { install: rootInstall, format: rootFormat }
    ).pipe(Effect.flatMap(emit(createPackageSentence)))
  }
).pipe(
  Command.withShortDescription(
    "Create or adopt a public module, or make an empty package of a family, with the files its siblings have, registered in the root's workspaces, fallow's projects and, with screens, the app's two lists; then config-sync and the install"
  ),
  Command.withDescription(
    "For an existing workspace, give its scoped name and `--public-module <path.ts>` relative to src/. Create the file or use `--adopt` to preserve an existing file. Preview with `--dry-run`. Review extra public paths before passing `--accept-exposure <digest>`. A write verifies the consumer import. For a new package give its short name, `--family` and a one-line `--description`. Context and ui-system take `--layer`, foundation takes `--kind`, and web and review require `--module` for the first folder. Package creation registers the workspace, formats it, runs config-sync and installs dependencies. See `docs/standards/new-packages.md`."
  ),
  examples([
    {
      words: "@beep/config-file --public-module ConfigSnapshot.ts --dry-run",
      does: "Preview the file and export without writing"
    },
    { words: "@beep/config-file --public-module ConfigSnapshot.ts", does: "Create the module and verify its import" },
    {
      words: "@inventory/access-domain --public-module People/Invite.rules.ts --adopt",
      does: "Adopt an existing file and verify its import"
    },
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
