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

import type { Line } from "../../Report.schema.ts"
import { emit } from "../../Report.schema.ts"
import { diagnosticDirective } from "../Scratch/ScratchTemplates.data.ts"
import { assertions, assertionsLedger, assertionsSentence } from "./Assertions.check.ts"
import { atomBuilds, atomBuildsSentence } from "./AtomBuilds.check.ts"
import { atomNames, atomNamesSentence } from "./AtomNames.check.ts"
import { blockFiles, blockFilesSentence } from "./BlockFiles.check.ts"
import { boundaries, boundariesSentence } from "./Boundaries.check.ts"
import { collections, collectionsSentence } from "./Collections.check.ts"
import { componentNames, componentNamesSentence } from "./ComponentNames.check.ts"
import { conflictMarkers, conflictMarkersSentence } from "./ConflictMarkers.check.ts"
import { defaults, defaultsSentence, exemptions } from "./Defaults.check.ts"
import { deprecatedApis, deprecatedApisSentence } from "./DeprecatedApis.check.ts"
import { diagnostics, diagnosticsSentence } from "./Diagnostics.check.ts"
import { effectImports } from "./EffectImports.check.ts"
import { effectImportsSentence } from "./EffectImports.schema.ts"
import { encodedSentence, encodedTests } from "./Encoded.check.ts"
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
import { sweepFiles, sweepLower, sweepPlaces, sweepSentence } from "./Sweep.check.ts"
import { tags, tagsSentence } from "./Tags.check.ts"
import { throwSentence, throwStatements } from "./Throw.check.ts"
import { trySentence, tryStatements } from "./Try.check.ts"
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
  Effect.flatMap(assertions(assertionsLedger), emit(assertionsSentence))
).pipe(Command.withDescription("The type-assertion ban's lists only shrink, and no comment turns its rule off"))

/** `laws atom-builds`: every atom is built in an atoms or a runtime file and keyed with perKey, but where its ledger says. */
export const atomBuildsCommand = Command.make("atom-builds", {}, () =>
  Effect.flatMap(atomBuilds(), emit(atomBuildsSentence))
).pipe(
  Command.withDescription(
    "No atom is built outside a .atoms.ts or a .runtime.ts, and Atom.family is called only in the package that holds perKey"
  )
)

/** `laws atom-names`: every exported name of an atoms file is named for what it is, but in the files its ledger names. */
export const atomNamesCommand = Command.make("atom-names", {}, () =>
  Effect.flatMap(atomNames(), emit(atomNamesSentence))
).pipe(
  Command.withDescription(
    "No exported name of a .atoms.ts file ends in Atom; a keyed atom ends in Of and a scoped one in Scope"
  )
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
  )
)

/** `laws boundaries`: every workspace imports only what its row allows and what it declares. */
export const boundariesCommand = Command.make("boundaries", {}, () =>
  Effect.flatMap(boundaries(), emit(boundariesSentence))
).pipe(Command.withDescription("Every workspace imports only what it declares and what its family and layer allow"))

/**
 * `laws cause-string [file...]`: a cause is made text by `Formatter.format`, never by `String(cause)` or a template
 * (goals/failures-said). Given files it reads only those.
 */
export const causeStringCommand = Command.make("cause-string", { files }, (flags) =>
  Effect.flatMap(causeString(flags.files), emit(causeStringSentence))
).pipe(Command.withDescription("No String(cause) or ${cause} outside a test: a cause is made text by Formatter.format"))

/**
 * `laws collections [file...]`: every collection is Effect's, never the native Map or Set, as a value or a type. Given
 * files it reads only those, which is how an edit is answered at once.
 */
export const collectionsCommand = Command.make("collections", { files }, (flags) =>
  Effect.flatMap(collections(flags.files), emit(collectionsSentence))
).pipe(
  Command.withDescription(
    "Every collection is HashMap, HashSet, MutableHashMap or MutableHashSet, never the native Map or Set"
  )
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
  )
)

/** `laws conflict-markers`: no line of a merge conflict in any file git would commit. */
export const conflictMarkersCommand = Command.make("conflict-markers", {}, () =>
  Effect.flatMap(conflictMarkers(), emit(conflictMarkersSentence))
).pipe(Command.withDescription("No line of a merge conflict is left in any file git would commit"))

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
  Command.withDescription("Absence, starting values and clean-ups are a schema's: no file holds more than its baseline")
)

/** `laws deprecated-apis`: no deprecated API is used, in any code file git would commit outside `.agents`. */
export const deprecatedApisCommand = Command.make("deprecated-apis", {}, () =>
  Effect.flatMap(deprecatedApis(), emit(deprecatedApisSentence))
).pipe(Command.withDescription("No deprecated API is used, in any code file git would commit outside .agents"))

/** `laws diagnostics`: no diagnostic directive turns a rule off, but in the files listed. */
export const diagnosticsCommand = Command.make("diagnostics", {}, () =>
  Effect.flatMap(diagnostics(), emit(diagnosticsSentence))
).pipe(
  Command.withDescription(`No ${diagnosticDirective} directive turns a rule off, in any code file git would commit`)
)

/**
 * `laws die [file...]`: a defect is a tagged error, never a text given to `Effect.die` (goals/failures-said). It
 * reads tests too. Given files it reads only those.
 */
export const dieCommand = Command.make("die", { files }, (flags) =>
  Effect.flatMap(die(flags.files), emit(dieSentence))
).pipe(
  Command.withDescription("No Effect.die of a string or a template: a defect is Invariant or a named tagged error")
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
  )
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
  )
)

/** `laws encoded [--write]`: each written-out Encoded has its generated drift test (R4, R5). */
export const encodedCommand = Command.make(
  "encoded",
  {
    write: Flag.Boolean("write").pipe(
      Flag.withDescription("Write each package's drift test that is missing or stale, and remove one not needed"),
      Flag.withDefault(false)
    )
  },
  (flags) => Effect.flatMap(encodedTests(flags.write), emit(encodedSentence))
).pipe(Command.withDescription("Each schema's written-out Encoded is compared with its own by a generated type test"))

/** `laws event-props`: every prop named on<X> is a function, never an atom, but in the files its ledger names. */
export const eventPropsCommand = Command.make("event-props", {}, () =>
  Effect.flatMap(eventProps(), emit(eventPropsSentence))
).pipe(Command.withDescription("Every prop named on<X> is a function, never an atom"))

/** `laws exports`: the package in the current folder has exact exports, one per component and hook. */
export const exportsCommand = Command.make("exports", {}, () =>
  Effect.flatMap(exactExports(), emit(exportsSentence))
).pipe(Command.withDescription("The package in this folder has exact exports, one for every component and hook"))

/** `laws fallow-projects`: every TypeScript project that compiles files is named for fallow's type-aware pass. */
export const fallowProjectsCommand = Command.make("fallow-projects", {}, () =>
  Effect.flatMap(fallowProjects(), emit(fallowProjectsSentence))
).pipe(
  Command.withDescription(
    "Every tsconfig git would commit that compiles files is named in typeAware.projects of .fallowrc.jsonc, and nothing else"
  )
)

/** `laws fast-refresh`: every file of screens exports components only, but in the files its ledger names. */
export const fastRefreshCommand = Command.make("fast-refresh", {}, () =>
  Effect.flatMap(fastRefresh(), emit(fastRefreshSentence))
).pipe(Command.withDescription("Every file of screens exports components only, so fast refresh keeps its state"))

/** `laws fn-return`: every generator is an Effect.fn and states its return type (R2). */
export const fnReturnCommand = Command.make("fn-return", {}, () =>
  Effect.flatMap(Effect.all([fnReturns, fnGens], { concurrency: 1 }), ([typed, wrapped]) =>
    emit((line: Line) => line)([...A.map(typed, fnReturnSentence), ...A.map(wrapped, fnGenSentence)])
  )
).pipe(
  Command.withDescription(
    "Every Effect.fn and Effect.fnUntraced generator states Effect.fn.Return<A, E, R>, and no function returns Effect.gen"
  )
)

/**
 * `laws format-hook`: Claude Code's `PostToolUse` hook on `Edit`, `Write` and `MultiEdit`. Reads the payload from
 * standard input and formats the file it names with its checkout's oxfmt (imports.md, IM-1); never refuses.
 */
export const formatHookCommand = Command.make("format-hook", {}, () => formatHookMain()).pipe(
  Command.withDescription(
    "The edit hook after Edit, Write and MultiEdit: formats the file Claude Code's payload names with its checkout's oxfmt"
  )
)

/**
 * `laws imports [--write] [files]`: every Effect import from its own path under its own name, and every path and React
 * import as `docs/standards/imports.md` writes it.
 */
export const importsCommand = Command.make("imports", { write, check, files }, (flags) =>
  Effect.flatMap(effectImports(flags.files, flags.write), emit(effectImportsSentence))
).pipe(Command.withDescription("Every Effect import comes from its module's own path under its one name"))

/** `laws keys`: no key-shaped string in any file git would commit. */
export const keysCommand = Command.make("keys", {}, () => Effect.flatMap(keys(), emit(keysSentence))).pipe(
  Command.withDescription("No key-shaped string is in any file git would commit")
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
  )
)

/** `laws lower`: each swept ledger lowered to what the tree holds, never raised; the sweep deleted them all (goals/shape-rules, step 7). */
export const lowerCommand = Command.make("lower", {}, () => Effect.flatMap(sweepLower(), emit(sweepSentence))).pipe(
  Command.withDescription(
    "Lower any ledger of a dual or shape-rules law to what the tree holds; since the sweep there is none"
  )
)

/**
 * `laws metrics [file...]`: a metric is declared in a `.metrics.ts` file and labelled through
 * `@beep/observability/Meter`, whose labels are the allowed subset (goals/rich-telemetry, step 4). Given files it
 * reads only those.
 */
export const metricsCommand = Command.make("metrics", { files }, (flags) =>
  Effect.flatMap(metrics(flags.files), emit(metricsSentence))
).pipe(Command.withDescription("No metric made outside a .metrics.ts file, and none labelled past the allowed subset"))

/** `laws model-inputs`: every file a model imports is in the inputs of its package's `verify` task. */
export const modelInputsCommand = Command.make("model-inputs", {}, () =>
  Effect.flatMap(modelInputs(), emit(modelInputsSentence))
).pipe(Command.withDescription("Every file a model reaches through its relative imports is an input of verify"))

/** `laws module-folders`: every file of a package with module folders sits in a listed module, but in the files its ledger names. */
export const moduleFoldersCommand = Command.make("module-folders", {}, () =>
  Effect.flatMap(moduleFolders(), emit(moduleFoldersSentence))
).pipe(
  Command.withDescription(
    "Every file of a package with module folders sits in a listed module, every test in test/<Module>/"
  )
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
  )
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
  )
)

/** `laws ontology-terms`: the vocabulary's marks are typed helpers' and only the ontology package loads its value. */
export const ontologyTermsCommand = Command.make("ontology-terms", {}, () =>
  Effect.flatMap(ontologyTerms(), emit(ontologyTermsSentence))
).pipe(
  Command.withDescription(
    "Every mark on a record is a typed helper's, where a gate reads it, and only the ontology package loads the vocabulary"
  )
)

/** `laws opaque-structs`: every named struct schema is an S.Opaque class (R6). */
export const opaqueStructsCommand = Command.make("opaque-structs", {}, () =>
  Effect.flatMap(opaqueStructs, emit(opaqueStructsSentence))
).pipe(Command.withDescription("Every named struct schema is an S.Opaque class"))

/** `laws pattern-keys`: a UI package exports one pattern key for each kind it opens, but the exact keys its ledger lists. */
export const patternKeysCommand = Command.make("pattern-keys", {}, () =>
  Effect.flatMap(patternKeys(), emit(patternKeysSentence))
).pipe(
  Command.withDescription(
    "Every export key of a UI package is the pattern key of a kind its layer opens, or a named exception"
  )
)

/** `laws places <path>`: every place under a path that breaks the dual or a shape-rules law, excepted files included. */
export const placesCommand = Command.make(
  "places",
  {
    path: Argument.String("path").pipe(Argument.withDescription("A path from the root: a package's folder or a file"))
  },
  (flags) => Effect.flatMap(sweepPlaces(flags.path), emit(sweepSentence))
).pipe(Command.withDescription("Every place under a path that breaks the dual or a shape-rules law, excepted or not"))

/** `laws private-paths`: no home path or private folder named in the scratchpad. */
export const privatePathsCommand = Command.make("private-paths", {}, () =>
  Effect.flatMap(privatePaths(), emit(privatePathsSentence))
).pipe(Command.withDescription("No home path or private folder is named in any file of the scratchpad"))

/** `laws promises`: no Promise is written, but in what its three lists name. */
export const promisesCommand = Command.make("promises", {}, () =>
  Effect.flatMap(promises(), emit(promiseSentence))
).pipe(
  Command.withDescription("No Promise is written: no async, await, new Promise, Promise.*, Promise type or .then chain")
)

/** `laws props-types`: every exported component takes <Component>Props declared in its file, but in the files listed. */
export const propsTypesCommand = Command.make("props-types", {}, () =>
  Effect.flatMap(propsTypes(), emit(propsTypesSentence))
).pipe(
  Command.withDescription(
    "Every exported component takes its props as <Component>Props, a type declared in its own file"
  )
)

/** `laws readonly`: every property of an object type or an interface is readonly. */
export const readonlyCommand = Command.make("readonly", {}, () =>
  Effect.flatMap(readonlyProperties, emit(readonlySentence))
).pipe(Command.withDescription("Every property of an object type or an interface is readonly, but in the files listed"))

/** `laws ref-callbacks`: every ref is a DOM ref or a callback that stays the same across draws. */
export const refCallbacksCommand = Command.make("ref-callbacks", {}, () =>
  Effect.flatMap(refCallbacks(), emit(refCallbacksSentence))
).pipe(Command.withDescription("Every ref is a DOM ref or a callback that stays the same across draws"))

/** `laws registry-order`: the root's scripts and turbo.json's tasks are in name order. */
export const registryOrderCommand = Command.make("registry-order", {}, () =>
  Effect.flatMap(registryOrder(), emit(registryOrderSentence))
).pipe(Command.withDescription("The root's package.json scripts and turbo.json's tasks are in name order"))

/**
 * `laws reporting [file...]`: every error class with a 4xx status declares how it is reported, Warn for a 409 and a
 * 429 and Info for the rest (goals/failures-said). Given files it reads only those.
 */
export const reportingCommand = Command.make("reporting", { files }, (flags) =>
  Effect.flatMap(reporting(flags.files), emit(reportingSentence))
).pipe(
  Command.withDescription(
    "Every error class with a 4xx httpApiStatus declares [ErrorReporter.severity]: Warn for 409 and 429, Info else"
  )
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
  )
)

/** `laws schema-types`: every exported schema exports its types under its own name (R4, R5). */
export const schemaTypesCommand = Command.make("schema-types", {}, () =>
  Effect.flatMap(schemaTypes, emit(schemaTypesSentence))
).pipe(
  Command.withDescription(
    "Every exported schema exports its types under its own name, and no code writes typeof X.Type"
  )
)

/**
 * `laws scopes [file...]`: a scope opened by hand (`Scope.make` of `effect/Scope`) has, in its file, the guard that
 * closes it on every exit (goals/rich-telemetry, step 6). Given files it reads only those.
 */
export const scopesCommand = Command.make("scopes", { files }, (flags) =>
  Effect.flatMap(scopes(flags.files), emit(scopesSentence))
).pipe(Command.withDescription("No scope opened by hand without the guard that closes it on every exit"))

/** `laws screens`: every package with screens is in both lists Tailwind reads class names from. */
export const screensCommand = Command.make("screens", {}, () => Effect.flatMap(screens(), emit(screensSentence))).pipe(
  Command.withDescription("Every package with screens is in both lists the stylesheet is built from")
)

/** `laws scripts`: every runnable thing is a command, but under the law's exceptions. */
export const scriptsCommand = Command.make("scripts", {}, () =>
  Effect.flatMap(scripts(scriptsExceptions), emit(scriptsSentence(scriptsExceptions)))
).pipe(
  Command.withDescription(
    "Every runnable thing is a command on a CLI's bin.main.ts: no script file, interpreter line in a package.json or inline script in a workflow"
  )
)

/**
 * `laws scripts-hook`: Claude Code's `PreToolUse` hook on `Write`. Reads the payload from standard input and refuses,
 * with exit 2, a file the scripts law would count as a script file; says nothing otherwise.
 */
export const scriptsHookCommand = Command.make("scripts-hook", {}, () => scriptsHookMain(scriptsExceptions)).pipe(
  Command.withDescription(
    "The edit hook on Write: reads Claude Code's payload on standard input and refuses a new script file with exit 2"
  )
)

/** `laws service-shape`: a service's shape is a named interface, and its layers name each member (R1). */
export const serviceShapeCommand = Command.make("service-shape", {}, () =>
  Effect.flatMap(serviceShapes, emit(serviceShapeSentence))
).pipe(Command.withDescription("Every service's shape is a named XShape interface and its layers name each member"))

/** `laws shapes <file…>`: each file above what a dual or shape-rules law's exceptions allow, as an edit is answered. */
export const shapesCommand = Command.make("shapes", { files }, (flags) =>
  Effect.flatMap(sweepFiles(flags.files), emit(sweepSentence))
).pipe(Command.withDescription("Each file that breaks a dual or shape-rules law more often than its exceptions allow"))

/**
 * `laws span-keys [file...]`: a span attribute is written through `@beep/observability/Span`, whose keys are the
 * registry's (goals/rich-telemetry, step 2). Given files it reads only those.
 */
export const spanKeysCommand = Command.make("span-keys", { files }, (flags) =>
  Effect.flatMap(spanKeys(flags.files), emit(spanKeysSentence))
).pipe(Command.withDescription("No span attribute written by hand: the span helpers take the registry's keys alone"))

/**
 * `laws squash [file...]`: a cause reaches words whole, never through `Cause.squash` (goals/failures-said). Given
 * files it reads only those, which is how an edit is answered at once.
 */
export const squashCommand = Command.make("squash", { files }, (flags) =>
  Effect.flatMap(squash(flags.files), emit(squashSentence))
).pipe(
  Command.withDescription("No Cause.squash outside a test: a cause is said through failureOf, sayCause or toastCause")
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
  )
)

/** `laws tags`: no `_tag` is told apart or built by hand in our own code and every test, with no file excepted. */
export const tagsCommand = Command.make("tags", {}, () => Effect.flatMap(tags(), emit(tagsSentence))).pipe(
  Command.withDescription(
    "No _tag is told apart or built by hand in our own code and every test, with no file excepted"
  )
)

/** `laws throw`: no `throw` statement in any code file git would commit, its doc comments' examples included. */
export const throwCommand = Command.make("throw", {}, () =>
  Effect.flatMap(throwStatements(), emit(throwSentence))
).pipe(
  Command.withDescription(
    "No throw statement is written, in any code file git would commit or its doc comments' examples"
  )
)

/** `laws try`: no `try` statement in any code file git would commit, its doc comments' examples included. */
export const tryCommand = Command.make("try", {}, () => Effect.flatMap(tryStatements(), emit(trySentence))).pipe(
  Command.withDescription(
    "No try statement is written, in any code file git would commit or its doc comments' examples"
  )
)

/** `laws waits`: no test waits in real time and no source reads the wall clock, but in the files its ledger names. */
export const waitsCommand = Command.make("waits", {}, () =>
  Effect.flatMap(waits(waitsExceptions), emit(waitsSentence(waitsExceptions)))
).pipe(
  Command.withDescription(
    "No Effect.sleep or setTimeout in a test and no DateTime.nowUnsafe in source: time in a test is TestClock's"
  )
)

/** `laws words`: every `...Words` value is a table in a `.data.ts`, every `...Sentence` function in a `.rules.ts`. */
export const wordsCommand = Command.make("words", {}, () => Effect.flatMap(words(), emit(wordsSentence))).pipe(
  Command.withDescription(
    "Every ...Words value is a table of constants in a .data.ts, and every ...Sentence function is in a .rules.ts"
  )
)

/** The `laws` group. */
/** `laws literal-aliases`: every named set of words is a LiteralKit, never a type alias of string literals. */
export const literalAliasesCommand = Command.make("literal-aliases", {}, () =>
  Effect.flatMap(literalAliases, emit(literalAliasesSentence))
).pipe(
  Command.withDescription(
    "Every named set of words is a LiteralKit, never a type alias that is a union of string literals, but in the files listed"
  )
)

/** `laws option-identity`: an Option with a fallback is O.getOrElse, never O.match with an identity onSome. */
export const optionIdentityCommand = Command.make("option-identity", {}, () =>
  Effect.flatMap(optionIdentity, emit(optionIdentitySentence))
).pipe(
  Command.withDescription(
    "An Option with a fallback is O.getOrElse, never O.match with an identity onSome, but in the files listed"
  )
)

/** `laws test-asserts`: a test narrows a Result, an Exit or an Option with the assert that names the value. */
export const testAssertsCommand = Command.make("test-asserts", {}, () =>
  Effect.flatMap(testAsserts, emit(testAssertsSentence))
).pipe(
  Command.withDescription(
    "A test narrows a Result, an Exit or an Option with the assert that names the value, never assertTrue(X.isY(x)) or expect(X.isY(x)).toBe(true), but in the files listed"
  )
)

/** `laws test-bodies`: a test body that runs a generator is Effect.fnUntraced, never an arrow giving back Effect.gen. */
export const testBodiesCommand = Command.make("test-bodies", {}, () =>
  Effect.flatMap(testBodies, emit(testBodiesSentence))
).pipe(
  Command.withDescription(
    "A test body that runs a generator is Effect.fnUntraced, never an arrow giving back Effect.gen, but in the files listed"
  )
)

export const lawsCommand = Command.make("laws").pipe(
  Command.withDescription("The repository's rules over its own source"),
  Command.withSubcommands([
    // In the order of their names: a new law goes where its name sorts, so laws built side by side never meet here.
    assertionsCommand,
    atomBuildsCommand,
    atomNamesCommand,
    blockFilesCommand,
    boundariesCommand,
    causeStringCommand,
    collectionsCommand,
    componentNamesCommand,
    conflictMarkersCommand,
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
    formatHookCommand,
    importsCommand,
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
    patternKeysCommand,
    placesCommand,
    privatePathsCommand,
    promisesCommand,
    propsTypesCommand,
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
    spanKeysCommand,
    squashCommand,
    swallowCommand,
    tagsCommand,
    testAssertsCommand,
    testBodiesCommand,
    throwCommand,
    tryCommand,
    waitsCommand,
    wordsCommand
  ])
)
