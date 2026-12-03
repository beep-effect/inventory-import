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
import { CommandsRow, CommandsRows } from "../Docs/CommandsPage.schema.ts"
import { diagnosticDirective } from "../Scratch/ScratchTemplates.data.ts"
import { assertions, assertionsLedger, assertionsSentence } from "./Assertions.check.ts"
import { atomBuilds, atomBuildsSentence } from "./AtomBuilds.check.ts"
import { atomNames, atomNamesSentence } from "./AtomNames.check.ts"
import { blockFiles, blockFilesSentence } from "./BlockFiles.check.ts"
import { boundaries, boundariesSentence } from "./Boundaries.check.ts"
import { collections, collectionsSentence } from "./Collections.check.ts"
import {
  commentLedgers,
  commentPaths,
  commentPathsSentence,
  decisionPointers,
  decisionPointersSentence,
  hazards,
  hazardsSentence,
  ledgerWrittenSentence,
  provenance,
  provenanceSentence
} from "./Comments.check.ts"
import { componentNames, componentNamesSentence } from "./ComponentNames.check.ts"
import { conflictMarkers, conflictMarkersSentence } from "./ConflictMarkers.check.ts"
import { defaults, defaultsSentence, exemptions } from "./Defaults.check.ts"
import { deprecatedApis, deprecatedApisSentence } from "./DeprecatedApis.check.ts"
import { diagnostics, diagnosticsSentence } from "./Diagnostics.check.ts"
import { effectImports } from "./EffectImports.check.ts"
import { effectImportsSentence } from "./EffectImports.schema.ts"
import { EncodedRun, encodedSentence, encodedTests } from "./Encoded.check.ts"
import { eventProps, eventPropsSentence } from "./EventProps.check.ts"
import { exactExports, exportsSentence } from "./Exports.check.ts"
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
import { fallowProjects, fallowProjectsSentence } from "./FallowProjects.check.ts"
import { fastRefresh, fastRefreshSentence } from "./FastRefresh.check.ts"
import { formatHookMain } from "./FormatHook.task.ts"
import {
  emptyChecks,
  emptyChecksSentence,
  moduleHeaders,
  moduleHeadersSentence,
  nativeArrays,
  nativeArraysSentence
} from "./IdiomRules.check.ts"
import { internals } from "./Internals.check.ts"
import { InternalsRule, internalsSentence } from "./Internals.schema.ts"
import { keys, keysSentence } from "./Keys.check.ts"
import {
  literalAliases,
  literalAliasesSentence,
  optionIdentity,
  optionIdentitySentence,
  testAsserts,
  testAssertsSentence,
  testBodies,
  testBodiesSentence
} from "./LoopLaws.check.ts"
import { modelInputs, modelInputsSentence } from "./ModelInputs.check.ts"
import { moduleFolders, moduleFoldersSentence } from "./ModuleFolders.check.ts"
import { ontologyTerms, ontologyTermsSentence } from "./OntologyTerms.check.ts"
import { orDie, orDieSentence } from "./OrDie.check.ts"
import { patternKeys, patternKeysSentence } from "./PatternKeys.check.ts"
import { privatePaths, privatePathsSentence } from "./PrivatePaths.check.ts"
import { promiseSentence, promises } from "./Promises.check.ts"
import { propsTypes, propsTypesSentence } from "./PropsTypes.check.ts"
import { refCallbacks, refCallbacksSentence } from "./RefCallbacks.check.ts"
import { registryOrder, registryOrderSentence } from "./RegistryOrder.check.ts"
import { screens, screensSentence } from "./Screens.check.ts"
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
  serviceShapeSentence,
  serviceShapes
} from "./ShapeRules.check.ts"
import { dualHelpers, dualSentence, readonlyProperties, readonlySentence } from "./Shapes.check.ts"
import { silenced, silencedSentence } from "./Silenced.check.ts"
import { sweepFiles, sweepLower, sweepPlaces, sweepSentence } from "./Sweep.check.ts"
import { tags, tagsSentence } from "./Tags.check.ts"
import { throwSentence, throwStatements } from "./Throw.check.ts"
import { configsCommand, formatCommand, sortImportsCommand, typeImportsCommand } from "./ToolLaws.command.ts"
import { trackedIgnored, trackedIgnoredSentence } from "./TrackedIgnored.check.ts"
import { trySentence, tryStatements } from "./Try.check.ts"
import { unchecked, uncheckedSentence } from "./Unchecked.check.ts"
import { unions, unionsSentence } from "./Unions.check.ts"
import { waits, waitsExceptions, waitsSentence } from "./Waits.check.ts"
import { words, wordsSentence } from "./Words.check.ts"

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

/** `laws assertions`: the type-assertion ban's lists only shrink, and no comment turns its rule off. */
export const assertionsCommand = Command.make("assertions", {}, () =>
  Effect.andThen(runTool(tools.assertionsLint), Effect.flatMap(assertions(assertionsLedger), emit(assertionsSentence)))
).pipe(
  Command.withDescription(
    "No type assertion is written (oxlint, .oxlintrc.assertions.jsonc), and the ban's lists only shrink, and no comment turns its rule off"
  ),
  example({ does: "Checks that no file writes a type assertion, and that the ban's lists only shrink" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`assertions:check`",
      does: "No type assertion and no `x!`"
    })
  ])
)

/** `laws atom-builds`: every atom is built in an atoms or a runtime file and keyed with perKey, but where its ledger says. */
export const atomBuildsCommand = Command.make("atom-builds", {}, () =>
  Effect.flatMap(atomBuilds(), emit(atomBuildsSentence))
).pipe(
  Command.withDescription(
    "No atom is built outside a .atoms.ts or a .runtime.ts, and Atom.family is called only in the package that holds perKey"
  ),
  example({ does: "Checks that every atom is built in a .atoms.ts or a .runtime.ts file" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`atom-builds:check`",
      does: 'Every atom of a UI package\'s source built in a `.atoms.ts` or a `.runtime.ts`, and `Atom.family` called only in the package whose source exports `perKey` (`docs/ui.md`, "State is atoms")'
    })
  ])
)

/** `laws atom-names`: every exported name of an atoms file is named for what it is, but in the files its ledger names. */
export const atomNamesCommand = Command.make("atom-names", {}, () =>
  Effect.flatMap(atomNames(), emit(atomNamesSentence))
).pipe(
  Command.withDescription(
    "No exported name of a .atoms.ts file ends in Atom; a keyed atom ends in Of and a scoped one in Scope"
  ),
  example({ does: "Checks that no exported name of an atoms file ends in Atom" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`atom-names:check`",
      does: "Every exported name of a UI package's `.atoms.ts` named for what it is: none ending in `Atom`, a keyed atom's in `Of` and a scoped one's in `Scope` (`docs/ui.md`, \"State is atoms\")"
    })
  ])
)

/**
 * `laws block-files`: every block of a model is in the file its ending names, the reserved endings are freed, and in a
 * UI package src/internal/ holds identity.ts and nothing else, but in the files its ledger names.
 */
export const blockFilesCommand = Command.make("block-files", {}, () =>
  Effect.flatMap(blockFiles(), emit(blockFilesSentence))
).pipe(
  Command.withDescription(
    "Every block of a model is in a file of its own ending, and .command.ts and .external.ts hold only their block"
  ),
  example({ does: "Checks that every block of a model sits in the file its ending names" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`block-files:check`",
      does: "Every kind of block of a model in the file its ending names (a command with its events and rejections in `.command.ts` or in the file of the aggregate or decision that decides it, an event beside the view or stream that emits it, a rejection beside the saga that fails with it), a file with a block's ending holding only what that ending keeps, with `.command.ts` and `.external.ts` kept for a `Domain.Command` and a `Domain.ExternalSystem`, and a contract declaring no block of the library outside those two endings, and nothing in them but their block and a command's events and rejections, ports and middleware included, and in a UI package `src/internal/` holding `identity.ts` and nothing else, against its ledger; every web `.state.ts` one machine, exporting `State`, `Message`, `Intent`, `initial` and `update`, and read whole as `<Stem>State` in source and tests (its rule `state`; `docs/ui.md`); every export of a UI file one its kind's file holds, a tagged error and a type in any (its rule `holds`; `docs/architecture.md`, \"What a UI file holds\")"
    })
  ])
)

/** `laws boundaries`: every workspace imports only what its row allows and what it declares. */
export const boundariesCommand = Command.make("boundaries", {}, () =>
  Effect.flatMap(boundaries(), emit(boundariesSentence))
).pipe(
  Command.withDescription("Every workspace imports only what it declares and what its family and layer allow"),
  example({ does: "Checks that every workspace imports only what it declares and its layer allows" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`boundaries:check`",
      does: "Which package may import which"
    })
  ])
)

/**
 * `laws cause-string [file...]`: a cause is made text by `Formatter.format`, never by `String(cause)` or a template
 * (goals/failures-said). Given files it reads only those.
 */
export const causeStringCommand = Command.make("cause-string", { files }, (flags) =>
  Effect.flatMap(causeString(flags.files), emit(causeStringSentence))
).pipe(
  Command.withDescription("No String(cause) or ${cause} outside a test: a cause is made text by Formatter.format"),
  example({ does: "Checks that no code outside a test turns a cause into text by hand" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`cause-string:check`",
      does: "No cause made text by `String` outside a test (`docs/standards/errors.md`)"
    })
  ])
)

/**
 * `laws collections [file...]`: every collection is Effect's, never the native Map or Set, as a value or a type. Given
 * files it reads only those, which is how an edit is answered at once.
 */
export const collectionsCommand = Command.make("collections", { files }, (flags) =>
  Effect.flatMap(collections(flags.files), emit(collectionsSentence))
).pipe(
  Command.withDescription(
    "Every collection is HashMap, HashSet, MutableHashMap or MutableHashSet, never the native Map or Set"
  ),
  example({ does: "Checks that no file uses the native Map or Set" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`collections:check`",
      does: "No native `Map` or `Set`, as a value or as a type, in any code file"
    })
  ])
)

/**
 * `laws component-names`: a screen declares one component, named for its stem, and every component a component file
 * exports starts with its stem, but in the files its ledger names.
 */
export const componentNamesCommand = Command.make("component-names", {}, () =>
  Effect.flatMap(componentNames(), emit(componentNamesSentence))
).pipe(
  Command.withDescription(
    "A .screen.tsx declares one component named for its stem; every component a .component.tsx exports starts with its stem"
  ),
  example({ does: "Checks that every screen and component file names its components for its stem" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`component-names:check`",
      does: "Every `.screen.tsx` declaring one component, named for its stem, and every component a `.component.tsx` exports starting with its stem (`docs/standards/building-screens.md`)"
    })
  ])
)

/** `laws conflict-markers`: no line of a merge conflict in any file git would commit. */
export const conflictMarkersCommand = Command.make("conflict-markers", {}, () =>
  Effect.flatMap(conflictMarkers(), emit(conflictMarkersSentence))
).pipe(
  Command.withDescription("No line of a merge conflict is left in any file git would commit"),
  example({ does: "Checks that no line of a merge conflict is left in a tracked file" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`conflict-markers:check`",
      does: "No line of a merge conflict in any file git would commit, a Markdown code block excepted"
    })
  ])
)

/**
 * `beep-cli laws defaults [--write] [file...]`: no file holds more fallbacks, absence checks (including test guards and unwrapped optionalKey),
 * Options turned back into missing values, or clean-ups outside a schema than the baseline allows. Given files it
 * reads only those, which is how an edit is answered at once.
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
  (flags) => Effect.flatMap(defaults(flags.files, { write: flags.write, exempt: exemptions }), emit(defaultsSentence))
).pipe(
  Command.withDescription(
    "Absence, starting values and clean-ups are a schema's: no file holds more than its baseline"
  ),
  examples([
    { does: "Checks that no file holds more absence, starting values or clean-ups than its baseline" },
    { words: "--write", does: "Lowers each baseline to what the tree holds, then checks" }
  ]),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`defaults:check`",
      does: "No file holding more fallbacks (including an `O.match` whose `onSome` gives its value back, zero-argument synchronous onNone expression arrows returning numbers, empty strings, empty arrays, empty objects, null or undefined in contract/domain/host, and Result.getOrThrow or Effect.runSync member calls in src outside tests), absence checks (including Option/Result/Exit if or ternary guards in tests and unwrapped S.optionalKey in contract/domain/host), Option unwraps or clean-ups outside a schema than its baseline allows, the baseline compared with main's so its numbers only fall, unless the law itself counts more than when main's was written, which the baseline's `reads` says"
    })
  ])
)

/** `laws deprecated-apis`: no deprecated API is used, in any code file git would commit outside `.agents`. */
export const deprecatedApisCommand = Command.make("deprecated-apis", {}, () =>
  Effect.flatMap(deprecatedApis(), emit(deprecatedApisSentence))
).pipe(
  Command.withDescription("No deprecated API is used, in any code file git would commit outside .agents"),
  example({ does: "Checks that no committed code file uses a deprecated API" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`deprecated:check`",
      does: "No deprecated API used, read from every file's types (`docs/standards/deprecated-apis.md`)"
    })
  ])
)

/** `laws diagnostics`: no diagnostic directive turns a rule off, but in the files listed. */
export const diagnosticsCommand = Command.make("diagnostics", {}, () =>
  Effect.flatMap(diagnostics(), emit(diagnosticsSentence))
).pipe(
  Command.withDescription(`No ${diagnosticDirective} directive turns a rule off, in any code file git would commit`),
  example({ does: "Checks that no Effect diagnostics directive turns a rule off" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`diagnostics:check`",
      does: "No `@effect-diagnostics` comment"
    })
  ])
)

/**
 * `laws die [file...]`: a defect is a tagged error, never a text given to `Effect.die` (goals/failures-said). It
 * reads tests too. Given files it reads only those.
 */
export const dieCommand = Command.make("die", { files }, (flags) =>
  Effect.flatMap(die(flags.files), emit(dieSentence))
).pipe(
  Command.withDescription("No Effect.die of a string or a template: a defect is Invariant or a named tagged error"),
  example({ does: "Checks that no Effect.die is given a string or a template" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`die:check`",
      does: "No text given to `Effect.die`, which takes an `Invariant`"
    })
  ])
)

/** `laws dual`: every helper declared with two values or more takes the one it acts on first and is dual. */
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
  Command.withDescription(
    "Every helper takes the value it acts on first and is dual, and so is every named generator of two values or more, but where an exception is named"
  ),
  example({ does: "Checks that every helper takes its subject first and is dual, but where an exception is named" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`dual:check`",
      does: "Every helper that names the value it acts on taking it first and `dual`; every named generator of two values or more `dual` (its second ledger)"
    })
  ])
)

/**
 * `laws empty-checks [file...]`: every emptiness test is a predicate of effect/Array or effect/String (I2). Given files
 * it reads only those, which is how an edit is answered at once.
 */
export const emptyChecksCommand = Command.make("empty-checks", { files }, (flags) =>
  Effect.flatMap(emptyChecks(flags.files), emit(emptyChecksSentence))
).pipe(
  Command.withDescription(
    'Every emptiness test is a predicate of effect/Array or effect/String, never .length against zero or ""'
  ),
  example({ does: "Checks that every emptiness test is an effect/Array or effect/String predicate" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`empty-checks:check`",
      does: 'Every emptiness test an `effect/Array` or `effect/String` predicate, never `.length` against zero or a comparison with `""`'
    })
  ])
)

/** `laws encoded [--write] [--package <folder>]`: each written-out Encoded has its generated drift test (R4, R5). */
export const encodedCommand = Command.make(
  "encoded",
  {
    write: Flag.Boolean("write").pipe(
      Flag.withDescription("Write each package's drift test that is missing or stale, and remove one not needed"),
      Flag.withDefault(false)
    ),
    folder: Flag.String("package").pipe(
      Flag.withDescription(
        "Only the package in this folder, from where the command is run: packages/kernel, or . (its turbo task)"
      ),
      Flag.optional
    )
  },
  (flags) =>
    Effect.flatMap(encodedTests(EncodedRun.make({ write: flags.write, only: flags.folder })), emit(encodedSentence))
).pipe(
  Command.withDescription("Each schema's written-out Encoded is compared with its own by a generated type test"),
  examples([
    { does: "Says which drift test of a written-out Encoded is missing or stale" },
    { words: "--write --package packages/kernel", does: "Writes the kernel package's missing or stale drift tests" }
  ]),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep laws encoded`",
      does: "Each written-out `Encoded` compared with its schema's by a generated type test (`docs/standards/schema-first.md`, SF-9). `--write` writes every package's; each package's turbo task `encoded:write` runs `--write --package .` before its own type-check, tests and build"
    })
  ])
)

/** `laws event-props`: every prop named on<X> is a function, never an atom, but in the files its ledger names. */
export const eventPropsCommand = Command.make("event-props", {}, () =>
  Effect.flatMap(eventProps(), emit(eventPropsSentence))
).pipe(
  Command.withDescription("Every prop named on<X> is a function, never an atom"),
  example({ does: "Checks that every prop named on<X> is a function, never an atom" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`event-props:check`",
      does: "Every prop named `on<X>` a function, never an atom (`docs/standards/building-screens.md`)"
    })
  ])
)

/** `laws exports`: the package in the current folder has exact exports, one per component and hook. */
export const exportsCommand = Command.make("exports", {}, () =>
  Effect.flatMap(exactExports(), emit(exportsSentence))
).pipe(
  Command.withDescription("The package in this folder has exact exports, one for every component and hook"),
  example({ does: "Checks that the package in the current folder exports exactly its components and hooks" })
)

/** `laws fallow-projects`: every TypeScript project that compiles files is named for fallow's type-aware pass. */
export const fallowProjectsCommand = Command.make("fallow-projects", {}, () =>
  Effect.flatMap(fallowProjects(), emit(fallowProjectsSentence))
).pipe(
  Command.withDescription(
    "Every tsconfig git would commit that compiles files is named in typeAware.projects of .fallowrc.jsonc, and nothing else"
  ),
  example({ does: "Checks that .fallowrc.jsonc names exactly the tsconfigs that compile files" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`fallow-projects:check`",
      does: "Every tsconfig that compiles files named for fallow's type-aware pass in `.fallowrc.jsonc`, and nothing else"
    })
  ])
)

/** `laws fast-refresh`: every file of screens exports components only, but in the files its ledger names. */
export const fastRefreshCommand = Command.make("fast-refresh", {}, () =>
  Effect.flatMap(fastRefresh(), emit(fastRefreshSentence))
).pipe(
  Command.withDescription("Every file of screens exports components only, so fast refresh keeps its state"),
  example({ does: "Checks that every screen file exports components only" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`fast-refresh:check`",
      does: "Every file of screens exporting components only"
    })
  ])
)

/** `laws fn-return`: every generator is an Effect.fn and states its return type (R2). */
export const fnReturnCommand = Command.make("fn-return", {}, () =>
  Effect.flatMap(Effect.all([fnReturns, fnGens], { concurrency: 1 }), ([typed, wrapped]) =>
    emit((line: Line) => line)([...A.map(typed, fnReturnSentence), ...A.map(wrapped, fnGenSentence)])
  )
).pipe(
  Command.withDescription(
    "Every Effect.fn and Effect.fnUntraced generator states Effect.fn.Return<A, E, R>, and no function returns Effect.gen"
  ),
  example({ does: "Checks that every Effect.fn generator states its Effect.fn.Return type" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`fn-return:check`",
      does: "Every `Effect.fn` generator stating `Effect.fn.Return`"
    })
  ])
)

/**
 * `laws format-hook`: Claude Code's `PostToolUse` hook on `Edit`, `Write` and `MultiEdit`. Reads the payload from
 * standard input and formats the file it names with its checkout's oxfmt (imports.md, IM-1); never refuses.
 */
export const formatHookCommand = Command.make("format-hook", {}, () => formatHookMain()).pipe(
  Command.withDescription(
    "The edit hook after Edit, Write and MultiEdit: formats the file Claude Code's payload names with its checkout's oxfmt"
  ),
  example({
    words: "< payload.json",
    does: "Formats the file a saved Claude Code payload names, as the hook after an edit does"
  })
)

/**
 * `laws imports [--write] [files]`: every Effect import from its own path under its own name, and every path and React
 * import as `docs/standards/imports.md` writes it.
 */
export const importsCommand = Command.make("imports", { write, check, files }, (flags) =>
  Effect.flatMap(effectImports(flags.files, flags.write), emit(effectImportsSentence))
).pipe(
  Command.withDescription("Every Effect import comes from its module's own path under its one name"),
  examples([
    { does: "Checks that every Effect import comes from its module's own path under its one name" },
    { words: "--write", does: "Repairs the imports that can be repaired mechanically, then checks" }
  ]),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`imports:check`",
      does: "The Effect imports (`imports:fix` repairs code)"
    })
  ])
)

/**
 * `laws internals`: each place a workspace breaks a rule of docs/standards/internals.md. The reader of
 * goals/public-surface: it reports and refuses nothing until that goal's step 13.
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
  (flags) => Effect.flatMap(internals(flags), emit(internalsSentence))
).pipe(
  Command.withDescription(
    "Each place a workspace breaks a rule of the public-surface standard, by rule, package, file and line; a report"
  ),
  examples([
    { does: "Reports each place a workspace breaks the public-surface standard" },
    { words: "--rule barrel", does: "Reports only the breaks of the barrel rule" }
  ])
)

/** `laws keys`: no key-shaped string in any file git would commit. */
export const keysCommand = Command.make("keys", {}, () => Effect.flatMap(keys(), emit(keysSentence))).pipe(
  Command.withDescription("No key-shaped string is in any file git would commit"),
  example({ does: "Checks that no committed file holds a key-shaped string" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`keys:check`",
      does: "The key scan"
    })
  ])
)

/**
 * `laws loggers [file...]`: a `Logger.layer` outside the browser keeps the tracer's logger (goals/rich-telemetry,
 * step 1). Given files it reads only those.
 */
export const loggersCommand = Command.make("loggers", { files }, (flags) =>
  Effect.flatMap(loggers(flags.files), emit(loggersSentence))
).pipe(
  Command.withDescription(
    "No Logger.layer on the server that drops Logger.tracerLogger: a log line stays an event on its span"
  ),
  example({ does: "Checks that no server Logger.layer drops Logger.tracerLogger" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`loggers:check`",
      does: "No `Logger.layer` on the server drops the tracer's logger"
    })
  ])
)

/** `laws lower`: each swept ledger lowered to what the tree holds, never raised; the sweep deleted them all (goals/shape-rules, step 7). */
export const lowerCommand = Command.make("lower", {}, () => Effect.flatMap(sweepLower(), emit(sweepSentence))).pipe(
  Command.withDescription(
    "Lower any ledger of a dual or shape-rules law to what the tree holds; since the sweep there is none"
  ),
  example({ does: "Lowers any dual or shape-rules ledger to what the tree holds" })
)

/**
 * `laws metrics [file...]`: a metric is declared in a `.metrics.ts` file and labelled through
 * `@beep/observability/Meter`, whose labels are the allowed subset (goals/rich-telemetry, step 4). Given files it
 * reads only those.
 */
export const metricsCommand = Command.make("metrics", { files }, (flags) =>
  Effect.flatMap(metrics(flags.files), emit(metricsSentence))
).pipe(
  Command.withDescription("No metric made outside a .metrics.ts file, and none labelled past the allowed subset"),
  example({ does: "Checks that every metric is made in a .metrics.ts file with allowed labels" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`metrics:check`",
      does: "No metric is made outside a `.metrics.ts` file or labelled past the allowed subset"
    })
  ])
)

/** `laws model-inputs`: every file a model imports is in the inputs of its package's `verify` task. */
export const modelInputsCommand = Command.make("model-inputs", {}, () =>
  Effect.flatMap(modelInputs(), emit(modelInputsSentence))
).pipe(
  Command.withDescription("Every file a model reaches through its relative imports is an input of verify"),
  example({ does: "Checks that every file a model reaches is an input of its verify task" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`model-inputs:check`",
      does: "Every file a model, an Api, an aggregate or a decision reaches through its relative imports an input of each task that reads it (`verify`, the mutants, `prove`), the mutants' tasks also walking from each package's `mutants/mutants.json` and every file it names, and no relative import that names no file"
    })
  ])
)

/** `laws module-folders`: every file of a package with module folders sits in a listed module, but in the files its ledger names. */
export const moduleFoldersCommand = Command.make("module-folders", {}, () =>
  Effect.flatMap(moduleFolders(), emit(moduleFoldersSentence))
).pipe(
  Command.withDescription(
    "Every file of a package with module folders sits in a listed module, every test in test/<Module>/"
  ),
  example({ does: "Checks that every file of a package with module folders sits in a listed module" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`module-folders:check`",
      does: "Every file of a package with module folders in a module its `package.json` lists, the context's own root files excepted, and every test in `test/<Module>/` (`docs/architecture.md`)"
    })
  ])
)

/**
 * `laws module-headers [file...]`: every module opens with a JSDoc header, and every source module has one (I3).
 * Given files it reads only those, which is how an edit is answered at once.
 */
export const moduleHeadersCommand = Command.make("module-headers", { files }, (flags) =>
  Effect.flatMap(moduleHeaders(flags.files), emit(moduleHeadersSentence))
).pipe(
  Command.withDescription(
    "Every module opens with a JSDoc header closed by @packageDocumentation, and every source module has one"
  ),
  example({ does: "Checks that every module opens with a header closed by @packageDocumentation" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`module-headers:check`",
      does: "Every module opening with a JSDoc header and every source module with one"
    })
  ])
)

/**
 * `laws native-arrays [file...]`: every array method the type-check's preferEffectArray leaves alone is an
 * effect/Array call (ID-3). Given files it reads only those, which is how an edit is answered at once.
 */
export const nativeArraysCommand = Command.make("native-arrays", { files }, (flags) =>
  Effect.flatMap(nativeArrays(flags.files), emit(nativeArraysSentence))
).pipe(
  Command.withDescription(
    "Every .includes, .slice, .at, .indexOf, .lastIndexOf, .sort, .reverse, .concat and Array.from is an effect/Array call"
  ),
  example({ does: "Checks that native array methods such as .includes and .slice are effect/Array calls" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`native-arrays:check`",
      does: "Every list method the type-check's `preferEffectArray` leaves alone written with `effect/Array` (`docs/standards/idioms.md`, ID-3)"
    })
  ])
)

/** `laws provenance`: no comment carries a date, a name, a goal, a plan step or a pull request number. */
export const provenanceCommand = Command.make("provenance", {}, () =>
  Effect.flatMap(provenance(), emit(provenanceSentence))
).pipe(
  Command.withDescription(
    "No comment carries a date, a person's name, a goal's path or name, a plan step or a pull request number"
  ),
  example({ does: "Checks that no comment carries a date, a name, a goal, a plan step or a pull request number" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`provenance:check`",
      does: "No comment carrying where its rule came from (a date, a person's name, a goal's path or name, a plan step, a pull request number), but in the files its ledger lists (`docs/laws.md`)"
    })
  ])
)

/** `laws comment-paths`: no comment names a repository path. */
export const commentPathsCommand = Command.make("comment-paths", {}, () =>
  Effect.flatMap(commentPaths, emit(commentPathsSentence))
).pipe(
  Command.withDescription("No comment names a repository path: code is named in backticks or linked with {@link}"),
  example({ does: "Checks that no comment names a repository path, ours or upstream" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`comment-paths:check`",
      does: "No repository path in a comment, code named in backticks or linked with `{@link}`, but in the files its ledger lists (`docs/laws.md`)"
    })
  ])
)

/** `laws decision-pointers`: each `decision: <slug>` names a decision file whose `governs:` list names it back. */
export const decisionPointersCommand = Command.make("decision-pointers", {}, () =>
  Effect.flatMap(decisionPointers(), emit(decisionPointersSentence))
).pipe(
  Command.withDescription(
    "Each decision: <slug> line names one decision file, whose governs list names the file or declaration, and every governs entry resolves"
  ),
  example({ does: "Checks that each decision pointer names a decision whose governs list names it back" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`decision-pointers:check`",
      does: "Each `decision: <slug>` line in a comment naming one file of a `decisions/` folder whose `governs:` list names the file or its declaration, and every `governs:` entry resolving (`docs/laws.md`)"
    })
  ])
)

/** `laws hazards`: a hazard is `// hazard:` in a body and **Gotchas** on a declaration. */
export const hazardsCommand = Command.make("hazards", {}, () => Effect.flatMap(hazards, emit(hazardsSentence))).pipe(
  Command.withDescription(
    "A hazard is a line // hazard: in a function's body and the Gotchas section of a declaration's doc block"
  ),
  example({ does: "Checks that every hazard is a // hazard: line in a body or a Gotchas section" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`hazards:check`",
      does: "Every hazard a line `// hazard:` in a function's body, or the **Gotchas** section of a declaration's doc block, never another spelling (`docs/laws.md`)"
    })
  ])
)

/** `laws comment-ledgers`: the comment laws' ledgers written from the tree until main holds them; then they only fall. */
export const commentLedgersCommand = Command.make("comment-ledgers", {}, () =>
  Effect.flatMap(commentLedgers(), emit(ledgerWrittenSentence))
).pipe(
  Command.withDescription(
    "Writes each comment law's ledger from what it finds, again on each run until main holds it; one on main only falls"
  ),
  example({ does: "Writes each comment law's ledger from the tree, or leaves one main holds as it is" })
)

/** `laws or-die`: no failure is made a defect unnamed (`Effect.orDie`), but in the files its ledger names. */
export const orDieCommand = Command.make("or-die", {}, () => Effect.flatMap(orDie(), emit(orDieSentence))).pipe(
  Command.withDescription(
    "No Effect.orDie or Effect.orDieWith in source: a failure a person can meet is typed, a defect is named at its place"
  ),
  example({ does: "Checks that no source calls Effect.orDie or Effect.orDieWith" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`or-die:check`",
      does: "No failure made a defect unnamed (`Effect.orDie`, `Effect.orDieWith`) in code that is not a test: a typed failure, or `Effect.die` with an `Invariant` (`docs/standards/errors.md`)"
    })
  ])
)

/** `laws ontology-terms`: the vocabulary's marks are typed helpers' and only the ontology package loads its value. */
export const ontologyTermsCommand = Command.make("ontology-terms", {}, () =>
  Effect.flatMap(ontologyTerms(), emit(ontologyTermsSentence))
).pipe(
  Command.withDescription(
    "Every mark on a record is a typed helper's, where a gate reads it, and only the ontology package loads the vocabulary"
  ),
  example({ does: "Checks that every mark on a record goes through a typed helper" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`ontology-terms:check`",
      does: "Every mark on a record made by the vocabulary's typed helpers where a gate reads it, and only the ontology package loading the vocabulary"
    })
  ])
)

/** `laws opaque-structs`: every named struct schema is an S.Opaque class (R6). */
export const opaqueStructsCommand = Command.make("opaque-structs", {}, () =>
  Effect.flatMap(opaqueStructs, emit(opaqueStructsSentence))
).pipe(
  Command.withDescription("Every named struct schema is an S.Opaque class"),
  example({ does: "Checks that every named struct schema is an S.Opaque class" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`opaque-structs:check`",
      does: "No named struct schema"
    })
  ])
)

/** `laws pattern-keys`: a UI package exports one pattern key for each kind it opens, but the exact keys its ledger lists. */
export const patternKeysCommand = Command.make("pattern-keys", {}, () =>
  Effect.flatMap(patternKeys(), emit(patternKeysSentence))
).pipe(
  Command.withDescription(
    "Every export key of a UI package is the pattern key of a kind its layer opens, or a named exception"
  ),
  example({ does: "Checks that every export key of a UI package is a pattern key or a named exception" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`pattern-keys:check`",
      does: "Every export key of a UI package the pattern key of a kind its layer opens, or a named exception"
    })
  ])
)

/** `laws places <path>`: every place under a path that breaks the dual or a shape-rules law, excepted files included. */
export const placesCommand = Command.make(
  "places",
  {
    path: Argument.String("path").pipe(Argument.withDescription("A path from the root: a package's folder or a file"))
  },
  (flags) => Effect.flatMap(sweepPlaces(flags.path), emit(sweepSentence))
).pipe(
  Command.withDescription("Every place under a path that breaks the dual or a shape-rules law, excepted or not"),
  example({
    words: "packages/tooling/tool/cli",
    does: "Lists every place in the repository CLI's package that breaks the dual or a shape-rules law"
  })
)

/** `laws private-paths`: no home path or private folder named in the scratchpad. */
export const privatePathsCommand = Command.make("private-paths", {}, () =>
  Effect.flatMap(privatePaths(), emit(privatePathsSentence))
).pipe(
  Command.withDescription("No home path or private folder is named in any file of the scratchpad"),
  example({ does: "Checks that no file of the scratchpad names a home path or a private folder" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`private-paths:check`",
      does: "No home path or private folder in the scratchpad"
    })
  ])
)

/** `laws promises`: no Promise is written, but in what its three lists name. */
export const promisesCommand = Command.make("promises", {}, () =>
  Effect.flatMap(promises(), emit(promiseSentence))
).pipe(
  Command.withDescription(
    "No Promise is written: no async, await, new Promise, Promise.*, Promise type or .then chain"
  ),
  example({ does: "Checks that no code writes a Promise, async, await or a .then chain" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`promises:check`",
      does: "No Promise"
    })
  ])
)

/** `laws props-types`: every exported component takes <Component>Props declared in its file, but in the files listed. */
export const propsTypesCommand = Command.make("props-types", {}, () =>
  Effect.flatMap(propsTypes(), emit(propsTypesSentence))
).pipe(
  Command.withDescription(
    "Every exported component takes its props as <Component>Props, a type declared in its own file"
  ),
  example({ does: "Checks that every exported component takes its props as a <Component>Props type" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`props-types:check`",
      does: "Every exported component taking its props as `<Component>Props` declared in its file (`docs/standards/building-screens.md`)"
    })
  ])
)

/** `laws readonly`: every property of an object type or an interface is readonly. */
export const readonlyCommand = Command.make("readonly", {}, () =>
  Effect.flatMap(readonlyProperties, emit(readonlySentence))
).pipe(
  Command.withDescription("Every property of an object type or an interface is readonly, but in the files listed"),
  example({ does: "Checks that every property of an object type or an interface is readonly" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`readonly:check`",
      does: "Every property `readonly`"
    })
  ])
)

/** `laws ref-callbacks`: every ref is a DOM ref or a callback that stays the same across draws. */
export const refCallbacksCommand = Command.make("ref-callbacks", {}, () =>
  Effect.flatMap(refCallbacks(), emit(refCallbacksSentence))
).pipe(
  Command.withDescription("Every ref is a DOM ref or a callback that stays the same across draws"),
  example({ does: "Checks that every ref is a DOM ref or a callback that stays the same" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`refs:check`",
      does: "Every `ref` a DOM ref or a callback that stays the same across draws"
    })
  ])
)

/** `laws registry-order`: the root's scripts and turbo.json's tasks are in name order. */
export const registryOrderCommand = Command.make("registry-order", {}, () =>
  Effect.flatMap(registryOrder(), emit(registryOrderSentence))
).pipe(
  Command.withDescription("The root's package.json scripts and turbo.json's tasks are in name order"),
  example({ does: "Checks that the root's scripts and turbo.json's tasks are in name order" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`registry-order:check`",
      does: "The scripts and `turbo.json` tasks of the root and of the tooling package, each in name order"
    })
  ])
)

/**
 * `laws reporting [file...]`: every error class with a 4xx status declares how it is reported, Warn for a 409 and a
 * 429 and Info for the rest (goals/failures-said). Given files it reads only those.
 */
export const reportingCommand = Command.make("reporting", { files }, (flags) =>
  Effect.flatMap(reporting(flags.files), emit(reportingSentence))
).pipe(
  Command.withDescription(
    "Every error class with a 4xx httpApiStatus declares [ErrorReporter.severity]: Warn for 409 and 429, Info else"
  ),
  example({ does: "Checks that every error class with a 4xx status declares its reporting severity" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`reporting:check`",
      does: "Every error class with a 4xx status declaring the level its refusal is logged at"
    })
  ])
)

/**
 * `laws runs [file...]`: browser code runs an Effect on the page's runtime, never through a global `Effect.run*`
 * (goals/failures-said, step 5), the reader worker's entry excepted. Given files it reads only those.
 */
export const runsCommand = Command.make("runs", { files }, (flags) =>
  Effect.flatMap(runs(flags.files), emit(runsSentence))
).pipe(
  Command.withDescription(
    "No Effect.runFork, runPromise or runSync on the default runtime in browser code: the page's runtime runs it"
  ),
  example({ does: "Checks that browser code never runs an effect on the default runtime" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`runs:check`",
      does: "No global `Effect.run*` in browser code, which runs on the page's runtime"
    })
  ])
)

/** `laws schema-types`: every exported schema exports its types under its own name (R4, R5). */
export const schemaTypesCommand = Command.make("schema-types", {}, () =>
  Effect.flatMap(schemaTypes, emit(schemaTypesSentence))
).pipe(
  Command.withDescription(
    "Every exported schema exports its types under its own name, and no code writes typeof X.Type"
  ),
  example({ does: "Checks that every exported schema exports its types under its own name" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`schema-types:check`",
      does: "Every exported schema's types under its own name and no `typeof X.Type` in use"
    })
  ])
)

/**
 * `laws scopes [file...]`: a scope opened by hand (`Scope.make` of `effect/Scope`) has, in its file, the guard that
 * closes it on every exit (goals/rich-telemetry, step 6). Given files it reads only those.
 */
export const scopesCommand = Command.make("scopes", { files }, (flags) =>
  Effect.flatMap(scopes(flags.files), emit(scopesSentence))
).pipe(
  Command.withDescription("No scope opened by hand without the guard that closes it on every exit"),
  example({ does: "Checks that every scope opened by hand is closed on every exit" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`scopes:check`",
      does: "No scope is opened by hand without the guard that closes it"
    })
  ])
)

/** `laws screens`: every package with screens is in both lists Tailwind reads class names from. */
export const screensCommand = Command.make("screens", {}, () => Effect.flatMap(screens(), emit(screensSentence))).pipe(
  Command.withDescription("Every package with screens is in both lists the stylesheet is built from"),
  example({ does: "Checks that every package with screens is in both of the stylesheet's lists" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`screens:check`",
      does: "The two stylesheet lists"
    })
  ])
)

/** `laws scripts`: every runnable thing is a command, but under the law's exceptions. */
export const scriptsCommand = Command.make("scripts", {}, () =>
  Effect.flatMap(scripts(scriptsExceptions), emit(scriptsSentence(scriptsExceptions)))
).pipe(
  Command.withDescription(
    "Every runnable thing is a command on a CLI's bin.main.ts: no script file, interpreter line in a package.json or inline script in a workflow"
  ),
  example({ does: "Checks that nothing runnable is a script file, an interpreter line or an inline workflow script" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`scripts:check`",
      does: "Every runnable thing a command on a CLI's `bin.main.ts`: no script file, interpreter line in a package.json or inline script in a workflow (`docs/standards/commands-only.md`)"
    })
  ])
)

/**
 * `laws scripts-hook`: Claude Code's `PreToolUse` hook on `Write`. Reads the payload from standard input and refuses,
 * with exit 2, a file the scripts law would count as a script file; says nothing otherwise.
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

/** `laws service-shape`: a service's shape is a named interface, and its layers name each member (R1). */
export const serviceShapeCommand = Command.make("service-shape", {}, () =>
  Effect.flatMap(serviceShapes, emit(serviceShapeSentence))
).pipe(
  Command.withDescription("Every service's shape is a named XShape interface and its layers name each member"),
  example({ does: "Checks that every service's shape is a named XShape interface" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`service-shape:check`",
      does: "Every service's shape a named `XShape` interface whose layers name each member"
    })
  ])
)

/** `laws shapes <file…>`: each file above what a dual or shape-rules law's exceptions allow, as an edit is answered. */
export const shapesCommand = Command.make("shapes", { files }, (flags) =>
  Effect.flatMap(sweepFiles(flags.files), emit(sweepSentence))
).pipe(
  Command.withDescription("Each file that breaks a dual or shape-rules law more often than its exceptions allow"),
  example({
    words: "packages/tooling/tool/cli/src/Groups.command.ts",
    does: "Says whether this file breaks a dual or shape-rules law more often than its exceptions allow"
  })
)

/**
 * `laws span-keys [file...]`: a span attribute is written through `@beep/observability/Span`, whose keys are the
 * registry's (goals/rich-telemetry, step 2). Given files it reads only those.
 */
export const spanKeysCommand = Command.make("span-keys", { files }, (flags) =>
  Effect.flatMap(spanKeys(flags.files), emit(spanKeysSentence))
).pipe(
  Command.withDescription("No span attribute written by hand: the span helpers take the registry's keys alone"),
  example({ does: "Checks that every span attribute is written with the registry's keys" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`span-keys:check`",
      does: "No span attribute is written by hand, past the registry's keys"
    })
  ])
)

/**
 * `laws squash [file...]`: a cause reaches words whole, never through `Cause.squash` (goals/failures-said). Given
 * files it reads only those, which is how an edit is answered at once.
 */
export const squashCommand = Command.make("squash", { files }, (flags) =>
  Effect.flatMap(squash(flags.files), emit(squashSentence))
).pipe(
  Command.withDescription("No Cause.squash outside a test: a cause is said through failureOf, sayCause or toastCause"),
  example({ does: "Checks that no code outside a test calls Cause.squash" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`squash:check`",
      does: "No cause squashed outside a test (`docs/standards/errors.md`)"
    })
  ])
)

/**
 * `laws swallow [file...]`: a failure dropped on purpose names its log level (goals/failures-said). Given files it
 * reads only those.
 */
export const swallowCommand = Command.make("swallow", { files }, (flags) =>
  Effect.flatMap(swallow(flags.files), emit(swallowSentence))
).pipe(
  Command.withDescription(
    "No bare Effect.ignore, Effect.ignoreCause or .catch(() => {}) outside a test: each names a log level"
  ),
  example({ does: "Checks that every failure ignored outside a test names a log level" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`swallow:check`",
      does: "No failure dropped without a log level"
    })
  ])
)

/** `laws tags`: no `_tag` is told apart or built by hand in our own code and every test, with no file excepted. */
export const tagsCommand = Command.make("tags", {}, () => Effect.flatMap(tags(), emit(tagsSentence))).pipe(
  Command.withDescription(
    "No _tag is told apart or built by hand in our own code and every test, with no file excepted"
  ),
  example({ does: "Checks that no code tells a _tag apart or builds one by hand" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`tags:check`",
      does: "No `_tag` compared or built by hand in any src or test folder"
    })
  ])
)

/** `laws throw`: no `throw` statement in any code file git would commit, its doc comments' examples included. */
export const throwCommand = Command.make("throw", {}, () =>
  Effect.flatMap(throwStatements(), emit(throwSentence))
).pipe(
  Command.withDescription(
    "No throw statement is written, in any code file git would commit or its doc comments' examples"
  ),
  example({ does: "Checks that no committed code file writes a throw statement" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`throw:check`",
      does: "No throw statement, in any code file git would commit or its doc comments' examples"
    })
  ])
)

/** `laws tracked-ignored`: no tracked file is one `.gitignore` names. */
export const trackedIgnoredCommand = Command.make("tracked-ignored", {}, () =>
  Effect.flatMap(trackedIgnored(), emit(trackedIgnoredSentence))
).pipe(
  Command.withDescription("No tracked file is one .gitignore names"),
  example({ does: "Checks that no tracked file is one .gitignore names" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`tracked-ignored:check`",
      does: "No tracked file is one `.gitignore` names (`git ls-files -ci --exclude-standard` prints nothing): a generated file stays out of git, so two lanes that each write it never meet there"
    })
  ])
)

/** `laws try`: no `try` statement in any code file git would commit, its doc comments' examples included. */
export const tryCommand = Command.make("try", {}, () => Effect.flatMap(tryStatements(), emit(trySentence))).pipe(
  Command.withDescription(
    "No try statement is written, in any code file git would commit or its doc comments' examples"
  ),
  example({ does: "Checks that no committed code file writes a try statement" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`try:check`",
      does: "No try statement, in any code file git would commit or its doc comments' examples"
    })
  ])
)

/** `laws silenced`: no comment turns a linter's or the compiler's check off in code of ours. */
export const silencedCommand = Command.make("silenced", {}, () =>
  Effect.flatMap(silenced(), emit(silencedSentence))
).pipe(
  Command.withDescription(
    "No comment turns a check off (a linter's disable directive, @ts-ignore, @ts-nocheck) under apps/ and packages/, but the copied components"
  ),
  example({ does: "Checks that no comment turns a check off under apps/ and packages/" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`silenced:check`",
      does: "No comment turns a linter's or the compiler's check off in `apps/` and `packages/`, tests included; the one exception is the components copied into `@inventory/ui` (`docs/laws.md`)"
    })
  ])
)

/** `laws unchecked`: no constructor's checks are turned off outside a schema's decode, but in the files its ledger names. */
export const uncheckedCommand = Command.make("unchecked", {}, () =>
  Effect.flatMap(unchecked(), emit(uncheckedSentence))
).pipe(
  Command.withDescription(
    "No disableChecks outside a schema's decode in source: a value typed as a schema's class is decoded or proved"
  ),
  example({ does: "Checks that no source calls disableChecks outside a schema's decode" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`unchecked:check`",
      does: "No constructor's checks turned off (`disableChecks`) outside a schema's decode, in code that is not a test (`docs/standards/schema-first.md`, SF-11)"
    })
  ])
)

/** `laws unions`: no union is told apart by hand or left open, but in the files its ledger names. */
export const unionsCommand = Command.make("unions", {}, () => Effect.flatMap(unions(), emit(unionsSentence))).pipe(
  Command.withDescription(
    "No switch, no discriminator compared by hand and no S.Union of structs without S.toTaggedUnion in source (SF-6)"
  ),
  example({ does: "Checks that no source writes a switch or compares a discriminator by hand" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`unions:check`",
      does: "No `switch`, no discriminator (`kind`, `type`, `status`, …) compared by hand with a word, and no `S.Union` of structs left without `S.toTaggedUnion`, in code that is not a test (`docs/standards/schema-first.md`, SF-6)"
    })
  ])
)

/** `laws waits`: no test waits in real time and no source reads the wall clock, but in the files its ledger names. */
export const waitsCommand = Command.make("waits", {}, () =>
  Effect.flatMap(waits(waitsExceptions), emit(waitsSentence(waitsExceptions)))
).pipe(
  Command.withDescription(
    "No Effect.sleep or setTimeout in a test and no DateTime.nowUnsafe in source: time in a test is TestClock's"
  ),
  example({ does: "Checks that no test sleeps and no source reads the clock with DateTime.nowUnsafe" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`waits:check`",
      does: 'No `Effect.sleep` or `setTimeout` in a test and no `DateTime.nowUnsafe` in source (`docs/standards/engineering.md`, "Tests")'
    })
  ])
)

/** `laws words`: every `...Words` value is a table in a `.data.ts`, every `...Sentence` function in a `.rules.ts`. */
export const wordsCommand = Command.make("words", {}, () => Effect.flatMap(words(), emit(wordsSentence))).pipe(
  Command.withDescription(
    "Every ...Words value is a table of constants in a .data.ts, and every ...Sentence function is in a .rules.ts"
  ),
  example({ does: "Checks that every ...Words table is in a .data.ts and every ...Sentence function in a .rules.ts" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`words:check`",
      does: "Every `...Words` value a table of constants in a `.data.ts` and every `...Sentence` function in a `.rules.ts`"
    })
  ])
)

/** `laws literal-aliases`: every named set of words is a LiteralKit, never a type alias of string literals. */
export const literalAliasesCommand = Command.make("literal-aliases", {}, () =>
  Effect.flatMap(literalAliases, emit(literalAliasesSentence))
).pipe(
  Command.withDescription(
    "Every named set of words is a LiteralKit, never a type alias that is a union of string literals, but in the files listed"
  ),
  example({ does: "Checks that every named set of words is a LiteralKit, never a union type alias" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`literal-aliases:check`",
      does: "A named set of words a `LiteralKit` and its type, never a type alias that is a union of string literals, but in the files its ledger lists (`docs/laws.md`)"
    })
  ])
)

/** `laws option-identity`: where the defaults law does not read, an Option's fallback is O.getOrElse, never an identity O.match. */
export const optionIdentityCommand = Command.make("option-identity", {}, () =>
  Effect.flatMap(optionIdentity, emit(optionIdentitySentence))
).pipe(
  Command.withDescription(
    "Where the defaults law does not read, an Option with a fallback is O.getOrElse, never O.match with an identity onSome, but in the files listed"
  ),
  example({ does: "Checks that an Option with a fallback is O.getOrElse, never O.match with an identity" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`option-identity:check`",
      does: "Where `defaults:check` does not read (packages/tooling, the kit's vendored folders, `apps/inventory/cli`), an `Option` with a fallback `O.getOrElse`, never `O.match` whose `onSome` gives its value back, but in the files its ledger lists (`docs/laws.md`)"
    })
  ])
)

/** `laws test-asserts`: a test narrows a Result, an Exit or an Option with the assert that names the value. */
export const testAssertsCommand = Command.make("test-asserts", {}, () =>
  Effect.flatMap(testAsserts, emit(testAssertsSentence))
).pipe(
  Command.withDescription(
    "A test narrows a Result, an Exit or an Option with the assert that names the value, never assertTrue(X.isY(x)) or expect(X.isY(x)).toBe(true), but in the files listed"
  ),
  example({ does: "Checks that a test narrows a Result, an Exit or an Option with the assert that names it" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`test-asserts:check`",
      does: "A test narrows a `Result`, an `Exit` or an `Option` with the assert that names the value, never `assertTrue(X.isY(x))` or `expect(X.isY(x)).toBe(true)`, but in the files its ledger lists (`docs/laws.md`)"
    })
  ])
)

/** `laws test-bodies`: a test body that runs a generator is Effect.fnUntraced, never an arrow giving back Effect.gen. */
export const testBodiesCommand = Command.make("test-bodies", {}, () =>
  Effect.flatMap(testBodies, emit(testBodiesSentence))
).pipe(
  Command.withDescription(
    "A test body that runs a generator is Effect.fnUntraced, never an arrow giving back Effect.gen, but in the files listed"
  ),
  example({ does: "Checks that a test body that runs a generator is Effect.fnUntraced" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`test-bodies:check`",
      does: "A test body that runs a generator `Effect.fnUntraced(function* () { … })`, never an arrow that gives back `Effect.gen(…)`, but in the files its ledger lists (`docs/laws.md`)"
    })
  ])
)

/** The `laws` group. */
export const lawsCommand = Command.make("laws").pipe(
  Command.withDescription("The repository's rules over its own source"),
  example({ words: "--help", does: "Lists every law" }),
  Command.withSubcommands([
    // In the order of their names: a new law goes where its name sorts, so laws built side by side never meet here.
    assertionsCommand,
    atomBuildsCommand,
    atomNamesCommand,
    blockFilesCommand,
    boundariesCommand,
    causeStringCommand,
    collectionsCommand,
    commentLedgersCommand,
    commentPathsCommand,
    componentNamesCommand,
    configsCommand,
    conflictMarkersCommand,
    decisionPointersCommand,
    defaultsCommand,
    deprecatedApisCommand,
    diagnosticsCommand,
    dieCommand,
    dualCommand,
    emptyChecksCommand,
    encodedCommand,
    eventPropsCommand,
    exportsCommand,
    fallowProjectsCommand,
    fastRefreshCommand,
    fnReturnCommand,
    formatCommand,
    formatHookCommand,
    hazardsCommand,
    importsCommand,
    internalsCommand,
    keysCommand,
    literalAliasesCommand,
    loggersCommand,
    lowerCommand,
    metricsCommand,
    modelInputsCommand,
    moduleFoldersCommand,
    moduleHeadersCommand,
    nativeArraysCommand,
    ontologyTermsCommand,
    opaqueStructsCommand,
    optionIdentityCommand,
    orDieCommand,
    patternKeysCommand,
    placesCommand,
    privatePathsCommand,
    promisesCommand,
    propsTypesCommand,
    provenanceCommand,
    readonlyCommand,
    refCallbacksCommand,
    registryOrderCommand,
    reportingCommand,
    runsCommand,
    schemaTypesCommand,
    scopesCommand,
    screensCommand,
    scriptsCommand,
    scriptsHookCommand,
    serviceShapeCommand,
    shapesCommand,
    silencedCommand,
    sortImportsCommand,
    spanKeysCommand,
    squashCommand,
    swallowCommand,
    tagsCommand,
    testAssertsCommand,
    testBodiesCommand,
    throwCommand,
    trackedIgnoredCommand,
    tryCommand,
    typeImportsCommand,
    uncheckedCommand,
    unionsCommand,
    waitsCommand,
    wordsCommand
  ])
)
