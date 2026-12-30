/**
 * Models declared `turbo.json` task inputs and `dependsOn` edges (`TaskSpec`) and evaluates whether a workspace
 * task transitively reads any changed path.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { globFits } from "../Laws/ModelInputs.check.ts"

/**
 * Whether a turbo input rule includes or excludes matching paths
 *
 * @see {@link TaskInputMode.Encoded} for the input alternatives `"Include"` and `"Exclude"`
 * @category models
 */
export const TaskInputMode = LiteralKit(["Include", "Exclude"]).pipe(
  $I.annotate("TaskInputMode", { description: "Whether a turbo input rule includes or excludes matching paths" })
)

export type TaskInputMode = typeof TaskInputMode.Type

export declare namespace TaskInputMode {
  /**
   * The encoded value of `TaskInputMode`, written out.
   *
   * @see {@link TaskInputMode} for the schema that distinguishes the cases `"Include"` and `"Exclude"`
   * @category models
   */
  export type Encoded = "Include" | "Exclude"
}

/**
 * The folder a turbo input glob resolves from
 *
 * @see {@link TaskInputScope.Encoded} for the input alternatives including `"Default"` and `"Package"`
 * @category models
 */
export const TaskInputScope = LiteralKit(["Default", "Package", "Root"]).pipe(
  $I.annotate("TaskInputScope", { description: "The folder a turbo input glob resolves from" })
)

export type TaskInputScope = typeof TaskInputScope.Type

export declare namespace TaskInputScope {
  /**
   * The encoded value of `TaskInputScope`, written out.
   *
   * @see {@link TaskInputScope} for the schema that distinguishes the cases including `"Default"` and `"Package"`
   * @category models
   */
  export type Encoded = "Default" | "Package" | "Root"
}

/**
 * One ordered include or exclude input rule of a turbo task definition
 *
 * @see {@link TaskInputRule.Encoded} for fields such as `mode` and `scope`
 * @category models
 */
export class TaskInputRule extends S.Opaque<TaskInputRule, { readonly brand: unique symbol }>()(
  S.Struct({
    mode: TaskInputMode,
    scope: TaskInputScope,
    glob: S.String.pipe(S.annotateKey({ description: "The glob pattern after the scope prefix, empty for Default" }))
  }).pipe(
    $I.annotate("TaskInputRule", {
      description: "One ordered include or exclude input rule of a turbo task definition"
    })
  )
) {}

export declare namespace TaskInputRule {
  /**
   * The encoded value of `TaskInputRule`, written out.
   *
   * @see {@link TaskInputRule} for the schema that checks fields such as `mode` and `scope`
   * @category models
   */
  export interface Encoded {
    readonly mode: TaskInputMode.Encoded
    readonly scope: TaskInputScope.Encoded
    readonly glob: string
  }
}

/**
 * A dependency edge declared in a turbo task's `dependsOn` array
 *
 * @see {@link TaskDep.Encoded} for the input alternatives including `Local.Encoded` and `Dependencies.Encoded`
 * @category models
 */
export const TaskDep = S.TaggedUnion({
  Local: { task: S.NonEmptyString.pipe(S.annotateKey({ description: "Task in the same workspace" })) },
  Dependencies: {
    task: S.NonEmptyString.pipe(S.annotateKey({ description: "Task in direct workspace dependencies (^task)" }))
  },
  Package: {
    workspace: S.NonEmptyString.pipe(S.annotateKey({ description: "Explicit upstream workspace package name" })),
    task: S.NonEmptyString.pipe(S.annotateKey({ description: "Task on the explicit upstream workspace" }))
  }
}).pipe($I.annotate("TaskDep", { description: "A dependency edge declared in a turbo task's `dependsOn` array" }))

export type TaskDep = typeof TaskDep.Type

export declare namespace TaskDep {
  /**
   * Narrows `TaskDep` to records whose `_tag` is `"Local"`. Read the decoded payload from `task`.
   *
   * @category models
   */
  export type Local = Extract<TaskDep, { readonly _tag: "Local" }>
  /**
   * The wire representation of the `Local` case of `TaskDep` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Local {
    /**
     * The `Local` case of `TaskDep` in its serialized form, with `task`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Local"
      readonly task: string
    }
  }
  /**
   * Narrows `TaskDep` to records whose `_tag` is `"Dependencies"`. Read the decoded payload from `task`.
   *
   * @category models
   */
  export type Dependencies = Extract<TaskDep, { readonly _tag: "Dependencies" }>
  /**
   * The wire representation of the `Dependencies` case of `TaskDep` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Dependencies {
    /**
     * The `Dependencies` case of `TaskDep` in its serialized form, with `task`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Dependencies"
      readonly task: string
    }
  }
  /**
   * Narrows `TaskDep` to records whose `_tag` is `"Package"`.
   *
   * @category models
   */
  export type Package = Extract<TaskDep, { readonly _tag: "Package" }>
  /**
   * The wire representation of the `Package` case of `TaskDep` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Package {
    /**
     * The `Package` case of `TaskDep` in its serialized form, with `workspace` and `task`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Package"
      readonly workspace: string
      readonly task: string
    }
  }
  /**
   * The encoded form accepted by the `TaskDep` schema.
   *
   * @see {@link TaskDep} for the schema that distinguishes the cases including `Local.Encoded` and `Dependencies.Encoded`
   * @category models
   */
  export type Encoded = Local.Encoded | Dependencies.Encoded | Package.Encoded
}

/**
 * Declared inputs and upstream dependencies of one turbo task definition
 *
 * @see {@link TaskSpec.Encoded} for fields such as `owner` and `task`
 * @category models
 */
export class TaskSpec extends S.Opaque<TaskSpec, { readonly brand: unique symbol }>()(
  S.Struct({
    owner: S.OptionFromNullOr(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Workspace package owning this definition, or null for root turbo.json" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    task: S.NonEmptyString.pipe(S.annotateKey({ description: "The turbo task name" })),
    extendsParent: S.Boolean.pipe(
      S.annotateKey({ description: "Whether inputs start with $TURBO_EXTENDS$ to prepend the root task inputs" })
    ),
    hasExplicitInputs: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the definition declares an inputs array" })
    ),
    inputs: S.Array(TaskInputRule).pipe(
      S.annotateKey({ description: "Ordered include and exclude input rules declared on this task" })
    ),
    hasExplicitDeps: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the definition declares a dependsOn array" })
    ),
    dependsOn: S.Array(TaskDep).pipe(S.annotateKey({ description: "Upstream task dependencies in dependsOn" }))
  }).pipe(
    $I.annotate("TaskSpec", { description: "Declared inputs and upstream dependencies of one turbo task definition" })
  )
) {}

export declare namespace TaskSpec {
  /**
   * The encoded value of `TaskSpec`, written out.
   *
   * @see {@link TaskSpec} for the schema that checks fields such as `owner` and `task`
   * @category models
   */
  export interface Encoded {
    readonly owner: string | null
    readonly task: string
    readonly extendsParent: boolean
    readonly hasExplicitInputs: boolean
    readonly inputs: ReadonlyArray<TaskInputRule.Encoded>
    readonly hasExplicitDeps: boolean
    readonly dependsOn: ReadonlyArray<TaskDep.Encoded>
  }
}

/** The package fields `workspaceTaskReached` reads to resolve relative inputs and dependency edges. */
interface WorkspaceTaskPackage {
  readonly name: string
  readonly dir: string
  readonly dependencies: ReadonlyArray<string>
}

interface ResolvedTaskSpec {
  readonly inputs: ReadonlyArray<TaskInputRule>
  readonly dependsOn: ReadonlyArray<TaskDep>
}

const nonEmptyOption = S.decodeOption(S.NonEmptyString)

const defaultRule: TaskInputRule = TaskInputRule.make({ mode: "Include", scope: "Default", glob: "" })

/**
 * Parses a raw `turbo.json` `dependsOn` string (`^task`, `pkg#task`, or `task`) into a `TaskDep`.
 *
 * @category converting
 */
export const decodeTaskDep = (raw: string): O.Option<TaskDep> => {
  if (Str.startsWith("^")(raw)) {
    return O.map(nonEmptyOption(Str.slice(1)(raw)), (task): TaskDep => TaskDep.cases.Dependencies.make({ task }))
  }
  return O.match(Str.indexOf("#")(raw), {
    onNone: () => O.map(nonEmptyOption(raw), (task): TaskDep => TaskDep.cases.Local.make({ task })),
    onSome: (at) =>
      O.map(
        O.all({
          workspace: nonEmptyOption(Str.slice(0, at)(raw)),
          task: nonEmptyOption(Str.slice(at + 1)(raw))
        }),
        ({ workspace, task }): TaskDep => TaskDep.cases.Package.make({ workspace, task })
      )
  })
}

const resolveOwnSpec = (input: {
  readonly own: TaskSpec
  readonly rootInputs: ReadonlyArray<TaskInputRule>
  readonly rootDeps: ReadonlyArray<TaskDep>
}): ResolvedTaskSpec => {
  const inputs = !input.own.hasExplicitInputs
    ? input.rootInputs
    : input.own.extendsParent
      ? [...input.rootInputs, ...input.own.inputs]
      : input.own.inputs
  const dependsOn = input.own.hasExplicitDeps ? input.own.dependsOn : input.rootDeps
  return { inputs, dependsOn }
}

/**
 * Resolves the effective ordered input rules and `dependsOn` edges for `(workspace, task)` from root and workspace
 * `TaskSpec` entries, applying `$TURBO_EXTENDS$` and default `$TURBO_DEFAULT$` fallback.
 *
 * @category getters
 */
export const resolveTaskSpecs = (input: {
  readonly workspace: string
  readonly task: string
  readonly specs: ReadonlyArray<TaskSpec>
}): ReadonlyArray<ResolvedTaskSpec> => {
  const rootSpec = A.findFirst(input.specs, (spec) => O.isNone(spec.owner) && spec.task === input.task)
  const rootInputs = O.match(rootSpec, {
    onNone: () => [defaultRule],
    onSome: (spec) => (spec.hasExplicitInputs ? spec.inputs : [defaultRule])
  })
  const rootDeps = O.match(rootSpec, {
    onNone: () => A.empty<TaskDep>(),
    onSome: (spec) => (spec.hasExplicitDeps ? spec.dependsOn : A.empty<TaskDep>())
  })
  const ownSpecs = A.filter(input.specs, (spec) => O.contains(spec.owner, input.workspace) && spec.task === input.task)
  if (!A.isReadonlyArrayNonEmpty(ownSpecs)) return [{ inputs: rootInputs, dependsOn: rootDeps }]
  return A.map(ownSpecs, (own) => resolveOwnSpec({ own, rootInputs, rootDeps }))
}

const pathInsideDir = (input: { readonly dir: string; readonly path: string }): O.Option<string> => {
  if (input.dir === ".") return O.some(input.path)
  const prefix = `${input.dir}/`
  return Str.startsWith(prefix)(input.path) ? O.some(Str.slice(prefix.length)(input.path)) : O.none()
}

/** What one rule asks of a path, its glob made an expression once for every path it is asked about. */
const ruleFits = (input: { readonly rule: TaskInputRule; readonly dir: string }): ((path: string) => boolean) => {
  const { rule, dir } = input
  const inside = (path: string) => pathInsideDir({ dir, path })
  return TaskInputScope.match(rule.scope, {
    Root: () => globFits(rule.glob),
    Default: () => (path: string) => O.isSome(inside(path)),
    Package: () => {
      const fits = globFits(rule.glob)
      return (path: string) => O.exists(inside(path), fits)
    }
  })
}

/** Whether the rules take a path: one that includes it, and none that excludes it. */
const rulesTake = (input: {
  readonly rules: ReadonlyArray<TaskInputRule>
  readonly dir: string
}): ((path: string) => boolean) => {
  const fitsOf = (rules: ReadonlyArray<TaskInputRule>) => A.map(rules, (rule) => ruleFits({ rule, dir: input.dir }))
  const included = fitsOf(A.filter(input.rules, (rule) => TaskInputMode.is.Include(rule.mode)))
  const excluded = fitsOf(A.filter(input.rules, (rule) => TaskInputMode.is.Exclude(rule.mode)))
  return (path) => A.some(included, (fits) => fits(path)) && !A.some(excluded, (fits) => fits(path))
}

/**
 * Evaluates include and exclude input rules for a file path relative to a workspace directory: matching Turborepo's
 * exclusion semantics, at least one matching `Include` rule and no matching `Exclude` rule.
 *
 * @category predicates
 */
export const matchesInputRules = (input: {
  readonly rules: ReadonlyArray<TaskInputRule>
  readonly dir: string
  readonly path: string
}): boolean => rulesTake(input)(input.path)

const directWorkspaceHit = (input: {
  readonly workspace: string
  readonly matchingPackages: ReadonlyArray<WorkspaceTaskPackage>
  readonly resolved: ReadonlyArray<ResolvedTaskSpec>
  readonly changedFiles: ReadonlyArray<string>
  readonly lockNames: ReadonlyArray<string>
}): boolean => {
  if (A.contains(input.changedFiles, "bun.lock") && A.contains(input.lockNames, input.workspace)) return true
  return A.some(input.matchingPackages, (pkg) => {
    const manifest = pkg.dir === "." ? "package.json" : `${pkg.dir}/package.json`
    if (A.contains(input.changedFiles, manifest)) return true
    return A.some(input.resolved, ({ inputs }) =>
      A.some(input.changedFiles, rulesTake({ rules: inputs, dir: pkg.dir }))
    )
  })
}

const targetsOfDep = (input: {
  readonly workspace: string
  readonly matchingPackages: ReadonlyArray<WorkspaceTaskPackage>
  readonly packageNames: HashSet.HashSet<string>
  readonly dep: TaskDep
}): ReadonlyArray<{ readonly workspace: string; readonly task: string }> =>
  TaskDep.match({
    Local: ({ task }) => [{ workspace: input.workspace, task }],
    Package: ({ workspace, task }) => [{ workspace, task }],
    Dependencies: ({ task }) =>
      A.flatMap(input.matchingPackages, (pkg) =>
        A.map(
          A.filter(pkg.dependencies, (depName) => HashSet.has(input.packageNames, depName)),
          (depWorkspace) => ({ workspace: depWorkspace, task })
        )
      )
  })(input.dep)

interface VisitContext {
  readonly changedFiles: ReadonlyArray<string>
  readonly packages: ReadonlyArray<WorkspaceTaskPackage>
  readonly packageNames: HashSet.HashSet<string>
  readonly lockNames: ReadonlyArray<string>
  readonly specs: ReadonlyArray<TaskSpec>
}

interface VisitState {
  readonly reached: boolean
  readonly visited: HashSet.HashSet<string>
}

const visitTask = (input: {
  readonly ctx: VisitContext
  readonly workspace: string
  readonly task: string
  readonly visited: HashSet.HashSet<string>
}): VisitState => {
  const key = `${input.workspace}#${input.task}`
  if (HashSet.has(input.visited, key)) return { reached: false, visited: input.visited }
  const nextVisited = HashSet.add(input.visited, key)
  const matchingPackages = A.filter(input.ctx.packages, (pkg) => pkg.name === input.workspace)
  if (!A.isReadonlyArrayNonEmpty(matchingPackages)) return { reached: true, visited: nextVisited }
  const resolved = resolveTaskSpecs({ workspace: input.workspace, task: input.task, specs: input.ctx.specs })
  if (
    directWorkspaceHit({
      workspace: input.workspace,
      matchingPackages,
      resolved,
      changedFiles: input.ctx.changedFiles,
      lockNames: input.ctx.lockNames
    })
  ) {
    return { reached: true, visited: nextVisited }
  }
  const nextTargets = A.flatMap(resolved, ({ dependsOn }) =>
    A.flatMap(dependsOn, (dep) =>
      targetsOfDep({
        workspace: input.workspace,
        matchingPackages,
        packageNames: input.ctx.packageNames,
        dep
      })
    )
  )
  const initial: VisitState = { reached: false, visited: nextVisited }
  return A.reduce(nextTargets, initial, (state, target) =>
    state.reached
      ? state
      : visitTask({
          ctx: input.ctx,
          workspace: target.workspace,
          task: target.task,
          visited: state.visited
        })
  )
}

/**
 * True when `(workspace, task)` or any upstream task in its transitive `dependsOn` closure reads at least one file in
 * `changedFiles` (or touches a changed workspace manifest or resolved lockfile package). Unknown workspaces fail safe
 * and return `true`.
 *
 * @category predicates
 */
export const workspaceTaskReached = (input: {
  readonly workspace: string
  readonly task: string
  readonly changedFiles: ReadonlyArray<string>
  readonly packages: ReadonlyArray<{
    readonly name: string
    readonly dir: string
    readonly dependencies: ReadonlyArray<string>
  }>
  readonly lockNames: ReadonlyArray<string>
  readonly specs: ReadonlyArray<TaskSpec>
}): boolean =>
  visitTask({
    ctx: {
      changedFiles: input.changedFiles,
      packages: input.packages,
      packageNames: HashSet.fromIterable(A.map(input.packages, (pkg) => pkg.name)),
      lockNames: input.lockNames,
      specs: input.specs
    },
    workspace: input.workspace,
    task: input.task,
    visited: HashSet.empty<string>()
  }).reached

interface TaskOfWorkspace {
  readonly workspace: string
  readonly task: string
}

/** What a task and every task it waits for are asked with: every workspace, and what every `turbo.json` declares. */
interface TaskFacts extends TaskOfWorkspace {
  readonly packages: ReadonlyArray<WorkspaceTaskPackage>
  readonly specs: ReadonlyArray<TaskSpec>
}

/**
 * A task and every task it waits for, at any depth, by turbo's ids: what turbo runs, or replays, when it is asked for
 * the first alone.
 *
 * **Example** (Naming the check a type-check waits for)
 *
 * ```ts
 * import * as HashSet from "effect/HashSet"
 * import * as O from "effect/Option"
 * import { TaskDep, TaskSpec, waitedFor } from "./TaskInputs.schema.ts"
 *
 * const check = TaskSpec.make({
 *   owner: O.none(),
 *   task: "check",
 *   inputs: [],
 *   dependsOn: [TaskDep.cases.Local.make({ task: "db:check" })],
 *   hasExplicitInputs: true,
 *   hasExplicitDeps: true,
 *   extendsParent: false
 * })
 * const packages = [{ name: "@shop/app", dir: "apps/shop", dependencies: [] }]
 * const ids = waitedFor({ workspace: "@shop/app", task: "check", packages, specs: [check] })
 * HashSet.has(ids, "@shop/app#db:check") // => true
 * ```
 *
 * @category getters
 */
export const waitedFor = (input: TaskFacts): HashSet.HashSet<string> => {
  const packageNames = HashSet.fromIterable(A.map(input.packages, (pkg) => pkg.name))
  const neededBy = ({ workspace, task }: TaskOfWorkspace): ReadonlyArray<TaskOfWorkspace> => {
    const matchingPackages = A.filter(input.packages, (pkg) => pkg.name === workspace)
    return A.flatMap(resolveTaskSpecs({ workspace, task, specs: input.specs }), ({ dependsOn }) =>
      A.flatMap(dependsOn, (dep) => targetsOfDep({ workspace, matchingPackages, packageNames, dep }))
    )
  }
  const visit = (step: { readonly found: HashSet.HashSet<string>; readonly one: TaskOfWorkspace }) => {
    const id = `${step.one.workspace}#${step.one.task}`
    if (HashSet.has(step.found, id)) return step.found
    return A.reduce(neededBy(step.one), HashSet.add(step.found, id), (found, one): HashSet.HashSet<string> =>
      visit({ found, one })
    )
  }
  return visit({ found: HashSet.empty<string>(), one: input })
}

/**
 * Whether a task, or one it waits for, reads a file: `workspaceTaskReached` for one task asked of many files, its rules
 * made ready once.
 *
 * **Example** (Asking what a test reads)
 *
 * ```ts
 * import { readsFile } from "./TaskInputs.schema.ts"
 *
 * const packages = [{ name: "@shop/app", dir: "apps/shop", dependencies: [] }]
 * const reads = readsFile({ workspace: "@shop/app", task: "test", packages, specs: [] })
 * reads("apps/shop/test/Cart.test.ts") // => true
 * reads("docs/shop.md") // => false
 * ```
 *
 * @category predicates
 */
export const readsFile = (input: TaskFacts): ((file: string) => boolean) => {
  const readers = A.flatMap(A.fromIterable(waitedFor(input)), (id) => {
    const workspace = Str.replace(/#.*$/u, "")(id)
    const task = Str.slice(workspace.length + 1)(id)
    const resolved = resolveTaskSpecs({ workspace, task, specs: input.specs })
    const own = A.filter(input.packages, (pkg) => pkg.name === workspace)
    return A.flatMap(own, ({ dir }): ReadonlyArray<(file: string) => boolean> => [
      (file) => file === `${dir}/package.json`,
      ...A.map(resolved, ({ inputs }) => rulesTake({ rules: inputs, dir }))
    ])
  })
  return (file) => A.some(readers, (reads) => reads(file))
}
