/**
 * The one rule that decides a turbo run's cache, pure: from the environment, the machine's enrollment, turbo's
 * arguments, the pins against the runtimes found and the token's reading, the plan of the run.
 *
 * **Details**
 *
 * In order: on CI the workflow owns the cache and nothing is added. A caller that sets the mode (`TURBO_CACHE`,
 * `--cache`, `--force`, `--no-cache`, `--remote-only`, `--remote-cache-read-only`) keeps it. The settings are the
 * checkout's environment's when it names all three of `TURBO_API`, `TURBO_TEAM` and `TURBO_TOKEN`, else the machine's
 * file's, else none. A token that cannot be read gives a local run, never a failure. Off the pins the remote cache is
 * read and nothing is published. On the pins it is read and written. The local folder is the one named, else the
 * machine's shared one.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { given, localFolderOf } from "./CacheEnrollment.schema.ts"
import type { CacheInputs } from "./TurboCache.schema.ts"
import {
  CachePlan,
  LocalFolder,
  LocalWhy,
  MachineFile,
  RemoteSettings,
  Runtime,
  RuntimePin,
  TokenReading,
  onPin
} from "./TurboCache.schema.ts"

/**
 * How much of the remote cache a caller's mode uses
 *
 * @see {@link RemoteUse.Encoded} for the input alternatives including `"None"` and `"Read"`
 * @category models
 */
export const RemoteUse = LiteralKit(["None", "Read", "Write"]).pipe(
  $I.annotate("RemoteUse", { description: "How much of the remote cache a caller's mode uses" })
)

export type RemoteUse = typeof RemoteUse.Type
export declare namespace RemoteUse {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link RemoteUse} for the schema that distinguishes the cases including `"None"` and `"Read"`
   * @category models
   */
  export type Encoded = "None" | "Read" | "Write"
}

/** The widest of several uses of the remote cache: writing, else reading, else none. */
const widest = (uses: ReadonlyArray<RemoteUse>): RemoteUse =>
  A.contains(uses, RemoteUse.Enum.Write)
    ? RemoteUse.Enum.Write
    : A.contains(uses, RemoteUse.Enum.Read)
      ? RemoteUse.Enum.Read
      : RemoteUse.Enum.None

/** How much of the remote cache one access word uses: `w` writes, `r` reads. */
const accessUse = (access: string): RemoteUse =>
  Str.includes("w")(access)
    ? RemoteUse.Enum.Write
    : Str.includes("r")(access)
      ? RemoteUse.Enum.Read
      : RemoteUse.Enum.None

/** The words before turbo's `--`: after it, every word is a task's. */
const turboOwn = (args: ReadonlyArray<string>): ReadonlyArray<string> => A.takeWhile(args, (arg) => arg !== "--")

/** Whether a word is the flag, alone or with a value. */
const isFlag =
  (flag: string) =>
  (arg: string): boolean =>
    arg === flag || Str.startsWith(`${flag}=`)(arg)

/**
 * How much of the remote cache a turbo cache mode uses, such as `local:rw,remote:r`: a `remote` part with `w` writes,
 * with `r` reads; none uses none.
 */
const modeUse = (mode: string): RemoteUse =>
  widest(
    A.flatMap(Str.split(",")(mode), (part) => {
      const [where, access = ""] = Str.split(":")(Str.trim(part))
      return where === "remote" ? [accessUse(access)] : []
    })
  )

/**
 * The caller's own words that set the cache mode, and how much of the remote cache they use; none when the caller set
 * no mode, and the runner sets it.
 *
 * **Details**
 *
 * `TURBO_CACHE` and `--cache=<mode>` (or `--cache <mode>`) are read as modes. `--no-cache` and
 * `--remote-cache-read-only` read the remote cache, `--remote-only` writes it, and `--force` alone keeps turbo's
 * default, which writes it. Where several are given the widest counts. Only the words before turbo's `--` are read.
 *
 * @category getters
 */
export const callerModeOf = (input: {
  readonly turboCache: O.Option<string>
  readonly args: ReadonlyArray<string>
}): O.Option<{ readonly words: string; readonly use: RemoteUse }> => {
  const own = turboOwn(input.args)
  const fromVariable = input.turboCache.pipe(
    given,
    O.map((mode) => ({ words: `TURBO_CACHE=${mode}`, use: modeUse(mode) }))
  )
  const fromArgs = A.flatMap(own, (arg, index) => {
    if (Str.startsWith("--cache=")(arg)) return [{ words: arg, use: modeUse(Str.slice(8)(arg)) }]
    if (arg === "--cache")
      return O.match(A.get(own, index + 1), {
        onNone: () => [{ words: arg, use: RemoteUse.Enum.Write }],
        onSome: (mode) => [{ words: `--cache ${mode}`, use: modeUse(mode) }]
      })
    if (isFlag("--no-cache")(arg) || isFlag("--remote-cache-read-only")(arg))
      return [{ words: arg, use: RemoteUse.Enum.Read }]
    if (isFlag("--remote-only")(arg)) return [{ words: arg, use: RemoteUse.Enum.Write }]
    if (isFlag("--force")(arg)) return [{ words: arg, use: RemoteUse.Enum.Write }]
    return []
  })
  const all = [...O.toArray(fromVariable), ...fromArgs]
  // `--force` beside a mode forces the run and keeps that mode: it widens nothing then.
  const modes = A.filter(all, (each) => !isFlag("--force")(each.words))
  const counted = A.isReadonlyArrayNonEmpty(modes) ? modes : all
  if (!A.isReadonlyArrayNonEmpty(all)) return O.none()
  return O.some({
    words: A.join(
      A.map(all, (each) => each.words),
      " "
    ),
    use: widest(A.map(counted, (each) => each.use))
  })
}

export type SettingsChoice = Data.TaggedEnum<{
  readonly Found: {
    readonly file: O.Option<string>
    readonly api: string
    readonly team: string
    readonly principal: O.Option<string>
    readonly token: Redacted.Redacted<string>
  }
  readonly Missing: { readonly why: LocalWhy }
}>

/**
 * Where a run's remote settings come from, before the token is read: `Found`, with the token as a value or a
 * 1Password reference still to read, or `Missing`, with why.
 *
 * @category models
 */
export const SettingsChoice = Data.taggedEnum<SettingsChoice>()

/**
 * The settings a run would use, before its token is read: the checkout's environment's when it names all three of
 * `TURBO_API`, `TURBO_TEAM` and `TURBO_TOKEN`, else the machine's file's; none, with why, otherwise.
 *
 * @category getters
 */
export const settingsOf = (input: {
  readonly environment: CacheInputs["environment"]
  readonly machine: MachineFile
}): SettingsChoice => {
  const { environment } = input
  const token = environment.token.pipe(O.filter((value) => value.pipe(Redacted.value, Str.trim, Str.isNonEmpty)))
  const api = given(environment.api)
  const team = given(environment.team)
  if (O.isSome(api) && O.isSome(team) && O.isSome(token))
    return SettingsChoice.Found({
      file: O.none(),
      api: Str.trim(api.value),
      team: Str.trim(team.value),
      principal: O.none(),
      token: token.value
    })
  return MachineFile.match(input.machine, {
    Absent: ({ file }) => SettingsChoice.Missing({ why: LocalWhy.cases.NotEnrolled.make({ file }) }),
    Malformed: ({ file, fault }) => SettingsChoice.Missing({ why: LocalWhy.cases.Malformed.make({ file, fault }) }),
    Enrolled: ({ file, enrollment }) =>
      SettingsChoice.Found({
        file: O.some(file),
        api: enrollment.api,
        team: enrollment.team,
        principal: O.some(enrollment.principal),
        token: Redacted.make(enrollment.reference)
      })
  })
}

/**
 * The 1Password reference a run's token must be read from: the settings' token when it starts `op://`; none when it
 * is a value, or there are no settings.
 *
 * @category getters
 */
export const referenceOf: (choice: SettingsChoice) => O.Option<string> = SettingsChoice.$match({
  Found: ({ token }) => token.pipe(Redacted.value, O.liftPredicate(Str.startsWith("op://"))),
  Missing: () => O.none()
})

/**
 * The local folder of a run: the one `--cache-dir` or `TURBO_CACHE_DIR` names, else the machine's shared folder,
 * else turbo's own for the checkout.
 *
 * @category getters
 */
export const runFolderOf = (input: {
  readonly environment: CacheInputs["environment"]
  readonly args: ReadonlyArray<string>
}): LocalFolder => {
  const own = turboOwn(input.args)
  const fromArgs = A.findFirst(own, (arg, index) =>
    Str.startsWith("--cache-dir=")(arg)
      ? O.some(Str.slice(12)(arg))
      : arg === "--cache-dir"
        ? A.get(own, index + 1)
        : O.none()
  )
  return O.match(fromArgs, {
    onSome: (path) => LocalFolder.cases.Named.make({ path }),
    onNone: () =>
      input.environment.turboCacheDir.pipe(
        given,
        O.match({
          onSome: (path) => LocalFolder.cases.Named.make({ path }),
          onNone: () =>
            localFolderOf({ turboCacheDir: O.none(), home: input.environment.home }).pipe(
              O.match({
                onNone: () => LocalFolder.cases.Unnamed.make({}),
                onSome: (path) => LocalFolder.cases.Shared.make({ path })
              })
            )
        })
      )
  })
}

/**
 * Why a token's reference gave no token, in words: the reading's own reason, or that nothing read it.
 *
 * @category getters
 */
export const unreadWhy: (reading: TokenReading) => string = TokenReading.match({
  NotAsked: () => "it was not read",
  Read: () => "it was not read",
  Unread: ({ why }) => why
})

/**
 * The plan of one turbo run's cache, from everything it reads.
 *
 * **Details**
 *
 * The rules, in order, are the module's. A plan that writes the remote cache is never off the pins: off them the
 * runner's mode reads only (`local:rw,remote:r`), and a caller's mode that writes is given no credentials.
 *
 * @category constructors
 */
export const cachePlanOf = (inputs: CacheInputs): CachePlan => {
  const { environment, args } = inputs
  if (environment.ci) return CachePlan.cases.Workflow.make({})
  const folder = runFolderOf({ environment, args })
  const caller = callerModeOf({ turboCache: environment.turboCache, args })
  const callerWords = O.map(caller, (mode) => mode.words)
  const local = (why: LocalWhy) => CachePlan.cases.Local.make({ why, caller: callerWords, folder })
  if (O.isSome(caller) && caller.value.use === RemoteUse.Enum.None) return local(LocalWhy.cases.CallerLocal.make({}))
  const choice = settingsOf({ environment, machine: inputs.machine })
  if (SettingsChoice.$is("Missing")(choice)) return local(choice.why)
  const token = O.isSome(referenceOf(choice))
    ? TokenReading.match(inputs.reading, {
        NotAsked: () => O.none<Redacted.Redacted<string>>(),
        Read: ({ token: read }) => O.some(read),
        Unread: () => O.none<Redacted.Redacted<string>>()
      })
    : O.some(choice.token)
  if (O.isNone(token)) return local(LocalWhy.cases.TokenUnread.make({ why: unreadWhy(inputs.reading) }))
  const settings = RemoteSettings.make({
    file: choice.file,
    api: choice.api,
    team: choice.team,
    principal: choice.principal,
    token: token.value
  })
  const drift = A.filter(inputs.pins, (pin) => !onPin(pin))
  const offPins = A.isReadonlyArrayNonEmpty(drift)
  return O.match(caller, {
    onNone: () =>
      offPins
        ? CachePlan.cases.ReadOnly.make({ settings, drift, caller: O.none(), folder })
        : CachePlan.cases.ReadWrite.make({ settings, caller: O.none(), folder }),
    onSome: (mode) =>
      mode.use === RemoteUse.Enum.Read
        ? CachePlan.cases.ReadOnly.make({ settings, drift, caller: callerWords, folder })
        : offPins
          ? local(LocalWhy.cases.CallerWritesOffPins.make({ drift }))
          : CachePlan.cases.ReadWrite.make({ settings, caller: callerWords, folder })
  })
}

/**
 * A runtime's version as `--version` or a pin file writes it, without a leading `v`: `v22.23.4\n` reads 22.23.4.
 *
 * @category converting
 */
export const versionOf = (text: string): O.Option<string> =>
  O.some(text).pipe(
    given,
    O.map((version) => Str.replace(/^v/, "")(Str.trim(version)))
  )

/**
 * Node's pin in a `.tool-versions` file: the version on its `node` (or `nodejs`) line.
 *
 * @category getters
 */
export const nodePinOf = (toolVersions: string): O.Option<string> =>
  A.findFirst(Str.split("\n")(toolVersions), (line) => {
    const [tool = "", version = ""] = A.filter(Str.split(/\s+/)(Str.trim(line)), Str.isNonEmpty)
    return tool === "node" || tool === "nodejs" ? versionOf(version) : O.none()
  })

/**
 * The runtime pins of a run, from the pin files' text and the runtimes' `--version` answers.
 *
 * @category constructors
 */
export const runtimePinsOf = (input: {
  readonly toolVersions: O.Option<string>
  readonly bunVersion: O.Option<string>
  readonly node: O.Option<string>
  readonly bun: O.Option<string>
}): ReadonlyArray<RuntimePin> => [
  RuntimePin.make({
    runtime: Runtime.Enum.Node,
    pinned: O.flatMap(input.toolVersions, nodePinOf),
    found: O.flatMap(input.node, versionOf)
  }),
  RuntimePin.make({
    runtime: Runtime.Enum.Bun,
    pinned: O.flatMap(input.bunVersion, versionOf),
    found: O.flatMap(input.bun, versionOf)
  })
]
