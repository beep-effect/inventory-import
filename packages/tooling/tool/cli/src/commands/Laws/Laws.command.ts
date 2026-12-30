/**
 * `laws`: the repository's rules over its own source.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import type { Line } from "../../Report.schema.ts"
import { emit } from "../../Report.schema.ts"
import { runTool } from "../../Tool.task.ts"
import { tools } from "../../Tools.data.ts"
import { diagnosticDirective } from "../Scratch/ScratchTemplates.data.ts"
import { AtomNamesFinding, atomNames } from "./AtomNames.check.ts"
import { authTableWrites, authTableWritesSentence } from "./AuthTableWrites.check.ts"
import { CiPartitionsFinding, ciPartitions } from "./CiPartitions.check.ts"
import { collections, collectionsSentence } from "./Collections.check.ts"
import {
  LedgerWritten,
  commentPaths,
  commentPathsSentence,
  decisionPointers,
  decisionPointersSentence,
  firstLedger,
  hazards,
  hazardsSentence,
  provenance,
  provenanceSentence
} from "./Comments.check.ts"
import { ConflictMarkersFinding, conflictMarkers } from "./ConflictMarkers.check.ts"
import { DeprecatedApisFinding, deprecatedApis } from "./DeprecatedApis.check.ts"
import { DiagnosticsFinding, diagnostics } from "./Diagnostics.check.ts"
import type { DocLaw } from "./DocLaw.data.ts"
import { docLawNames } from "./DocLaw.data.ts"
import type { documentationLaw } from "./DocLaw.task.ts"
import { EffectImportsFinding } from "./EffectImports.schema.ts"
import { EventPropsFinding, eventProps } from "./EventProps.check.ts"
import { ExportsFinding, exactExports } from "./Exports.check.ts"
import {
  causeString,
  causeStringSentence,
  die,
  dieSentence,
  loggers,
  loggersSentence,
  metrics,
  metricsSentence,
  reporting,
  reportingSentence,
  runs,
  runsSentence,
  scopes,
  scopesSentence,
  spanKeys,
  spanKeysSentence,
  squash,
  squashSentence,
  swallow,
  swallowSentence
} from "./Failures.check.ts"
import { FallowProjectsFinding, fallowProjects } from "./FallowProjects.check.ts"
import { FastRefreshFinding, fastRefresh } from "./FastRefresh.check.ts"
import { formatHookMain } from "./FormatHook.task.ts"
import {
  emptyChecks,
  emptyChecksSentence,
  moduleHeaders,
  moduleHeadersSentence,
  nativeArrays,
  nativeArraysSentence
} from "./IdiomRules.check.ts"
import { InternalsFinding, InternalsRule } from "./Internals.schema.ts"
import { KeysFinding, keys } from "./Keys.check.ts"
import { LateChecksFinding, judgeLateChecks } from "./LateChecks.check.ts"
import { LiteralCaseFinding, literalCase } from "./LiteralCase.check.ts"
import { directionRule, formatRule, messageRule, pluralRule } from "./Locale.data.ts"
import { logKeysSpec, logPayloadsSpec, redactedOpeningsSpec, schemaReportInputSpec } from "./LoggingPrivacy.check.ts"
import { MisusedSpreadFinding, misusedSpread } from "./MisusedSpread.check.ts"
import { ModuleFoldersFinding, moduleFolders } from "./ModuleFolders.check.ts"
import { OrDieFinding, orDie } from "./OrDie.check.ts"
import { PatternKeysFinding, patternKeys } from "./PatternKeys.check.ts"
import { PrivatePathsFinding, privatePaths } from "./PrivatePaths.check.ts"
import { processExits, processExitsSentence } from "./ProcessExits.check.ts"
import { PropsTypesFinding, propsTypes } from "./PropsTypes.check.ts"
import { withReach } from "./Reach.schema.ts"
import { ScreensFinding, screens } from "./Screens.check.ts"
import { scripts, scriptsExceptions, scriptsHookMain, scriptsSentence } from "./Scripts.check.ts"
import {
  dualGenerators,
  dualGeneratorsSentence,
  dualPlain,
  dualPlainSentence,
  fnGenSentence,
  fnGens,
  fnReturnSentence,
  fnReturns,
  opaqueStructs,
  opaqueStructsSentence,
  schemaTypes,
  schemaTypesSentence,
  secretFields,
  secretFieldsSentence,
  serviceShapeSentence,
  serviceShapes
} from "./ShapeRules.check.ts"
import { dualHelpers, dualSentence, readonlyProperties, readonlySentence } from "./Shapes.check.ts"
import { SilencedFinding, silenced } from "./Silenced.check.ts"
import { SweepFinding, sweepFiles, sweepLower, sweepPlaces } from "./Sweep.check.ts"
import { ThrowFinding, throwStatements } from "./Throw.check.ts"
import {
  configsCommand,
  cyclesCommand,
  formatCommand,
  sortImportsCommand,
  typeImportsCommand
} from "./ToolLaws.command.ts"
import { TrackedIgnoredFinding, trackedIgnored } from "./TrackedIgnored.check.ts"
import { TryFinding, tryStatements } from "./Try.check.ts"
import { TypedLintFinding, typedLint } from "./TypedLint.check.ts"
import { UncheckedFinding, unchecked } from "./Unchecked.check.ts"
import { UnionsFinding, unions } from "./Unions.check.ts"
import { unrunExamples } from "./UnrunExamples.check.ts"
import { waits, waitsExceptions, waitsSentence } from "./Waits.check.ts"
import { WordsFinding, words } from "./Words.check.ts"
import { WorkflowFingerprintsFinding, workflowFingerprints } from "./WorkflowFingerprints.check.ts"
import type { ListedSpec } from "./internal/listed.ts"
import { listedLaw, listedLawOf, listedSentence } from "./internal/listed.ts"
import { uiPackages } from "./internal/uiPackages.ts"

const write = Flag.Boolean("write").pipe(
  Flag.withDescription("Repair the code that can be repaired mechanically, then check"),
  Flag.withDefault(false)
)
const check = Flag.Boolean("check").pipe(
  Flag.withDescription("Check only: what the command does without --write, said aloud as beep-effect's does"),
  Flag.withDefault(false)
)
const files = Argument.String("file").pipe(
  Argument.withDescription("Only these files; every file when none is named"),
  Argument.variadic()
)

// The commands in the order of their names, as the list in `lawsCommand`: a new law goes where its name sorts.

/**
 * `laws assertions`: the type-assertion ban's lists only shrink, and no comment turns its rule off.
 *
 * @category programs
 */
export const assertionsCommand = Command.make("assertions", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./Assertions.check.ts")),
    ({ assertions, assertionsLedger, AssertionsFinding }) =>
      Effect.andThen(
        runTool(tools.assertionsLint),
        Effect.flatMap(assertions(assertionsLedger), emit(AssertionsFinding.assertionsSentence))
      )
  )
).pipe(
  Command.withShortDescription(
    "No type assertion is written (oxlint, .oxlintrc.assertions.jsonc), and the ban's lists only shrink, and no comment turns its rule off"
  ),
  Command.withDescription(
    "No type assertion and no `x!` is written (oxlint, .oxlintrc.assertions.jsonc), and the ban's lists only shrink, and no comment turns its rule off"
  ),
  example({ does: "Checks that no file writes a type assertion, and that the ban's lists only shrink" })
)

/**
 * `laws atom-builds`: every atom is built in an atoms or a runtime file and keyed with perKey, but where its ledger says.
 *
 * @category programs
 */
export const atomBuildsCommand = Command.make("atom-builds", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./AtomBuilds.check.ts")),
    ({ atomBuilds, AtomBuildsFinding }) => Effect.flatMap(atomBuilds(), emit(AtomBuildsFinding.atomBuildsSentence))
  )
).pipe(
  Command.withShortDescription(
    "No atom is built outside a .atoms.ts or a .runtime.ts, and Atom.family is called only in the package that holds perKey"
  ),
  Command.withDescription(
    'No atom of a UI package\'s source is built outside a .atoms.ts or a .runtime.ts, and Atom.family is called only in the package whose source exports perKey (`docs/ui.md`, "State is atoms")'
  ),
  example({ does: "Checks that every atom is built in a .atoms.ts or a .runtime.ts file" })
)

/**
 * `laws atom-names`: every exported name of an atoms file is named for what it is, but in the files its ledger names.
 *
 * @category programs
 */
export const atomNamesCommand = Command.make("atom-names", {}, () =>
  Effect.flatMap(atomNames(), emit(AtomNamesFinding.atomNamesSentence))
).pipe(
  Command.withShortDescription(
    "No exported name of a .atoms.ts file ends in Atom; a keyed atom ends in Of and a scoped one in Scope"
  ),
  Command.withDescription(
    "No exported name of a UI package's .atoms.ts file ends in Atom: each is named for what it is, a keyed atom's ending in Of and a scoped one's in Scope (`docs/ui.md`, \"State is atoms\")"
  ),
  example({ does: "Checks that no exported name of an atoms file ends in Atom" })
)

/**
 * `laws auth-table-writes [file...]`: no access-host source file writes Better Auth's tables through Drizzle or raw
 * SQL outside the named exceptions. Given files it reads only those, which is how an edit is answered at once.
 *
 * @category programs
 */
export const authTableWritesCommand = Command.make("auth-table-writes", { files }, (flags) =>
  Effect.flatMap(authTableWrites(flags.files), emit(authTableWritesSentence))
).pipe(
  Command.withShortDescription(
    "No Drizzle or raw SQL write to Better Auth's tables in the access host outside named exceptions"
  ),
  Command.withDescription(
    "No Drizzle or raw SQL write to Better Auth's tables (user, member, organization, team, teamMember, organizationRole, apikey) in packages/access/host/src outside the named exceptions: write through Better Auth's server api instead (`docs/laws.md`)"
  ),
  example({
    does: "Checks that the access host writes Better Auth's tables only through Better Auth's api or named exceptions"
  })
)

/**
 * `laws block-files`: every block of a model is in the file its ending names, the reserved endings are freed, and in a
 * UI package the source's internal folder holds identity.ts and nothing else, but in the files its ledger names.
 *
 * @category programs
 */
export const blockFilesCommand = Command.make("block-files", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./BlockFiles.check.ts")),
    ({ blockFiles, BlockFilesFinding }) => Effect.flatMap(blockFiles(), emit(BlockFilesFinding.blockFilesSentence))
  )
).pipe(
  Command.withShortDescription(
    "Every block of a model is in a file of its own ending, and .command.ts and .external.ts hold only their block"
  ),
  Command.withDescription(
    "Every kind of block of a model is in the file its ending names (a command with its events and rejections in `.command.ts` or in the file of the aggregate or decision that decides it, an event beside the view or stream that emits it, a rejection beside the saga that fails with it), and a file with a block's ending holds only what that ending keeps, with `.command.ts` and `.external.ts` kept for a `Domain.Command` and a `Domain.ExternalSystem`, and a contract declares no block of the library outside those two endings, and nothing in them but their block and a command's events and rejections, ports and middleware included; in a UI package `src/internal/` holds `identity.ts` and nothing else, against its ledger. Every web `.state.ts` is one machine, exporting `State`, `Message`, `Intent`, `initial` and `update`, and read whole as `<Stem>State` in source and tests (its rule `state`; `docs/ui.md`); every export of a UI file is one its kind's file holds, a tagged error and a type in any (its rule `holds`; `docs/architecture.md`, \"What a UI file holds\")"
  ),
  example({ does: "Checks that every block of a model sits in the file its ending names" })
)

/**
 * `laws boundaries`: every workspace imports only what its row allows and what it declares.
 *
 * @category programs
 */
export const boundariesCommand = Command.make("boundaries", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./Boundaries.check.ts")),
    ({ boundaries, BoundariesFinding }) => Effect.flatMap(boundaries(), emit(BoundariesFinding.boundariesSentence))
  )
).pipe(
  Command.withDescription("Every workspace imports only what it declares and what its family and layer allow"),
  example({ does: "Checks that every workspace imports only what it declares and its layer allows" })
)

/**
 * `laws cause-string [file...]`: a cause is made text by `Formatter.format`, never by `String(cause)` or a template.
 * Given files it reads only those.
 *
 * @category programs
 */
export const causeStringCommand = Command.make("cause-string", { files }, (flags) =>
  Effect.flatMap(causeString(flags.files), emit(causeStringSentence))
).pipe(
  Command.withShortDescription("No String(cause) or ${cause} outside a test: a cause is made text by Formatter.format"),
  Command.withDescription(
    "No String(cause) or ${cause} outside a test: a cause is made text by Formatter.format (`docs/standards/errors.md`)"
  ),
  example({ does: "Checks that no code outside a test turns a cause into text by hand" })
)

/**
 * `laws collections [file...]`: every collection is Effect's, never the native Map or Set, as a value or a type. Given
 * files it reads only those, which is how an edit is answered at once.
 *
 * @category programs
 */
export const collectionsCommand = Command.make("collections", { files }, (flags) =>
  Effect.flatMap(collections(flags.files), emit(collectionsSentence))
).pipe(
  Command.withShortDescription(
    "Every collection is HashMap, HashSet, MutableHashMap or MutableHashSet, never the native Map or Set"
  ),
  Command.withDescription(
    "Every collection is HashMap, HashSet, MutableHashMap or MutableHashSet, never the native Map or Set, as a value or as a type, in any code file"
  ),
  example({ does: "Checks that no file uses the native Map or Set" })
)

/**
 * `laws component-names`: a screen declares one component, named for its stem, and every component a component file
 * exports starts with its stem, but in the files its ledger names.
 *
 * @category programs
 */
export const componentNamesCommand = Command.make("component-names", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./ComponentNames.check.ts")),
    ({ componentNames, ComponentNamesFinding }) =>
      Effect.flatMap(componentNames(), emit(ComponentNamesFinding.componentNamesSentence))
  )
).pipe(
  Command.withShortDescription(
    "A .screen.tsx declares one component named for its stem; every component a .component.tsx exports starts with its stem"
  ),
  Command.withDescription(
    "A .screen.tsx declares one component named for its stem; every component a .component.tsx exports starts with its stem (`docs/standards/building-screens.md`)"
  ),
  example({ does: "Checks that every screen and component file names its components for its stem" })
)

/**
 * `laws conflict-markers`: no line of a merge conflict in any file git would commit.
 *
 * @category programs
 */
export const conflictMarkersCommand = Command.make("conflict-markers", {}, () =>
  Effect.flatMap(conflictMarkers(), emit(ConflictMarkersFinding.conflictMarkersSentence))
).pipe(
  Command.withShortDescription("No line of a merge conflict is left in any file git would commit"),
  Command.withDescription(
    "No line of a merge conflict is left in any file git would commit, a Markdown code block excepted"
  ),
  example({ does: "Checks that no line of a merge conflict is left in a tracked file" })
)

/**
 * `beep-cli laws defaults [--write] [file...]`: no file holds more fallbacks, absence checks (including test guards and unwrapped optionalKey),
 * Options turned back into missing values, or clean-ups outside a schema than the baseline allows. Given files it
 * reads only those, which is how an edit is answered at once.
 *
 * @category programs
 */
export const defaultsCommand = Command.make(
  "defaults",
  {
    write: Flag.Boolean("write").pipe(
      Flag.withDescription("Lower the baseline to what the tree holds; it is never raised"),
      Flag.withDefault(false)
    ),
    files
  },
  (flags) =>
    Effect.flatMap(
      Effect.promise(() => import("./Defaults.check.ts")),
      ({ defaults, DefaultsFinding, exemptions }) =>
        Effect.flatMap(
          defaults(flags.files, { write: flags.write, exempt: exemptions }),
          emit(DefaultsFinding.defaultsSentence)
        )
    )
).pipe(
  Command.withShortDescription(
    "Absence, starting values and clean-ups are a schema's: no file holds more than its baseline"
  ),
  Command.withDescription(
    "Absence, starting values and clean-ups are a schema's: no file holds more than its baseline allows of fallbacks (including an `O.match` whose `onSome` gives its value back, zero-argument synchronous onNone expression arrows returning numbers, empty strings, empty arrays, empty objects, null or undefined in contract/domain/host, and Result.getOrThrow or Effect.runSync member calls in src outside tests), absence checks (including Option/Result/Exit if or ternary guards in tests and unwrapped S.optionalKey in contract/domain/host), Option unwraps or clean-ups outside a schema. The baseline is compared with main's so its numbers only fall, unless the law itself counts more than when main's was written, which the baseline's `reads` says"
  ),
  examples([
    { does: "Checks that no file holds more absence, starting values or clean-ups than its baseline" },
    { words: "--write", does: "Lowers each baseline to what the tree holds, then checks" }
  ])
)

/**
 * `laws deprecated-apis`: no deprecated API is used, in any code file git would commit outside `.agents`.
 *
 * @category programs
 */
export const deprecatedApisCommand = Command.make("deprecated-apis", {}, () =>
  Effect.flatMap(deprecatedApis(), emit(DeprecatedApisFinding.deprecatedApisSentence))
).pipe(
  Command.withShortDescription("No deprecated API is used, in any code file git would commit outside .agents"),
  Command.withDescription(
    "No deprecated API is used, in any code file git would commit outside .agents, read from every file's types (`docs/standards/deprecated-apis.md`)"
  ),
  example({ does: "Checks that no committed code file uses a deprecated API" })
)

/**
 * `laws diagnostics`: no diagnostic directive turns a rule off, but in the files listed.
 *
 * @category programs
 */
export const diagnosticsCommand = Command.make("diagnostics", {}, () =>
  Effect.flatMap(diagnostics(), emit(DiagnosticsFinding.diagnosticsSentence))
).pipe(
  Command.withDescription(`No ${diagnosticDirective} directive turns a rule off, in any code file git would commit`),
  example({ does: "Checks that no Effect diagnostics directive turns a rule off" })
)

/**
 * Checks for the immediate loss of an Effect returned by a sync thunk.
 *
 * @category programs
 */
export const discardedNestedEffectCommand = Command.make("discarded-nested-effect", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./DiscardedNestedEffect.check.ts")),
    ({ discardedNestedEffect }) =>
      Effect.flatMap(
        discardedNestedEffect(),
        emit((line: Line) => line)
      )
  )
).pipe(
  Command.withDescription("Find Effect.sync calls whose inner Effect is immediately discarded"),
  example({ does: "Checks that asVoid and as do not discard an Effect returned by a sync thunk" })
)

/**
 * `laws die [file...]`: a defect is a tagged error, never a text given to `Effect.die`. It
 * reads tests too. Given files it reads only those.
 *
 * @category programs
 */
export const dieCommand = Command.make("die", { files }, (flags) =>
  Effect.flatMap(die(flags.files), emit(dieSentence))
).pipe(
  Command.withDescription("No Effect.die of a string or a template: a defect is Invariant or a named tagged error"),
  example({ does: "Checks that no Effect.die is given a string or a template" })
)

/**
 * `laws dual`: every helper declared with two values or more takes the one it acts on first and is dual.
 *
 * @category programs
 */
export const dualCommand = Command.make("dual", {}, () =>
  Effect.flatMap(
    Effect.all([dualHelpers, dualGenerators, dualPlain], { concurrency: 1 }),
    ([helpers, generators, plain]) =>
      emit((line: Line) => line)([
        ...A.map(helpers, dualSentence),
        ...A.map(generators, dualGeneratorsSentence),
        ...A.map(plain, dualPlainSentence)
      ])
  )
).pipe(
  Command.withShortDescription(
    "Every helper takes the value it acts on first and is dual, and so is every named generator of two values or more, but where an exception is named"
  ),
  Command.withDescription(
    "Every helper that names the value it acts on takes it first and is dual, and so is every named generator of two values or more (its second ledger), but where an exception is named"
  ),
  example({ does: "Checks that every helper takes its subject first and is dual, but where an exception is named" })
)

/**
 * `laws empty-checks [file...]`: every emptiness test is a predicate of effect/Array or effect/String (I2). Given files
 * it reads only those, which is how an edit is answered at once.
 *
 * @category programs
 */
export const emptyChecksCommand = Command.make("empty-checks", { files }, (flags) =>
  Effect.flatMap(emptyChecks(flags.files), emit(emptyChecksSentence))
).pipe(
  Command.withDescription(
    'Every emptiness test is a predicate of effect/Array or effect/String, never .length against zero or ""'
  ),
  example({ does: "Checks that every emptiness test is an effect/Array or effect/String predicate" })
)

/**
 * `laws encoded [--write] [--package <folder>]`: each written-out Encoded has its generated drift test (R4, R5).
 *
 * @category programs
 */
export const encodedCommand = Command.make(
  "encoded",
  {
    write: Flag.Boolean("write").pipe(
      Flag.withDescription("Write each package's drift test that is missing or stale, and remove one not needed"),
      Flag.withDefault(false)
    ),
    folder: Flag.String("package").pipe(
      Flag.withDescription(
        "Only the package in this folder, from where the command is run: packages/kernel, or . (its `encoded:write` script)"
      ),
      Flag.optional
    )
  },
  (flags) =>
    Effect.flatMap(
      Effect.promise(() => import("./Encoded.check.ts")),
      ({ EncodedRun, EncodedFinding, encodedTests }) =>
        Effect.flatMap(
          encodedTests(EncodedRun.make({ write: flags.write, only: flags.folder })),
          emit(EncodedFinding.encodedSentence)
        )
    )
).pipe(
  Command.withShortDescription("Each schema's written-out Encoded is compared with its own by a generated type test"),
  Command.withDescription(
    "Each schema's written-out Encoded is compared with its own by a generated type test (`docs/standards/schema-first.md`, SF-9). `--write` writes every package's. CI writes them with the doc blocks' examples, in one task (`laws generated --write`)"
  ),
  examples([
    { does: "Says which drift test of a written-out Encoded is missing or stale" },
    { words: "--write --package packages/kernel", does: "Writes the kernel package's missing or stale drift tests" }
  ])
)

/**
 * `laws generated [--write]`: every package's drift test and doc-block examples, in one process.
 *
 * @category programs
 */
export const generatedCommand = Command.make(
  "generated",
  {
    write: Flag.Boolean("write").pipe(
      Flag.withDescription("Write each generated test that is missing or stale, and remove one not needed"),
      Flag.withDefault(false)
    )
  },
  (flags) =>
    Effect.flatMap(
      Effect.promise(() => import("./GeneratedTests.task.ts")),
      ({ generatedTests }) =>
        Effect.flatMap(
          generatedTests({ write: flags.write }),
          emit((line: Line) => line)
        )
    )
).pipe(
  Command.withShortDescription("Every package's generated tests are written, in one process"),
  Command.withDescription(
    "Every package's generated tests, in one process: the drift test of its written-out Encoded types (`laws encoded`) and the examples of its doc blocks (`docs examples`). `--write` writes them, which the turbo task `generated:write` runs before any package's type-check, tests or build. A package that cannot be read, or a fence that cannot be made a test, fails the run by its file and line, and every other package's files are still written"
  ),
  examples([
    { does: "Says which package's generated test is missing or stale" },
    { words: "--write", does: "Writes every package's drift test and doc-block examples" }
  ])
)

/**
 * `laws event-props`: every prop named on<X> is a function, never an atom, but in the files its ledger names.
 *
 * @category programs
 */
export const eventPropsCommand = Command.make("event-props", {}, () =>
  Effect.flatMap(eventProps(), emit(EventPropsFinding.eventPropsSentence))
).pipe(
  Command.withShortDescription("Every prop named on<X> is a function, never an atom"),
  Command.withDescription("Every prop named on<X> is a function, never an atom (`docs/standards/building-screens.md`)"),
  example({ does: "Checks that every prop named on<X> is a function, never an atom" })
)

/**
 * `laws exports`: the package in the current folder has exact exports, one per component and hook.
 *
 * @category programs
 */
export const exportsCommand = Command.make("exports", {}, () =>
  Effect.flatMap(exactExports(), emit(ExportsFinding.exportsSentence))
).pipe(
  Command.withDescription("The package in this folder has exact exports, one for every component and hook"),
  example({ does: "Checks that the package in the current folder exports exactly its components and hooks" })
)

/**
 * Checks for a direct import of every outside client in a caller and a test.
 *
 * @category programs
 */
export const clientsCommand = Command.make("clients", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./Clients.check.ts")),
    ({ clients }) =>
      Effect.flatMap(
        clients(),
        emit((line: Line) => line)
      )
  )
).pipe(
  Command.withDescription("Each outside client has a caller and a test that import its package"),
  example({ does: "Names outside clients missing a caller or a direct test import" })
)

/**
 * `laws clones`: `fallow duplication` finds no clone group in the repository.
 *
 * @category programs
 */
export const clonesCommand = Command.make("clones", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./Clones.check.ts")),
    ({ clones, clonesSentence }) => Effect.flatMap(clones(), emit(clonesSentence))
  )
).pipe(
  Command.withShortDescription("fallow duplication finds no clone group in the repository"),
  Command.withDescription(
    "fallow duplication finds no clone group in the repository: each group is consolidated into one shared implementation, or, where a trace shows the copies must stay apart, given a reasoned duplication.ignoredClones entry in .fallowrc.jsonc"
  ),
  example({ does: "Checks that fallow duplication finds no clone group" })
)

/**
 * `laws fallow-projects`: every TypeScript project that compiles files is named for fallow's type-aware pass.
 *
 * @category programs
 */
export const fallowProjectsCommand = Command.make("fallow-projects", {}, () =>
  Effect.flatMap(fallowProjects(), emit(FallowProjectsFinding.fallowProjectsSentence))
).pipe(
  Command.withDescription(
    "Every tsconfig git would commit that compiles files is named in typeAware.projects of .fallowrc.jsonc, and nothing else"
  ),
  example({ does: "Checks that .fallowrc.jsonc names exactly the tsconfigs that compile files" })
)

/**
 * `laws fast-refresh`: every file of screens exports components only, but in the files its ledger names.
 *
 * @category programs
 */
export const fastRefreshCommand = Command.make("fast-refresh", {}, () =>
  Effect.flatMap(fastRefresh(), emit(FastRefreshFinding.fastRefreshSentence))
).pipe(
  Command.withDescription("Every file of screens exports components only, so fast refresh keeps its state"),
  example({ does: "Checks that every screen file exports components only" })
)

/**
 * `laws fn-return`: every generator is an Effect.fn and states its return type (R2).
 *
 * @category programs
 */
export const fnReturnCommand = Command.make("fn-return", {}, () =>
  Effect.flatMap(Effect.all([fnReturns, fnGens], { concurrency: 1 }), ([typed, wrapped]) =>
    emit((line: Line) => line)([...A.map(typed, fnReturnSentence), ...A.map(wrapped, fnGenSentence)])
  )
).pipe(
  Command.withDescription(
    "Every Effect.fn and Effect.fnUntraced generator states Effect.fn.Return<A, E, R>, and no function returns Effect.gen"
  ),
  example({ does: "Checks that every Effect.fn generator states its Effect.fn.Return type" })
)

/**
 * `laws format-hook`: the formatter of Claude Code's `PostToolUse` hook on `Edit`, `Write` and `MultiEdit` before
 * `hook edit` took its place. Reads the payload from standard input and formats the file it names with its checkout's
 * oxfmt (imports.md, IM-1); never refuses. It stays for a checkout whose settings still call it.
 *
 * @category programs
 */
export const formatHookCommand = Command.make("format-hook", {}, () => formatHookMain()).pipe(
  Command.withDescription(
    "Formats the file Claude Code's payload names with its checkout's oxfmt, for a checkout whose settings still call it; the edit hook is now hook edit, which formats the file and runs the laws"
  ),
  example({
    words: "< payload.json",
    does: "Formats the file a saved Claude Code payload names, as the hook after an edit does"
  })
)

/**
 * Checks package identities, repairs mechanical cases or prints a workspace census.
 *
 * @category programs
 */
export const identityCommand = Command.make(
  "identity",
  {
    write,
    tests: Flag.Boolean("tests").pipe(
      Flag.withDefault(false),
      Flag.withDescription("Convert old composer calls in tests")
    ),
    census: Flag.Boolean("census").pipe(
      Flag.withDefault(false),
      Flag.withDescription("Count declarations in all owned workspaces")
    )
  },
  (flags) =>
    Effect.flatMap(
      Effect.promise(() => import("./Identity.check.ts")),
      ({ identityLaw }) =>
        Effect.flatMap(
          identityLaw(flags),
          emit((line: Line) => line)
        )
    )
).pipe(
  Command.withDescription("Checks that each declaration takes its name from its package composer"),
  examples([
    { does: "Checks source declarations in every owned workspace" },
    { words: "--write", does: "Repairs mechanical naming changes" },
    { words: "--write --tests", does: "Converts test calls of the old composer" },
    { words: "--census", does: "Counts names and missing composers across workspaces" }
  ])
)

/**
 * `laws imports [--write] [files]`: every Effect import from its own path under its own name, and every path and React
 * import as the standard "Imports" writes it.
 *
 * @category programs
 */
export const importsCommand = Command.make("imports", { write, check, files }, (flags) =>
  Effect.flatMap(
    Effect.promise(() => import("./EffectImports.check.ts")),
    ({ effectImports }) =>
      Effect.flatMap(effectImports(flags.files, flags.write), emit(EffectImportsFinding.effectImportsSentence))
  )
).pipe(
  Command.withShortDescription("Every Effect import comes from its module's own path under its one name"),
  Command.withDescription(
    "Every Effect import comes from its module's own path under its one name (`imports:fix` repairs code)"
  ),
  examples([
    { does: "Checks that every Effect import comes from its module's own path under its one name" },
    { words: "--write", does: "Repairs the imports that can be repaired mechanically, then checks" }
  ])
)

/**
 * `laws internals`: each place a workspace breaks a rule of the standard "Public surface and internals". It refuses each
 * break in an owned file.
 *
 * @category programs
 */
export const internalsCommand = Command.make(
  "internals",
  {
    rule: Flag.Literals("rule", InternalsRule.literals).pipe(
      Flag.withDescription("One rule's breaks only"),
      Flag.optional
    ),
    workspaces: Flag.Boolean("workspaces").pipe(
      Flag.withDescription("Also a line for each workspace: its keys and its files by what they are"),
      Flag.withDefault(false)
    ),
    files: Flag.Boolean("files").pipe(
      Flag.withDescription("Also a line for each file: public, internal, test, vendored or generated"),
      Flag.withDefault(false)
    )
  },
  (flags) =>
    Effect.flatMap(
      Effect.promise(() => import("./Internals.check.ts")),
      ({ internals }) => Effect.flatMap(internals(flags), emit(InternalsFinding.internalsSentence))
    )
).pipe(
  Command.withDescription(
    "Each place a workspace breaks a rule of the public-surface standard, by rule, package, file and line. Owned breaks fail the check"
  ),
  examples([
    { does: "Reports each place a workspace breaks the public-surface standard" },
    { words: "--rule barrel", does: "Reports only the breaks of the barrel rule" }
  ])
)

/**
 * `laws keys`: no key-shaped string in any file git would commit.
 *
 * @category programs
 */
export const keysCommand = Command.make("keys", {}, () => Effect.flatMap(keys(), emit(KeysFinding.keysSentence))).pipe(
  Command.withDescription("No key-shaped string is in any file git would commit"),
  example({ does: "Checks that no committed file holds a key-shaped string" })
)

/**
 * `laws law-inputs`: every law task names its inputs in its turbo.json or is listed as reading the whole tree.
 *
 * @category programs
 */
export const lawInputsCommand = Command.make("law-inputs", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./LawInputs.check.ts")),
    ({ lawInputs, LawInputsFinding }) => Effect.flatMap(lawInputs(), emit(LawInputsFinding.lawInputsSentence))
  )
).pipe(
  Command.withShortDescription("Every law task names its inputs or is listed as reading the whole tree"),
  Command.withDescription(
    "Every law task names the files it reads as its turbo.json inputs, or is listed by name as reading the whole tree (WholeTreeLaw)"
  ),
  example({ does: "Checks that every law task names its inputs or is listed as reading the whole tree" })
)

/**
 * `laws late-checks`: a refusing step of `ci.yml` is a late check or an edit-stage law, and the edit stage is what
 * `hook edit` runs.
 *
 * @category programs
 */
export const lateChecksCommand = Command.make("late-checks", {}, () =>
  Effect.flatMap(judgeLateChecks(), emit(LateChecksFinding.lateChecksSentence))
).pipe(
  Command.withShortDescription(
    "A refusing step of ci.yml is a late check or an edit-stage law, and the edit stage is the laws hook edit runs"
  ),
  Command.withDescription(
    "A refusing step of ci.yml is on the late list (LateChecks.data.ts) or is an edit-stage law (EditStage.data.ts), the late list names no other step, and EditStage.data.ts is the law: names hook edit runs"
  ),
  example({ does: "Checks that ci.yml's refusing steps are late checks or edit-stage laws" })
)

/**
 * `laws loggers [file...]`: a `Logger.layer` outside the browser keeps the tracer's logger. Given files it reads only
 * those.
 *
 * @category programs
 */
export const loggersCommand = Command.make("loggers", { files }, (flags) =>
  Effect.flatMap(loggers(flags.files), emit(loggersSentence))
).pipe(
  Command.withDescription(
    "No Logger.layer on the server that drops Logger.tracerLogger: a log line stays an event on its span"
  ),
  example({ does: "Checks that no server Logger.layer drops Logger.tracerLogger" })
)

/**
 * Checks diagnostics for input that could be printed.
 *
 * @category programs
 */
export const loggingPrivacyCommand = Command.make("logging-privacy", { files }, ({ files }) =>
  Effect.flatMap(
    Effect.forEach(
      [logPayloadsSpec, logKeysSpec, redactedOpeningsSpec, schemaReportInputSpec],
      (spec) => Effect.map(listedLawOf({ spec, only: files }), A.map(listedSentence(spec))),
      { concurrency: 1 }
    ),
    (lines) => emit((line: Line) => line)(A.flatten(lines))
  )
).pipe(
  Command.withDescription("Check log arguments and keys, Redacted openings and schema diagnostics"),
  example({ does: "Checks that logs, spans and schema diagnostics follow the privacy rules" })
)

/**
 * `laws lower`: each swept ledger lowered to what the tree holds, never raised; the sweep deleted them all.
 *
 * @category programs
 */
export const lowerCommand = Command.make("lower", {}, () =>
  Effect.flatMap(sweepLower, emit(SweepFinding.sweepSentence))
).pipe(
  Command.withDescription(
    "Lower any ledger of a dual or shape-rules law to what the tree holds; since the sweep there is none"
  ),
  example({ does: "Lowers any dual or shape-rules ledger to what the tree holds" })
)

/**
 * `laws metrics [file...]`: a metric is declared in a `.metrics.ts` file and labelled through
 * `@beep/observability/Meter`, whose labels are the allowed subset. Given files it
 * reads only those.
 *
 * @category programs
 */
export const metricsCommand = Command.make("metrics", { files }, (flags) =>
  Effect.flatMap(metrics(flags.files), emit(metricsSentence))
).pipe(
  Command.withDescription("No metric made outside a .metrics.ts file, and none labelled past the allowed subset"),
  example({ does: "Checks that every metric is made in a .metrics.ts file with allowed labels" })
)

/**
 * `laws test-reads`: every file the tests read outside their workspace is read by the task that runs them.
 *
 * @category programs
 */
export const testReadsCommand = Command.make("test-reads", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./TestReads.check.ts")),
    ({ testReads, TestReadsFinding }) => Effect.flatMap(testReads(), emit(TestReadsFinding.testReadsSentence))
  )
).pipe(
  Command.withShortDescription("Every file the tests read outside their workspace is an input of their task"),
  Command.withDescription(
    "Every tracked file the tests of a workspace import or name by a relative path outside it (`new URL`, `import.meta.glob`, `import.meta.dirname`) is read by the task that runs them, or by one it waits for"
  ),
  example({ does: "Checks that every file the tests read outside their workspace is an input of their task" })
)

/**
 * `laws model-inputs`: every file a model imports is in the inputs of its package's `verify` task.
 *
 * @category programs
 */
export const modelInputsCommand = Command.make("model-inputs", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./ModelInputs.check.ts")),
    ({ modelInputs, ModelInputsFinding }) => Effect.flatMap(modelInputs(), emit(ModelInputsFinding.modelInputsSentence))
  )
).pipe(
  Command.withShortDescription("Every file a model reaches through its relative imports is an input of verify"),
  Command.withDescription(
    "Every file a model, an Api, an aggregate or a decision reaches through its relative imports is an input of each task that reads it (`verify`, the mutants, `prove`), the mutants' tasks also walking from each package's `mutants/mutants.json` and every file it names, and no relative import names no file"
  ),
  example({ does: "Checks that every file a model reaches is an input of its verify task" })
)

/**
 * `laws misused-spread`: no spread loses what it copies (a class instance, an iterable or a string), in any code file
 * git would commit outside `.agents`.
 *
 * @category programs
 */
export const misusedSpreadCommand = Command.make("misused-spread", {}, () =>
  Effect.flatMap(misusedSpread(), emit(MisusedSpreadFinding.misusedSpreadSentence))
).pipe(
  Command.withShortDescription(
    "No class instance, iterable or string is spread, in any code file git would commit outside .agents"
  ),
  Command.withDescription(
    "No class instance, iterable or string is spread where the spread loses what it copies, in any code file git would commit outside .agents, the scratchpad included, read from every file's types: a class instance is copied with Struct.assign (`docs/standards/misused-spread.md`)"
  ),
  example({ does: "Checks that no committed code file spreads a class instance, an iterable or a string" })
)

/**
 * `laws typed-lint`: the type-aware oxlint rules of its profile find nothing, in any code file git would commit outside
 * `.agents`, in one type-aware run.
 *
 * @category programs
 */
export const typedLintCommand = Command.make("typed-lint", {}, () =>
  Effect.flatMap(typedLint(), emit(TypedLintFinding.typedLintSentence))
).pipe(
  Command.withShortDescription(
    "The typed lint rules find nothing, in any code file git would commit outside .agents, in one typed run"
  ),
  Command.withDescription(
    "The type-aware oxlint rules of .oxlintrc.typed-lint.jsonc (typescript/no-base-to-string: no value is written as [object Object]; typescript/no-useless-default-assignment: no default where the value is always there; typescript/no-implied-eval: no code run from text) find nothing, in any code file git would commit outside .agents (and, for no-implied-eval, app-map's Shapes.test.ts), the scratchpad included, read from every file's types in one run, with no rule turned off"
  ),
  example({ does: "Checks that no committed code file breaks a typed lint rule" })
)

/**
 * `laws module-folders`: every file of a package with module folders sits in a listed module, but in the files its ledger names.
 *
 * @category programs
 */
export const moduleFoldersCommand = Command.make("module-folders", {}, () =>
  Effect.flatMap(moduleFolders(), emit(ModuleFoldersFinding.moduleFoldersSentence))
).pipe(
  Command.withShortDescription(
    "Every file of a package with module folders sits in a listed module, every test in test/<Module>/"
  ),
  Command.withDescription(
    "Every file of a package with module folders sits in a module its `package.json` lists, the context's own root files excepted, and every test in test/<Module>/ (`docs/architecture.md`)"
  ),
  example({ does: "Checks that every file of a package with module folders sits in a listed module" })
)

/**
 * `laws module-headers [file...]`: every module opens with a JSDoc header, and every source module has one (I3).
 * Given files it reads only those, which is how an edit is answered at once.
 *
 * @category programs
 */
export const moduleHeadersCommand = Command.make("module-headers", { files }, (flags) =>
  Effect.flatMap(moduleHeaders(flags.files), emit(moduleHeadersSentence))
).pipe(
  Command.withDescription(
    "Every module opens with a JSDoc header closed by @packageDocumentation, and every source module has one"
  ),
  example({ does: "Checks that every module opens with a header closed by @packageDocumentation" })
)

/**
 * `laws native-arrays [file...]`: every array method the type-check's preferEffectArray leaves alone is an
 * effect/Array call (ID-3). Given files it reads only those, which is how an edit is answered at once.
 *
 * @category programs
 */
export const nativeArraysCommand = Command.make("native-arrays", { files }, (flags) =>
  Effect.flatMap(nativeArrays(flags.files), emit(nativeArraysSentence))
).pipe(
  Command.withShortDescription(
    "Every .includes, .slice, .at, .indexOf, .lastIndexOf, .sort, .reverse, .concat and Array.from is an effect/Array call"
  ),
  Command.withDescription(
    "Every .includes, .slice, .at, .indexOf, .lastIndexOf, .sort, .reverse, .concat and Array.from is an effect/Array call: every list method the type-check's `preferEffectArray` leaves alone (`docs/standards/idioms.md`, ID-3)"
  ),
  example({ does: "Checks that native array methods such as .includes and .slice are effect/Array calls" })
)

const docList = Flag.Boolean("list").pipe(
  Flag.withDescription("List every finding with its file and character offset"),
  Flag.withDefault(false)
)

const docLawFlags = {
  local: Flag.Boolean("local").pipe(
    Flag.withDescription("Extract package findings from its cached model"),
    Flag.withDefault(false)
  ),
  list: docList
}

const docLaw =
  (law: DocLaw): ReturnType<typeof documentationLaw> =>
  (flags) =>
    Effect.flatMap(
      Effect.promise(() => import("./DocLaw.task.ts")),
      ({ documentationLaw }) => documentationLaw(law)(flags)
    )

/**
 * Each annotated schema or block leads with its description.
 *
 * @category programs
 */
export const docAnnotationLeadsCommand = Command.make(
  "doc-annotation-leads",
  docLawFlags,
  docLaw("doc-annotation-leads")
).pipe(
  Command.withShortDescription("Each annotated schema or block leads with its description"),
  Command.withDescription(
    "Checks that each annotated schema or block leads with its description, with no place allowed"
  ),
  example({ does: "Checks that no annotated schema or block in the workspace lacks its lead" })
)

/**
 * Every export record has a doc block with a lead.
 *
 * @category programs
 */
export const docBlocksCommand = Command.make("doc-blocks", docLawFlags, docLaw("doc-blocks")).pipe(
  Command.withShortDescription("Every export record has a doc block with a lead"),
  Command.withDescription("Every export record has a doc block with a lead, with no place allowed"),
  example({ does: "Checks that every export record in the workspace has a doc block with a lead" })
)

/**
 * Each export has one category and agrees with its generated role.
 *
 * @category programs
 */
export const docCategoriesCommand = Command.make("doc-categories", docLawFlags, docLaw("doc-categories")).pipe(
  Command.withShortDescription("Each export has one category and agrees with its generated role"),
  Command.withDescription("Checks written and generated roles and twins with additional prose, with no place allowed"),
  example({ does: "Checks every export category in the workspace" })
)

/**
 * Each doc block orders its sections and gives each example one titled TypeScript fence.
 *
 * @category programs
 */
export const docLayoutCommand = Command.make("doc-layout", docLawFlags, docLaw("doc-layout")).pipe(
  Command.withShortDescription("Each doc block orders its sections and gives each example one titled TypeScript fence"),
  Command.withDescription(
    "Each doc block orders its sections and gives each example one titled TypeScript fence, with no place allowed"
  ),
  example({ does: "Checks the layout of every doc block in the workspace" })
)

/**
 * Checks the documentation laws over every package's model in one process: no law has a ledger, so any place found
 * fails. The name stays, since the check and Turbo name the task by it.
 *
 * @category programs
 */
export const docLedgersCommand = Command.make(
  "doc-ledgers",
  {
    list: docList,
    law: Argument.Literals("law", docLawNames).pipe(
      Argument.withDescription("The documentation law to check. Omit it to check every documentation law"),
      Argument.optional
    )
  },
  (flags) =>
    Effect.flatMap(
      Effect.promise(() => import("./DocLaw.task.ts")),
      ({ documentationLedgers }) => documentationLedgers(flags)
    )
).pipe(
  Command.withShortDescription(
    "Checks the documentation laws over every package's model in one process, no place allowed"
  ),
  Command.withDescription(
    "Reads the documentation model of every package, which `beep docs model --workspace-inputs-only` writes, and checks the selected documentation laws over them all in one process: no documentation law has a ledger, so any place found fails the check, and a package whose model cannot be read fails by name without hiding another's places"
  ),
  examples([
    { does: "Checks every documentation law over the workspace" },
    { words: "doc-tags --list", does: "Lists the forbidden documentation tags and fails on any" }
  ])
)

const companionLinksCommand = Command.make("companion-links", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./DocCompanionLinks.task.ts")),
    ({ workspaceCompanions }) => workspaceCompanions(false)
  )
).pipe(
  Command.withShortDescription("Checks both directions of every workspace companion pair"),
  Command.withDescription(
    "Reads the current workspace and rejects missing links between schemas and their Encoded types, including unchanged pairs"
  ),
  examples([{ does: "Checks all workspace companion links" }])
)

/**
 * Every documentation law's findings of one package, in one start: what each package's `doc-findings` script runs.
 *
 * @category programs
 */
export const docFindingsCommand = Command.make("doc-findings", { list: docList }, (flags) =>
  Effect.flatMap(
    Effect.promise(() => import("./DocLaw.task.ts")),
    ({ documentationFindings }) => documentationFindings(flags)
  )
).pipe(
  Command.withShortDescription("Extracts every documentation law's findings of the package it runs in, in one start"),
  Command.withDescription(
    "Reads the package's cached documentation model once and writes each documentation law's findings beside it (`.data/docs/<law>.json`), as `laws <law> --local` does for one law; each law prints under its own name, and the run fails when any of them could not extract. It is each package's `doc-findings` script, for one package at a terminal; the check runs `laws doc-ledgers`, which reads every package and allows no place"
  ),
  examples([
    { does: "Extracts the seven documentation laws' findings of the package it runs in" },
    { words: "--list", does: "Lists every finding with its file and character offset as well" }
  ])
)

/**
 * Every documentation link resolves and each see tag says why to follow it.
 *
 * @category programs
 */
export const docLinksCommand = Command.make("doc-links", docLawFlags, docLaw("doc-links")).pipe(
  Command.withShortDescription("Every documentation link resolves and each see tag says why to follow it"),
  Command.withDescription(
    "Every documentation link resolves and each see tag says why to follow it, with no place allowed"
  ),
  example({ does: "Checks every documentation link in the workspace" })
)

/**
 * A dual documents its shared behavior and each calling form.
 *
 * @category programs
 */
export const docOverloadsCommand = Command.make("doc-overloads", docLawFlags, docLaw("doc-overloads")).pipe(
  Command.withShortDescription("A dual documents its shared behavior and each calling form"),
  Command.withDescription("A dual documents its shared behavior and each calling form, with no place allowed"),
  example({ does: "Checks the overload blocks of every dual in the workspace" })
)

/**
 * A declaration uses only the four allowed documentation tags.
 *
 * @category programs
 */
export const docTagsCommand = Command.make("doc-tags", docLawFlags, docLaw("doc-tags")).pipe(
  Command.withShortDescription("A declaration uses only the four allowed documentation tags"),
  Command.withDescription("A declaration uses only the four allowed documentation tags, with no place allowed"),
  example({ does: "Checks every documentation tag in the workspace" })
)

/**
 * `laws provenance`: no comment carries a date, a name, a goal, a plan step or a pull request number.
 *
 * @category programs
 */
export const provenanceCommand = Command.make("provenance", {}, () =>
  Effect.flatMap(provenance(), emit(provenanceSentence))
).pipe(
  Command.withShortDescription(
    "No comment carries a date, a person's name, a goal's path or name, a plan step or a pull request number"
  ),
  Command.withDescription(
    "No comment carries where its rule came from (a date, a person's name, a goal's path or name, a plan step, a pull request number) (`docs/laws.md`)"
  ),
  example({ does: "Checks that no comment carries a date, a name, a goal, a plan step or a pull request number" })
)

/**
 * `laws comment-paths`: no comment names a repository path.
 *
 * @category programs
 */
export const commentPathsCommand = Command.make("comment-paths", {}, () =>
  Effect.flatMap(commentPaths, emit(commentPathsSentence))
).pipe(
  Command.withShortDescription("No comment names a repository path: code is named in backticks or linked with {@link}"),
  Command.withDescription(
    "No comment names a repository path, ours or upstream: code is named in backticks or linked with `{@link}` (`docs/laws.md`)"
  ),
  example({ does: "Checks that no comment names a repository path, ours or upstream" })
)

/**
 * `laws decision-pointers`: each `decision: <slug>` names a decision file whose `governs:` list names it back.
 *
 * @category programs
 */
export const decisionPointersCommand = Command.make("decision-pointers", {}, () =>
  Effect.flatMap(decisionPointers(), emit(decisionPointersSentence))
).pipe(
  Command.withShortDescription(
    "Each decision: <slug> line names one decision file whose governs list names it back, and every governs entry resolves"
  ),
  Command.withDescription(
    "Each `decision: <slug>` line in a comment names one file of a `decisions/` folder whose `governs:` list names the file or its declaration, and every `governs:` entry resolves (`docs/laws.md`)"
  ),
  example({ does: "Checks that each decision pointer names a decision whose governs list names it back" })
)

/**
 * `laws hazards`: a hazard is `// hazard:` in a body and **Gotchas** on a declaration.
 *
 * @category programs
 */
export const hazardsCommand = Command.make("hazards", {}, () => Effect.flatMap(hazards, emit(hazardsSentence))).pipe(
  Command.withShortDescription(
    "A hazard is a line // hazard: in a function's body and the Gotchas section of a declaration's doc block"
  ),
  Command.withDescription(
    "Every hazard is a line `// hazard:` in a function's body, or the **Gotchas** section of a declaration's doc block, never another spelling (`docs/laws.md`)"
  ),
  example({ does: "Checks that every hazard is a // hazard: line in a body or a Gotchas section" })
)

/**
 * `laws unrun-examples`: every `ts` fence of a doc block runs as a test, but a `ts check` one in the files its ledger lists.
 *
 * @category programs
 */
export const unrunExamplesCommand = Command.make("unrun-examples", {}, () =>
  Effect.flatMap(
    unrunExamples,
    emit((line: Line) => line)
  )
).pipe(
  Command.withShortDescription(
    "Every ts fence of a doc block runs as a test: one opened ts check only where its ledger lists it, none ts broken"
  ),
  Command.withDescription(
    "Every `ts` fence of a doc block runs as a test (`docs examples`); a fence opened `ts check` (type-checked only, for one that needs a service) only in the files its ledger lists, and none opened `ts broken` (`docs/laws.md`)"
  ),
  example({ does: "Checks that no fence of a doc block is left out of the tests but a ts check one its ledger lists" })
)

/**
 * `laws or-die`: no failure is made a defect unnamed (`Effect.orDie`), but in the files its ledger names.
 *
 * @category programs
 */
export const orDieCommand = Command.make("or-die", {}, () =>
  Effect.flatMap(orDie(), emit(OrDieFinding.orDieSentence))
).pipe(
  Command.withShortDescription(
    "No Effect.orDie or Effect.orDieWith in source: a failure a person can meet is typed, a defect is named at its place"
  ),
  Command.withDescription(
    "No Effect.orDie or Effect.orDieWith in code that is not a test: a failure a person can meet is typed, a defect is named at its place, with `Effect.die` and an `Invariant` (`docs/standards/errors.md`)"
  ),
  example({ does: "Checks that no source calls Effect.orDie or Effect.orDieWith" })
)

/**
 * `laws ontology-terms`: the vocabulary's marks are typed helpers' and only the ontology package loads its value.
 *
 * @category programs
 */
export const ontologyTermsCommand = Command.make("ontology-terms", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./OntologyTerms.check.ts")),
    ({ ontologyTerms, OntologyTermsFinding }) =>
      Effect.flatMap(ontologyTerms(), emit(OntologyTermsFinding.ontologyTermsSentence))
  )
).pipe(
  Command.withDescription(
    "Every mark on a record is a typed helper's, where a gate reads it, and only the ontology package loads the vocabulary"
  ),
  example({ does: "Checks that every mark on a record goes through a typed helper" })
)

/**
 * `laws opaque-structs`: every named struct schema is an S.Opaque class (R6).
 *
 * @category programs
 */
export const opaqueStructsCommand = Command.make("opaque-structs", {}, () =>
  Effect.flatMap(opaqueStructs, emit(opaqueStructsSentence))
).pipe(
  Command.withDescription("Every named struct schema is an S.Opaque class"),
  example({ does: "Checks that every named struct schema is an S.Opaque class" })
)

/**
 * `laws pattern-keys`: a UI package exports one pattern key for each kind it opens, but the exact keys its ledger lists.
 *
 * @category programs
 */
export const patternKeysCommand = Command.make("pattern-keys", {}, () =>
  Effect.flatMap(patternKeys(), emit(PatternKeysFinding.patternKeysSentence))
).pipe(
  Command.withDescription(
    "Every export key of a UI package is the pattern key of a kind its layer opens, or a named exception"
  ),
  example({ does: "Checks that every export key of a UI package is a pattern key or a named exception" })
)

/**
 * `laws places <path>`: every place under a path that breaks the dual or a shape-rules law, excepted files included.
 *
 * @category programs
 */
export const placesCommand = Command.make(
  "places",
  {
    path: Argument.String("path").pipe(Argument.withDescription("A path from the root: a package's folder or a file"))
  },
  (flags) => Effect.flatMap(sweepPlaces(flags.path), emit(SweepFinding.sweepSentence))
).pipe(
  Command.withDescription("Every place under a path that breaks the dual or a shape-rules law, excepted or not"),
  example({
    words: "packages/tooling/tool/cli",
    does: "Lists every place in the repository CLI's package that breaks the dual or a shape-rules law"
  })
)

/**
 * `laws private-paths`: no private home path in the repository or private folder in the scratchpad.
 *
 * @category programs
 */
export const privatePathsCommand = Command.make("private-paths", {}, () =>
  Effect.flatMap(privatePaths(), emit(PrivatePathsFinding.privatePathsSentence))
).pipe(
  Command.withDescription("Check every repository file for private home paths and the scratchpad for private folders"),
  example({ does: "Checks repository files for private paths" })
)

/**
 * `laws process-exits [file...]`: no code ends the process itself or writes its exit status, through any binding of
 * the process. Given files it reads only those, which is how an edit is answered at once.
 *
 * @category programs
 */
export const processExitsCommand = Command.make("process-exits", { files }, (flags) =>
  Effect.flatMap(processExits(flags.files), emit(processExitsSentence))
).pipe(
  Command.withShortDescription("No process.exit and no write to process.exitCode, in any first-party code file"),
  Command.withDescription(
    "No process.exit and no write to process.exitCode, through any binding of the process (the global, globalThis.process, an import of node:process under any name, its exit imported by name, require), in any first-party code file git would commit, tests and fixtures included; the skill bundles an upstream owner holds and the kit's hashed files are not read. An expected failure carries its status on the typed failure ([Runtime.errorExitCode]) and runMain applies it (`docs/standards/no-throw.md`)"
  ),
  example({ does: "Checks that no code ends the process itself or writes its exit status" })
)

/**
 * `laws promises`: no Promise is written, but in what its three lists name.
 *
 * @category programs
 */
export const promisesCommand = Command.make("promises", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./Promises.check.ts")),
    ({ PromiseFinding, promises }) => Effect.flatMap(promises(), emit(PromiseFinding.promiseSentence))
  )
).pipe(
  Command.withDescription(
    "No Promise is written: no async, await, new Promise, Promise.*, Promise type or .then chain"
  ),
  example({ does: "Checks that no code writes a Promise, async, await or a .then chain" })
)

/**
 * `laws props-types`: every exported component takes <Component>Props declared in its file, but in the files listed.
 *
 * @category programs
 */
export const propsTypesCommand = Command.make("props-types", {}, () =>
  Effect.flatMap(propsTypes(), emit(PropsTypesFinding.propsTypesSentence))
).pipe(
  Command.withShortDescription(
    "Every exported component takes its props as <Component>Props, a type declared in its own file"
  ),
  Command.withDescription(
    "Every exported component takes its props as <Component>Props, a type declared in its own file (`docs/standards/building-screens.md`)"
  ),
  example({ does: "Checks that every exported component takes its props as a <Component>Props type" })
)

/**
 * `laws readonly`: every property of an object type or an interface is readonly.
 *
 * @category programs
 */
export const readonlyCommand = Command.make("readonly", {}, () =>
  Effect.flatMap(readonlyProperties, emit(readonlySentence))
).pipe(
  Command.withDescription("Every property of an object type or an interface is readonly, but in the files listed"),
  example({ does: "Checks that every property of an object type or an interface is readonly" })
)

/**
 * `laws ref-callbacks`: every ref is a DOM ref or a callback that stays the same across draws.
 *
 * @category programs
 */
export const refCallbacksCommand = Command.make("ref-callbacks", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./RefCallbacks.check.ts")),
    ({ refCallbacks, RefCallbacksFinding }) =>
      Effect.flatMap(refCallbacks(), emit(RefCallbacksFinding.refCallbacksSentence))
  )
).pipe(
  Command.withDescription("Every ref is a DOM ref or a callback that stays the same across draws"),
  example({ does: "Checks that every ref is a DOM ref or a callback that stays the same" })
)

/**
 * `laws registry-order`: the scripts and turbo.json tasks of the root and of the tooling package are each in name order.
 *
 * @category programs
 */
export const registryOrderCommand = Command.make("registry-order", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./RegistryOrder.check.ts")),
    ({ registryOrder, RegistryOrderFinding }) =>
      Effect.flatMap(registryOrder(), emit(RegistryOrderFinding.registryOrderSentence))
  )
).pipe(
  Command.withShortDescription("The root's package.json scripts and turbo.json's tasks are in name order"),
  Command.withDescription(
    "The scripts and turbo.json tasks of the root and of the tooling package are each in name order"
  ),
  example({ does: "Checks that the root's scripts and turbo.json's tasks are in name order" })
)

/**
 * `laws reporting [file...]`: every error class with a 4xx status declares how it is reported, Warn for a 409 and a
 * 429 and Info for the rest. Given files it reads only those.
 *
 * @category programs
 */
export const reportingCommand = Command.make("reporting", { files }, (flags) =>
  Effect.flatMap(reporting(flags.files), emit(reportingSentence))
).pipe(
  Command.withDescription(
    "Every error class with a 4xx httpApiStatus declares [ErrorReporter.severity]: Warn for 409 and 429, Info else"
  ),
  example({ does: "Checks that every error class with a 4xx status declares its reporting severity" })
)

/**
 * `laws runs [file...]`: browser code runs an Effect on the page's runtime, never through a global `Effect.run*`, the
 * reader worker's entry excepted. Given files it reads only those.
 *
 * @category programs
 */
export const runsCommand = Command.make("runs", { files }, (flags) =>
  Effect.flatMap(runs(flags.files), emit(runsSentence))
).pipe(
  Command.withDescription(
    "No Effect.runFork, runPromise or runSync on the default runtime in browser code: the page's runtime runs it"
  ),
  example({ does: "Checks that browser code never runs an effect on the default runtime" })
)

/**
 * Checks counts that allocate a dictionary's keys only to read their length.
 *
 * @category programs
 */
export const recordCountsCommand = Command.make("record-counts", { files }, (flags) =>
  Effect.flatMap(
    Effect.promise(() => import("./RecordCounts.check.ts")),
    ({ recordCounts }) =>
      Effect.flatMap(
        recordCounts(flags.files),
        emit((line: Line) => line)
      )
  )
).pipe(
  Command.withDescription("Count dictionary keys with effect/Record.size"),
  example({ does: "Checks dictionary key counts against the imported Effect operations" })
)

/**
 * `laws schema-types`: every exported schema exports its types under its own name (R4, R5).
 *
 * @category programs
 */
export const schemaOperationsCommand = Command.make("schema-operations", { files }, (flags) =>
  Effect.flatMap(
    Effect.promise(() => import("./SchemaOperations.check.ts")),
    ({ schemaOperations }) =>
      Effect.flatMap(
        schemaOperations(flags.files),
        emit((line: Line) => line)
      )
  )
).pipe(
  Command.withDescription("Use named schemas' own codecs, guards, equivalences and canonical presets"),
  example({ does: "Checks that callers use operations and presets from the schemas that own them" })
)

/**
 * Checks the types exported by public schemas and the schemas used by secret fields.
 *
 * @category programs
 */
export const schemaTypesCommand = Command.make("schema-types", {}, () =>
  Effect.flatMap(Effect.all([schemaTypes, secretFields], { concurrency: 1 }), ([types, fields]) =>
    emit((line: Line) => line)([...A.map(types, schemaTypesSentence), ...A.map(fields, secretFieldsSentence)])
  )
).pipe(
  Command.withDescription(
    "Every exported schema exports its types under its own name, and no code writes typeof X.Type"
  ),
  example({ does: "Checks that every exported schema exports its types under its own name" })
)

/**
 * `laws scopes [file...]`: a scope opened by hand (`Scope.make` of `effect/Scope`) has, in its file, the guard that
 * closes it on every exit. Given files it reads only those.
 *
 * @category programs
 */
export const scopesCommand = Command.make("scopes", { files }, (flags) =>
  Effect.flatMap(scopes(flags.files), emit(scopesSentence))
).pipe(
  Command.withDescription("No scope opened by hand without the guard that closes it on every exit"),
  example({ does: "Checks that every scope opened by hand is closed on every exit" })
)

/**
 * `laws screens`: every package with screens is in both lists Tailwind reads class names from.
 *
 * @category programs
 */
export const screensCommand = Command.make("screens", {}, () =>
  Effect.flatMap(screens(), emit(ScreensFinding.screensSentence))
).pipe(
  Command.withDescription("Every package with screens is in both lists the stylesheet is built from"),
  example({ does: "Checks that every package with screens is in both of the stylesheet's lists" })
)

/**
 * `laws scripts`: every runnable thing is a command, but under the law's exceptions.
 *
 * @category programs
 */
export const scriptsCommand = Command.make("scripts", {}, () =>
  Effect.flatMap(scripts(scriptsExceptions), emit(scriptsSentence(scriptsExceptions)))
).pipe(
  Command.withShortDescription(
    "Every runnable thing is a command on a CLI's bin.main.ts: no script file, interpreter line in a package.json or inline script in a workflow, and the root package.json keeps only the names of its closed list"
  ),
  Command.withDescription(
    "Every runnable thing is a command on a CLI's bin.main.ts: no script file, interpreter line in a package.json or inline script in a workflow, and the root package.json keeps only the names of its closed list, each other command reached as `bun run beep <group> <command>` (`docs/standards/commands-only.md`)"
  ),
  example({
    does: "Checks that nothing runnable is a script file, an interpreter line or an inline workflow script, and that the root keeps only the names of its closed list"
  })
)

/**
 * `laws scripts-hook`: Claude Code's `PreToolUse` hook on `Write`. Reads the payload from standard input and refuses,
 * with exit 2, a file the scripts law would count as a script file; says nothing otherwise.
 *
 * @category programs
 */
export const scriptsHookCommand = Command.make("scripts-hook", {}, () => scriptsHookMain(scriptsExceptions)).pipe(
  Command.withDescription(
    "The edit hook on Write: reads Claude Code's payload on standard input and refuses a new script file with exit 2"
  ),
  example({
    words: "< payload.json",
    does: "Refuses with exit 2 when a saved Claude Code payload writes a new script file"
  })
)

/**
 * `laws service-shape`: a service's shape is a named interface, and its layers name each member (R1).
 *
 * @category programs
 */
export const serviceShapeCommand = Command.make("service-shape", {}, () =>
  Effect.flatMap(serviceShapes, emit(serviceShapeSentence))
).pipe(
  Command.withDescription("Every service's shape is a named XShape interface and its layers name each member"),
  example({ does: "Checks that every service's shape is a named XShape interface" })
)

/**
 * `laws shapes <file…>`: each file above what a dual or shape-rules law's exceptions allow, as an edit is answered.
 *
 * @category programs
 */
export const shapesCommand = Command.make("shapes", { files }, (flags) =>
  Effect.flatMap(sweepFiles(flags.files), emit(SweepFinding.sweepSentence))
).pipe(
  Command.withDescription("Each file that breaks a dual or shape-rules law more often than its exceptions allow"),
  example({
    words: "packages/tooling/tool/cli/src/Groups.command.ts",
    does: "Says whether this file breaks a dual or shape-rules law more often than its exceptions allow"
  })
)

/**
 * `laws span-keys [file...]`: a span attribute is written through `@beep/observability/Span`, whose keys are the
 * registry's. Given files it reads only those.
 *
 * @category programs
 */
export const spanKeysCommand = Command.make("span-keys", { files }, (flags) =>
  Effect.flatMap(spanKeys(flags.files), emit(spanKeysSentence))
).pipe(
  Command.withDescription("No span attribute written by hand: the span helpers take the registry's keys alone"),
  example({ does: "Checks that every span attribute is written with the registry's keys" })
)

/**
 * `laws squash [file...]`: a cause reaches words whole, never through `Cause.squash`. Given
 * files it reads only those, which is how an edit is answered at once.
 *
 * @category programs
 */
export const squashCommand = Command.make("squash", { files }, (flags) =>
  Effect.flatMap(squash(flags.files), emit(squashSentence))
).pipe(
  Command.withShortDescription(
    "No Cause.squash outside a test: a cause is said through failureOf, sayCause or toastCause"
  ),
  Command.withDescription(
    "No Cause.squash outside a test: a cause is said through failureOf, sayCause or toastCause (`docs/standards/errors.md`)"
  ),
  example({ does: "Checks that no code outside a test calls Cause.squash" })
)

/**
 * `laws swallow [file...]`: a failure dropped on purpose names its log level. Given files it
 * reads only those.
 *
 * @category programs
 */
export const swallowCommand = Command.make("swallow", { files }, (flags) =>
  Effect.flatMap(swallow(flags.files), emit(swallowSentence))
).pipe(
  Command.withDescription(
    "No bare Effect.ignore, Effect.ignoreCause or .catch(() => {}) outside a test: each names a log level"
  ),
  example({ does: "Checks that every failure ignored outside a test names a log level" })
)

/**
 * `laws tags`: no `_tag` is told apart or built by hand in our own code and every test, with no file excepted.
 *
 * @category programs
 */
export const tagsCommand = Command.make("tags", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./Tags.check.ts")),
    ({ tags, TagsFinding }) => Effect.flatMap(tags(), emit(TagsFinding.tagsSentence))
  )
).pipe(
  Command.withDescription(
    "No _tag is told apart or built by hand in our own code and every test, with no file excepted"
  ),
  example({ does: "Checks that no code tells a _tag apart or builds one by hand" })
)

/** `laws switch`: no switch statement in JavaScript, TypeScript or their JSDoc examples. */
const switchCommand = Command.make("switch", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./Switch.check.ts")),
    ({ SwitchFinding, switchStatements }) =>
      Effect.flatMap(switchStatements(), emit(SwitchFinding.switchFindingSentence))
  )
).pipe(
  Command.withDescription("No switch statement is written in JavaScript, TypeScript or their JSDoc examples"),
  example({ does: "Checks that no committed code file writes a switch statement" })
)

/**
 * `laws throw`: no `throw` statement in any code file git would commit, its doc comments' examples included.
 *
 * @category programs
 */
export const throwCommand = Command.make("throw", {}, () =>
  Effect.flatMap(throwStatements(), emit(ThrowFinding.throwSentence))
).pipe(
  Command.withDescription(
    "No throw statement is written, in any code file git would commit or its doc comments' examples"
  ),
  example({ does: "Checks that no committed code file writes a throw statement" })
)

/**
 * `laws tracked-ignored`: no tracked file is one `.gitignore` names.
 *
 * @category programs
 */
export const trackedIgnoredCommand = Command.make("tracked-ignored", {}, () =>
  Effect.flatMap(trackedIgnored(), emit(TrackedIgnoredFinding.trackedIgnoredSentence))
).pipe(
  Command.withShortDescription("Keep ignored files and reserved build outputs out of Git"),
  Command.withDescription(
    "Git must never track ignored files, generated examples, Encoded tests, documentation outputs or Turbo and Fallow caches. Cached laws omit reserved outputs even if an ignore rule changes."
  ),
  example({ does: "Checks for tracked ignored files and reserved build outputs" })
)

/**
 * `laws try`: no `try` statement in any code file git would commit, its doc comments' examples included.
 *
 * @category programs
 */
export const tryCommand = Command.make("try", {}, () =>
  Effect.flatMap(tryStatements(), emit(TryFinding.trySentence))
).pipe(
  Command.withDescription(
    "No try statement is written, in any code file git would commit or its doc comments' examples"
  ),
  example({ does: "Checks that no committed code file writes a try statement" })
)

/**
 * `laws utf8-byte-size`: production UTF-8 text measurements use the shared text module.
 *
 * @category programs
 */
export const utf8ByteSizeCommand = Command.make("utf8-byte-size", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./Utf8ByteSize.check.ts")),
    ({ utf8ByteSize }) =>
      Effect.flatMap(
        utf8ByteSize(),
        emit((line: Line) => line)
      )
  )
).pipe(
  Command.withDescription(
    "Production UTF-8 text measurement uses @beep/text/Utf8: check TypeScript-resolved TextEncoder length reads and Node Buffer.byteLength calls on text"
  ),
  example({ does: "Checks production code for duplicate UTF-8 byte measurements" })
)

/**
 * `laws silenced`: no comment turns a linter's or the compiler's check off in code of ours.
 *
 * @category programs
 */
export const silencedCommand = Command.make("silenced", {}, () =>
  Effect.flatMap(silenced(), emit(SilencedFinding.silencedSentence))
).pipe(
  Command.withShortDescription(
    "No comment turns a check off (a linter's disable directive, @ts-ignore, @ts-nocheck) under apps/ and packages/, but the copied components"
  ),
  Command.withDescription(
    "No comment turns a check off (a linter's disable directive, @ts-ignore, @ts-nocheck) under apps/ and packages/, tests included; the one exception is the components copied into `@inventory/ui` (`docs/laws.md`)"
  ),
  example({ does: "Checks that no comment turns a check off under apps/ and packages/" })
)

/**
 * `laws unchecked`: no constructor's checks are turned off outside a schema's decode, but in the files its ledger names.
 *
 * @category programs
 */
export const uncheckedCommand = Command.make("unchecked", {}, () =>
  Effect.flatMap(unchecked(), emit(UncheckedFinding.uncheckedSentence))
).pipe(
  Command.withShortDescription(
    "No disableChecks outside a schema's decode in source: a value typed as a schema's class is decoded or proved"
  ),
  Command.withDescription(
    "No disableChecks, a constructor's checks turned off, outside a schema's decode in code that is not a test: a value typed as a schema's class is decoded or proved (`docs/standards/schema-first.md`, SF-11)"
  ),
  example({ does: "Checks that no source calls disableChecks outside a schema's decode" })
)

/**
 * `laws unions`: no union is told apart by hand or left open, but in the files its ledger names.
 *
 * @category programs
 */
export const unionsCommand = Command.make("unions", {}, () =>
  Effect.flatMap(unions(), emit(UnionsFinding.unionsSentence))
).pipe(
  Command.withShortDescription(
    "No discriminator compared by hand and no S.Union of structs without S.toTaggedUnion in source (SF-6)"
  ),
  Command.withDescription(
    "No discriminator (`kind`, `type`, `status`, …) compared by hand with a word, and no S.Union of structs without S.toTaggedUnion, in code that is not a test (`docs/standards/schema-first.md`, SF-6)"
  ),
  example({ does: "Checks that no source compares a discriminator by hand" })
)

/**
 * `laws waits`: no test waits in real time and no source reads the wall clock, but in the files its ledger names.
 *
 * @category programs
 */
export const waitsCommand = Command.make("waits", {}, () =>
  Effect.flatMap(waits(waitsExceptions), emit(waitsSentence(waitsExceptions)))
).pipe(
  Command.withShortDescription(
    "No Effect.sleep or setTimeout in a test and no DateTime.nowUnsafe in source: time in a test is TestClock's"
  ),
  Command.withDescription(
    'No Effect.sleep or setTimeout in a test and no DateTime.nowUnsafe in source: time in a test is TestClock\'s (`docs/standards/engineering.md`, "Tests")'
  ),
  example({ does: "Checks that no test sleeps and no source reads the clock with DateTime.nowUnsafe" })
)

const openingLedger = {
  write: Flag.Boolean("write").pipe(
    Flag.withDescription("Write the opening ledger while main holds no shard"),
    Flag.withDefault(false)
  )
}
const localeLaw = (spec: ListedSpec) => (write: boolean) =>
  write
    ? Effect.flatMap(firstLedger(spec), (result) => emit(LedgerWritten.ledgerWrittenSentence)([result]))
    : Effect.flatMap(listedLaw(spec), emit(listedSentence(spec)))

/** Run the locale-format law against its ledger. */
const formatLawCommand = Command.make("locale-format", openingLedger, ({ write }) =>
  Effect.flatMap(
    Effect.promise(() => import("./Locale.check.ts")),
    ({ formatSpec }) => localeLaw(formatSpec)(write)
  )
).pipe(
  Command.withDescription(formatRule),
  example({ does: "Reader formatting goes through @beep/locale and catalogs are checked against their cases" })
)

/** Run the plural-helpers law against its ledger. */
const pluralLawCommand = Command.make("plural-helpers", openingLedger, ({ write }) =>
  Effect.flatMap(
    Effect.promise(() => import("./Locale.check.ts")),
    ({ pluralSpec }) => localeLaw(pluralSpec)(write)
  )
).pipe(Command.withDescription(pluralRule), example({ does: "Plural words come from the catalog" }))

/** Run the schema-messages law against its ledger. */
const messageLawCommand = Command.make("schema-messages", openingLedger, ({ write }) =>
  Effect.flatMap(
    Effect.promise(() => import("./Locale.check.ts")),
    ({ messageSpec }) => localeLaw(messageSpec)(write)
  )
).pipe(
  Command.withDescription(messageRule),
  example({ does: "Schema annotations describe values and a catalog words their issues" })
)

/** Run the direction-classes law against its ledger. */
const directionLawCommand = Command.make("direction-classes", openingLedger, ({ write }) =>
  Effect.flatMap(
    Effect.promise(() => import("./Locale.check.ts")),
    ({ directionSpecFor }) => Effect.flatMap(uiPackages(), (packages) => localeLaw(directionSpecFor(packages))(write))
  )
).pipe(Command.withDescription(directionRule), example({ does: "Screen layout uses logical directions" }))

/**
 * `laws words`: every `...Words` value is a table in a `.data.ts`, every `...Sentence` function in a `.rules.ts`.
 *
 * @category programs
 */
export const wordsCommand = Command.make("words", {}, () =>
  Effect.flatMap(words(), emit(WordsFinding.wordsSentence))
).pipe(
  Command.withDescription(
    "Every ...Words value is a table of constants in a .data.ts, and every ...Sentence function is in a .rules.ts"
  ),
  example({ does: "Checks that every ...Words table is in a .data.ts and every ...Sentence function in a .rules.ts" })
)

/**
 * `laws ci-partitions`: every package task CI runs is held once by the partition table, and every partition's names
 * and profile rule exist; every source file the nightly mutates is in one mutation group.
 *
 * @category programs
 */
export const ciPartitionsCommand = Command.make("ci-partitions", {}, () =>
  Effect.flatMap(ciPartitions(), emit(CiPartitionsFinding.ciPartitionsSentence))
).pipe(
  Command.withDescription(
    "Every workspace's task of the full tier, each root law, the documentation laws and every CI browser journey command on disk is held exactly once by the partition table (CiPartitions.data.ts), whole or in every set, and every workspace, law, journey and profile rule a partition names exists; and every source file the nightly mutates is in exactly one mutation group (FallowGroups.data.ts)"
  ),
  example({
    does: "Checks that the partition table holds each of CI's units of work once, and the mutation groups each source file"
  })
)

/**
 * `laws workflow-fingerprints`: every workflow file has the fingerprint the pre-push plan was reviewed against.
 *
 * @category programs
 */
export const workflowFingerprintsCommand = Command.make("workflow-fingerprints", {}, () =>
  Effect.flatMap(workflowFingerprints(), emit(WorkflowFingerprintsFinding.workflowFingerprintsSentence))
).pipe(
  Command.withDescription(
    "Every workflow file in .github/workflows has the fingerprint the pre-push plan was reviewed against (PrePushWorkflows.data.ts), and the plan names no other"
  ),
  example({ does: "Checks that the workflow files match the fingerprints the pre-push plan holds" })
)

/**
 * `laws literal-aliases`: every named set of words is a LiteralKit, never a type alias of string literals.
 *
 * @category programs
 */
export const literalAliasesCommand = Command.make("literal-aliases", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./LoopLaws.check.ts")),
    ({ literalAliases, literalAliasesSentence }) => Effect.flatMap(literalAliases, emit(literalAliasesSentence))
  )
).pipe(
  Command.withShortDescription(
    "Every named set of words is a LiteralKit, never a type alias that is a union of string literals, but in the files listed"
  ),
  Command.withDescription(
    "Every named set of words is a LiteralKit and its type, never a type alias that is a union of string literals, but in the files its ledger lists (`docs/laws.md`)"
  ),
  example({ does: "Checks that every named set of words is a LiteralKit, never a union type alias" })
)

/**
 * `laws literal-case`: every literal member and tag is PascalCase, or its call is marked with why it keeps its spelling.
 *
 * @category programs
 */
export const literalCaseCommand = Command.make("literal-case", {}, () =>
  Effect.flatMap(literalCase(), emit(LiteralCaseFinding.literalCaseSentence))
).pipe(
  Command.withShortDescription(
    "Every literal member and tag is PascalCase, or its call carries the mark literal-case with why it keeps its spelling"
  ),
  Command.withDescription(
    "Every string member of a LiteralKit, S.Literals or S.Literal, every S.tag, S.tagDefaultOmit, S.TaggedStruct, S.TaggedClass, S.TaggedError, Data.TaggedError or Data.TaggedClass tag and every S.TaggedUnion or Data.TaggedEnum key in code under apps/ and packages/, tests included, is PascalCase (an acronym as one word), or its call carries `// literal-case: <why>` on the line above it (`docs/standards/schema-first.md`, SF-12)"
  ),
  example({ does: "Checks that every literal member and tag is PascalCase or marked with why" })
)

/**
 * `laws option-identity`: where the defaults law does not read, an Option's fallback is O.getOrElse, never an identity O.match.
 *
 * @category programs
 */
export const optionIdentityCommand = Command.make("option-identity", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./LoopLaws.check.ts")),
    ({ optionIdentity, optionIdentitySentence }) => Effect.flatMap(optionIdentity, emit(optionIdentitySentence))
  )
).pipe(
  Command.withShortDescription(
    "Where the defaults law does not read, an Option with a fallback is O.getOrElse, never O.match with an identity onSome, but in the files listed"
  ),
  Command.withDescription(
    "Where the defaults law (`defaults:check`) does not read (packages/tooling, `apps/inventory/cli`; never the kit's vendored components), an Option with a fallback is O.getOrElse, never O.match with an identity onSome (one whose `onSome` gives its value back), but in the files its ledger lists (`docs/laws.md`)"
  ),
  example({ does: "Checks that an Option with a fallback is O.getOrElse, never O.match with an identity" })
)

/**
 * `laws test-asserts`: a test narrows a Result, an Exit or an Option with the assert that names the value.
 *
 * @category programs
 */
export const testAssertsCommand = Command.make("test-asserts", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./LoopLaws.check.ts")),
    ({ testAsserts, testAssertsSentence }) => Effect.flatMap(testAsserts, emit(testAssertsSentence))
  )
).pipe(
  Command.withShortDescription(
    "A test narrows a Result, an Exit or an Option with the assert that names the value, never assertTrue(X.isY(x)) or expect(X.isY(x)).toBe(true), but in the files listed"
  ),
  Command.withDescription(
    "A test narrows a Result, an Exit or an Option with the assert that names the value, never assertTrue(X.isY(x)) or expect(X.isY(x)).toBe(true), but in the files its ledger lists (`docs/laws.md`)"
  ),
  example({ does: "Checks that a test narrows a Result, an Exit or an Option with the assert that names it" })
)

/**
 * `laws test-bodies`: a test body that runs a generator is Effect.fnUntraced, never an arrow giving back Effect.gen.
 *
 * @category programs
 */
export const testBodiesCommand = Command.make("test-bodies", {}, () =>
  Effect.flatMap(
    Effect.promise(() => import("./LoopLaws.check.ts")),
    ({ testBodies, testBodiesSentence }) => Effect.flatMap(testBodies, emit(testBodiesSentence))
  )
).pipe(
  Command.withShortDescription(
    "A test body that runs a generator is Effect.fnUntraced, never an arrow giving back Effect.gen, but in the files listed"
  ),
  Command.withDescription(
    "A test body that runs a generator is Effect.fnUntraced(function* () { … }), never an arrow giving back Effect.gen(…), but in the files its ledger lists (`docs/laws.md`)"
  ),
  example({ does: "Checks that a test body that runs a generator is Effect.fnUntraced" })
)

/**
 * The `laws` group. Each law carries its reach, what another project can take of it, as the `LawReach` annotation
 * (`withReach`); the registry's test and `docs check` refuse one with none.
 *
 * **Details**
 *
 * decision: each-law-and-standard-names-its-reach-on-itself
 * decision: a-reach-is-kit-offered-to-the-kit-beep-effect-or-own
 *
 * @category programs
 */
export const lawsCommand = Command.make("laws").pipe(
  Command.withDescription("The repository's rules over its own source"),
  example({ words: "--help", does: "Lists every law" }),
  Command.withSubcommands([
    // In the order of their names: a new law goes where its name sorts, so laws built side by side never meet here.
    assertionsCommand.pipe(withReach("offered to beep-effect")),
    atomBuildsCommand.pipe(withReach("own")),
    atomNamesCommand.pipe(withReach("own")),
    authTableWritesCommand.pipe(withReach("own")),
    blockFilesCommand.pipe(withReach("offered to beep-effect")),
    boundariesCommand.pipe(withReach("offered to beep-effect")),
    causeStringCommand.pipe(withReach("offered to beep-effect")),
    ciPartitionsCommand.pipe(withReach("own")),
    clientsCommand.pipe(withReach("own")),
    clonesCommand.pipe(withReach("own")),
    collectionsCommand.pipe(withReach("offered to beep-effect")),
    commentPathsCommand.pipe(withReach("offered to beep-effect")),
    companionLinksCommand.pipe(withReach("offered to beep-effect")),
    componentNamesCommand.pipe(withReach("own")),
    configsCommand.pipe(withReach("own")),
    conflictMarkersCommand.pipe(withReach("offered to the kit")),
    cyclesCommand.pipe(withReach("offered to beep-effect")),
    decisionPointersCommand.pipe(withReach("offered to beep-effect")),
    defaultsCommand.pipe(withReach("offered to beep-effect")),
    deprecatedApisCommand.pipe(withReach("offered to beep-effect")),
    diagnosticsCommand.pipe(withReach("offered to beep-effect")),
    dieCommand.pipe(withReach("offered to beep-effect")),
    directionLawCommand.pipe(withReach("own")),
    discardedNestedEffectCommand.pipe(withReach("offered to beep-effect")),
    docAnnotationLeadsCommand.pipe(withReach("offered to beep-effect")),
    docBlocksCommand.pipe(withReach("offered to beep-effect")),
    docCategoriesCommand.pipe(withReach("offered to beep-effect")),
    docFindingsCommand.pipe(withReach("offered to beep-effect")),
    docLayoutCommand.pipe(withReach("offered to beep-effect")),
    docLedgersCommand.pipe(withReach("offered to beep-effect")),
    docLinksCommand.pipe(withReach("offered to beep-effect")),
    docOverloadsCommand.pipe(withReach("offered to beep-effect")),
    docTagsCommand.pipe(withReach("offered to beep-effect")),
    dualCommand.pipe(withReach("offered to beep-effect")),
    emptyChecksCommand.pipe(withReach("offered to beep-effect")),
    encodedCommand.pipe(withReach("offered to beep-effect")),
    eventPropsCommand.pipe(withReach("own")),
    exportsCommand.pipe(withReach("offered to beep-effect")),
    fallowProjectsCommand.pipe(withReach("own")),
    fastRefreshCommand.pipe(withReach("offered to the kit")),
    fnReturnCommand.pipe(withReach("offered to beep-effect")),
    formatCommand.pipe(withReach("kit")),
    formatHookCommand.pipe(withReach("offered to the kit")),
    generatedCommand.pipe(withReach("offered to beep-effect")),
    hazardsCommand.pipe(withReach("offered to beep-effect")),
    identityCommand.pipe(withReach("offered to beep-effect")),
    importsCommand.pipe(withReach("offered to beep-effect")),
    internalsCommand.pipe(withReach("offered to beep-effect")),
    keysCommand.pipe(withReach("offered to the kit")),
    lateChecksCommand.pipe(withReach("own")),
    lawInputsCommand.pipe(withReach("own")),
    literalAliasesCommand.pipe(withReach("offered to beep-effect")),
    literalCaseCommand.pipe(withReach("offered to beep-effect")),
    formatLawCommand.pipe(withReach("own")),
    loggersCommand.pipe(withReach("offered to beep-effect")),
    loggingPrivacyCommand.pipe(withReach("offered to beep-effect")),
    lowerCommand.pipe(withReach("own")),
    metricsCommand.pipe(withReach("offered to beep-effect")),
    misusedSpreadCommand.pipe(withReach("offered to beep-effect")),
    modelInputsCommand.pipe(withReach("own")),
    moduleFoldersCommand.pipe(withReach("offered to beep-effect")),
    moduleHeadersCommand.pipe(withReach("offered to beep-effect")),
    nativeArraysCommand.pipe(withReach("offered to beep-effect")),
    ontologyTermsCommand.pipe(withReach("own")),
    opaqueStructsCommand.pipe(withReach("offered to beep-effect")),
    optionIdentityCommand.pipe(withReach("offered to beep-effect")),
    orDieCommand.pipe(withReach("offered to beep-effect")),
    patternKeysCommand.pipe(withReach("offered to beep-effect")),
    placesCommand.pipe(withReach("own")),
    pluralLawCommand.pipe(withReach("own")),
    privatePathsCommand.pipe(withReach("offered to the kit")),
    processExitsCommand.pipe(withReach("offered to beep-effect")),
    promisesCommand.pipe(withReach("offered to beep-effect")),
    propsTypesCommand.pipe(withReach("own")),
    provenanceCommand.pipe(withReach("offered to beep-effect")),
    readonlyCommand.pipe(withReach("offered to beep-effect")),
    recordCountsCommand.pipe(withReach("offered to beep-effect")),
    refCallbacksCommand.pipe(withReach("own")),
    registryOrderCommand.pipe(withReach("own")),
    reportingCommand.pipe(withReach("offered to beep-effect")),
    runsCommand.pipe(withReach("own")),
    messageLawCommand.pipe(withReach("own")),
    schemaOperationsCommand.pipe(withReach("offered to beep-effect")),
    schemaTypesCommand.pipe(withReach("offered to beep-effect")),
    scopesCommand.pipe(withReach("offered to beep-effect")),
    screensCommand.pipe(withReach("own")),
    scriptsCommand.pipe(withReach("offered to the kit")),
    scriptsHookCommand.pipe(withReach("offered to the kit")),
    serviceShapeCommand.pipe(withReach("offered to beep-effect")),
    shapesCommand.pipe(withReach("own")),
    silencedCommand.pipe(withReach("offered to beep-effect")),
    sortImportsCommand.pipe(withReach("offered to beep-effect")),
    spanKeysCommand.pipe(withReach("offered to beep-effect")),
    squashCommand.pipe(withReach("offered to beep-effect")),
    swallowCommand.pipe(withReach("offered to beep-effect")),
    switchCommand.pipe(withReach("offered to beep-effect")),
    tagsCommand.pipe(withReach("offered to beep-effect")),
    testAssertsCommand.pipe(withReach("offered to beep-effect")),
    testBodiesCommand.pipe(withReach("offered to beep-effect")),
    testReadsCommand.pipe(withReach("own")),
    throwCommand.pipe(withReach("offered to beep-effect")),
    trackedIgnoredCommand.pipe(withReach("offered to the kit")),
    tryCommand.pipe(withReach("offered to beep-effect")),
    typeImportsCommand.pipe(withReach("offered to beep-effect")),
    typedLintCommand.pipe(withReach("offered to beep-effect")),
    uncheckedCommand.pipe(withReach("offered to beep-effect")),
    unionsCommand.pipe(withReach("offered to beep-effect")),
    unrunExamplesCommand.pipe(withReach("offered to beep-effect")),
    utf8ByteSizeCommand.pipe(withReach("own")),
    waitsCommand.pipe(withReach("offered to beep-effect")),
    wordsCommand.pipe(withReach("own")),
    workflowFingerprintsCommand.pipe(withReach("own"))
  ])
)
