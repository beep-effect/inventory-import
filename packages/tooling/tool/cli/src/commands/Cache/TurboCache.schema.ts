/**
 * What decides a turbo run's cache, and what was decided, as schemas: the rule's inputs (the environment's cache
 * variables, the machine's enrollment file, the pins against the runtimes found, the token's reading) and the plan of
 * one run, with what turbo is given and the one line that says why.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { CacheEnrollment } from "./CacheEnrollment.schema.ts"

/**
 * The cache variables of the environment a run starts in
 *
 * **Details**
 *
 * Bun loads a checkout's `.env` into it, so `api`, `team` and `token` are the checkout's when its `.env` names them.
 * A blank value counts as unset.
 *
 * @see {@link CacheEnvironment.Encoded} for fields such as `ci` and `turboCache`
 * @category models
 */
export class CacheEnvironment extends S.Opaque<CacheEnvironment, { readonly brand: unique symbol }>()(
  S.Struct({
    ci: S.Boolean.pipe(S.annotateKey({ description: "Whether CI is true" })),
    turboCache: S.Option(S.String).pipe(S.annotateKey({ description: "TURBO_CACHE, turbo's cache mode" })),
    turboCacheDir: S.Option(S.String).pipe(S.annotateKey({ description: "TURBO_CACHE_DIR, turbo's local folder" })),
    api: S.Option(S.String).pipe(S.annotateKey({ description: "TURBO_API, the cache server's address" })),
    team: S.Option(S.String).pipe(S.annotateKey({ description: "TURBO_TEAM, the team on the cache server" })),
    token: S.String.pipe(
      S.Redacted,
      S.Option,
      S.annotateKey({ description: "TURBO_TOKEN: a token, or a 1Password reference to one" })
    ),
    home: S.Option(S.String).pipe(S.annotateKey({ description: "HOME" })),
    configHome: S.Option(S.String).pipe(S.annotateKey({ description: "XDG_CONFIG_HOME" }))
  }).pipe($I.annotate("CacheEnvironment", { description: "The cache variables of the environment a run starts in" }))
) {}

export declare namespace CacheEnvironment {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link CacheEnvironment} for the schema that checks input fields such as `ci` and `turboCache`
   * @category models
   */
  export interface Encoded {
    readonly ci: boolean
    readonly turboCache: O.Option<string>
    readonly turboCacheDir: O.Option<string>
    readonly api: O.Option<string>
    readonly team: O.Option<string>
    readonly token: O.Option<Redacted.Redacted<string>>
    readonly home: O.Option<string>
    readonly configHome: O.Option<string>
  }
}

/**
 * The machine's enrollment file as it was read
 *
 * **Details**
 *
 * `Absent` when there is none, or no path for one (neither `XDG_CONFIG_HOME` nor `HOME` set); `Malformed` when it
 * could not be read or decoded, with why; `Enrolled` with what it holds.
 *
 * @see {@link MachineFile.Encoded} for the input alternatives including `Absent.Encoded` and `Malformed.Encoded`
 * @category models
 */
export const MachineFile = S.TaggedUnion({
  Absent: {
    file: S.Option(S.String).pipe(S.annotateKey({ description: "Where the file was looked for" }))
  },
  Malformed: {
    file: S.String.pipe(S.annotateKey({ description: "The file" })),
    fault: S.String.pipe(S.annotateKey({ description: "What is wrong with it" }))
  },
  Enrolled: {
    file: S.String.pipe(S.annotateKey({ description: "The file" })),
    enrollment: CacheEnrollment.pipe(S.annotateKey({ description: "What it holds" }))
  }
}).pipe($I.annotate("MachineFile", { description: "The machine's enrollment file as it was read" }))

export type MachineFile = typeof MachineFile.Type
export declare namespace MachineFile {
  /**
   * The `Absent` case.
   *
   * @category models
   */
  export type Absent = Extract<MachineFile, { readonly _tag: "Absent" }>
  /**
   * The `Absent` case, encoded.
   *
   * @category models
   */
  export namespace Absent {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Absent"
      readonly file: O.Option<string>
    }
  }
  /**
   * The `Malformed` case.
   *
   * @category models
   */
  export type Malformed = Extract<MachineFile, { readonly _tag: "Malformed" }>
  /**
   * The `Malformed` case, encoded.
   *
   * @category models
   */
  export namespace Malformed {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Malformed"
      readonly file: string
      readonly fault: string
    }
  }
  /**
   * The `Enrolled` case.
   *
   * @category models
   */
  export type Enrolled = Extract<MachineFile, { readonly _tag: "Enrolled" }>
  /**
   * The `Enrolled` case, encoded.
   *
   * @category models
   */
  export namespace Enrolled {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Enrolled"
      readonly file: string
      readonly enrollment: CacheEnrollment.Encoded
    }
  }
  /**
   * The value as it is written, encoded.
   *
   * @see {@link MachineFile} for the schema that checks the `Absent.Encoded | Malformed.Encoded | Enrolled.Encoded` input
   * @category models
   */
  export type Encoded = Absent.Encoded | Malformed.Encoded | Enrolled.Encoded
}

/**
 * A runtime the tasks run on, whose version is pinned
 *
 * @see {@link Runtime.Encoded} for the input alternatives `"Node"` and `"Bun"`
 * @category models
 */
export const Runtime = LiteralKit(["Node", "Bun"]).pipe(
  $I.annotate("Runtime", { description: "A runtime the tasks run on, whose version is pinned" })
)

export type Runtime = typeof Runtime.Type
export declare namespace Runtime {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link Runtime} for the schema that checks the `"Node" | "Bun"` input
   * @category models
   */
  export type Encoded = "Node" | "Bun"
}

/**
 * One runtime's pin and the version found on PATH
 *
 * **Details**
 *
 * `pinned` is what `.tool-versions` (Node) or `.bun-version` (Bun) says, `found` what the `node` or `bun` the tasks
 * would start answers to `--version`; either is none when it could not be read.
 *
 * @see {@link RuntimePin.Encoded} for fields such as `runtime` and `pinned`
 * @category models
 */
export class RuntimePin extends S.Opaque<RuntimePin, { readonly brand: unique symbol }>()(
  S.Struct({
    runtime: Runtime.pipe(S.annotateKey({ description: "The runtime" })),
    pinned: S.Option(S.String).pipe(S.annotateKey({ description: "The version its pin file names" })),
    found: S.Option(S.String).pipe(S.annotateKey({ description: "The version on PATH" }))
  }).pipe($I.annotate("RuntimePin", { description: "One runtime's pin and the version found on PATH" }))
) {}

export declare namespace RuntimePin {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link RuntimePin} for the schema that checks input fields such as `runtime` and `pinned`
   * @category models
   */
  export interface Encoded {
    readonly runtime: Runtime.Encoded
    readonly pinned: O.Option<string>
    readonly found: O.Option<string>
  }
}

/**
 * Whether a runtime is on its pin: both versions read, and the same.
 *
 * @category predicates
 */
export const onPin = (pin: RuntimePin): boolean =>
  O.isSome(pin.pinned) && O.isSome(pin.found) && pin.pinned.value === pin.found.value

/**
 * What became of the cache token's 1Password reference
 *
 * **Details**
 *
 * `NotAsked` when no reference was read: there was no token, it was a value, or the run needed none (CI, no
 * settings). `Read` with the token; `Unread` with why (`op` missing, `op read` failed, or it answered nothing).
 *
 * @see {@link TokenReading.Encoded} for the input alternatives including `NotAsked.Encoded` and `Read.Encoded`
 * @category models
 */
export const TokenReading = S.TaggedUnion({
  NotAsked: {},
  Read: {
    token: S.Redacted(S.String).pipe(S.annotateKey({ description: "The token the reference holds" }))
  },
  Unread: {
    why: S.String.pipe(S.annotateKey({ description: "Why it could not be read" }))
  }
}).pipe($I.annotate("TokenReading", { description: "What became of the cache token's 1Password reference" }))

export type TokenReading = typeof TokenReading.Type
export declare namespace TokenReading {
  /**
   * The `NotAsked` case.
   *
   * @category models
   */
  export type NotAsked = Extract<TokenReading, { readonly _tag: "NotAsked" }>
  /**
   * The `NotAsked` case, encoded.
   *
   * @category models
   */
  export namespace NotAsked {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotAsked"
    }
  }
  /**
   * The `Read` case.
   *
   * @category models
   */
  export type Read = Extract<TokenReading, { readonly _tag: "Read" }>
  /**
   * The `Read` case, encoded.
   *
   * @category models
   */
  export namespace Read {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Read"
      readonly token: Redacted.Redacted<string>
    }
  }
  /**
   * The `Unread` case.
   *
   * @category models
   */
  export type Unread = Extract<TokenReading, { readonly _tag: "Unread" }>
  /**
   * The `Unread` case, encoded.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly why: string
    }
  }
  /**
   * The value as it is written, encoded.
   *
   * @see {@link TokenReading} for the schema that checks the `NotAsked.Encoded | Read.Encoded | Unread.Encoded` input
   * @category models
   */
  export type Encoded = NotAsked.Encoded | Read.Encoded | Unread.Encoded
}

/**
 * Everything the rule that decides a run's cache reads
 *
 * @see {@link CacheInputs.Encoded} for fields such as `environment` and `machine`
 * @see {@link CachePlan} for the cache decision produced from these inputs
 * @category models
 */
export class CacheInputs extends S.Opaque<CacheInputs, { readonly brand: unique symbol }>()(
  S.Struct({
    environment: CacheEnvironment.pipe(S.annotateKey({ description: "The environment's cache variables" })),
    machine: MachineFile.pipe(S.annotateKey({ description: "The machine's enrollment file" })),
    args: S.Array(S.String).pipe(S.annotateKey({ description: "turbo's arguments, as the caller gave them" })),
    pins: S.Array(RuntimePin).pipe(S.annotateKey({ description: "Node and Bun against their pins" })),
    reading: TokenReading.pipe(S.annotateKey({ description: "The token reference's reading" }))
  }).pipe($I.annotate("CacheInputs", { description: "Everything the rule that decides a run's cache reads" }))
) {}

export declare namespace CacheInputs {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link CacheInputs} for the schema that checks input fields such as `environment` and `machine`
   * @category models
   */
  export interface Encoded {
    readonly environment: CacheEnvironment.Encoded
    readonly machine: MachineFile.Encoded
    readonly args: ReadonlyArray<string>
    readonly pins: ReadonlyArray<RuntimePin.Encoded>
    readonly reading: TokenReading.Encoded
  }
}

/**
 * The remote cache's settings a run uses
 *
 * **Details**
 *
 * `file` is the machine's file they came from, none when the checkout's environment gave them; `principal` is the
 * enrollment's, none from an environment.
 *
 * @see {@link RemoteSettings.Encoded} for fields such as `file` and `api`
 * @category models
 */
export class RemoteSettings extends S.Opaque<RemoteSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.Option(S.String).pipe(S.annotateKey({ description: "The machine's file, or none for the environment" })),
    api: S.String.pipe(S.annotateKey({ description: "The cache server's address" })),
    team: S.String.pipe(S.annotateKey({ description: "The team" })),
    principal: S.Option(S.String).pipe(S.annotateKey({ description: "Who the token was minted for" })),
    token: S.Redacted(S.String).pipe(S.annotateKey({ description: "The token" }))
  }).pipe($I.annotate("RemoteSettings", { description: "The remote cache's settings a run uses" }))
) {}

export declare namespace RemoteSettings {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link RemoteSettings} for the schema that checks input fields such as `file` and `api`
   * @category models
   */
  export interface Encoded {
    readonly file: O.Option<string>
    readonly api: string
    readonly team: string
    readonly principal: O.Option<string>
    readonly token: Redacted.Redacted<string>
  }
}

/**
 * The local cache folder of a run
 *
 * **Details**
 *
 * `Named` when `TURBO_CACHE_DIR` or `--cache-dir` names one, which the runner leaves as it is; `Shared` for the
 * machine's `~/.cache/beep/turbo`, which the runner names with `--cache-dir`; `Unnamed` when there is no `HOME` to
 * find it from, and turbo keeps the checkout's own `.turbo/cache`.
 *
 * @see {@link LocalFolder.Encoded} for the input alternatives including `Named.Encoded` and `Shared.Encoded`
 * @category models
 */
export const LocalFolder = S.TaggedUnion({
  Named: { path: S.String.pipe(S.annotateKey({ description: "The folder as it was named" })) },
  Shared: { path: S.String.pipe(S.annotateKey({ description: "The machine's shared folder" })) },
  Unnamed: {}
}).pipe($I.annotate("LocalFolder", { description: "The local cache folder of a run" }))

export type LocalFolder = typeof LocalFolder.Type
export declare namespace LocalFolder {
  /**
   * The `Named` case.
   *
   * @category models
   */
  export type Named = Extract<LocalFolder, { readonly _tag: "Named" }>
  /**
   * The `Named` case, encoded.
   *
   * @category models
   */
  export namespace Named {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Named"
      readonly path: string
    }
  }
  /**
   * The `Shared` case.
   *
   * @category models
   */
  export type Shared = Extract<LocalFolder, { readonly _tag: "Shared" }>
  /**
   * The `Shared` case, encoded.
   *
   * @category models
   */
  export namespace Shared {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Shared"
      readonly path: string
    }
  }
  /**
   * The `Unnamed` case.
   *
   * @category models
   */
  export type Unnamed = Extract<LocalFolder, { readonly _tag: "Unnamed" }>
  /**
   * The `Unnamed` case, encoded.
   *
   * @category models
   */
  export namespace Unnamed {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unnamed"
    }
  }
  /**
   * The value as it is written, encoded.
   *
   * @see {@link LocalFolder} for the schema that checks the `Named.Encoded | Shared.Encoded | Unnamed.Encoded` input
   * @category models
   */
  export type Encoded = Named.Encoded | Shared.Encoded | Unnamed.Encoded
}

/**
 * Why a run uses only its local cache
 *
 * **Details**
 *
 * `NotEnrolled`: neither the checkout's environment nor a machine's file gives settings. `Malformed`: the machine's
 * file could not be read or decoded. `TokenUnread`: the token's reference could not be read. `CallerLocal`: the
 * caller's mode names no remote cache. `CallerWritesOffPins`: the caller's mode writes the remote cache and a runtime
 * is off its pin, so no credentials are given.
 *
 * @see {@link LocalWhy.Encoded} for the input alternatives including `NotEnrolled.Encoded` and `Malformed.Encoded`
 * @category models
 */
export const LocalWhy = S.TaggedUnion({
  NotEnrolled: {
    file: S.Option(S.String).pipe(S.annotateKey({ description: "Where the machine's file was looked for" }))
  },
  Malformed: {
    file: S.String.pipe(S.annotateKey({ description: "The machine's file" })),
    fault: S.String.pipe(S.annotateKey({ description: "What is wrong with it" }))
  },
  TokenUnread: {
    why: S.String.pipe(S.annotateKey({ description: "Why the token could not be read" }))
  },
  CallerLocal: {},
  CallerWritesOffPins: {
    drift: S.Array(RuntimePin).pipe(S.annotateKey({ description: "The runtimes off their pins" }))
  }
}).pipe($I.annotate("LocalWhy", { description: "Why a run uses only its local cache" }))

export type LocalWhy = typeof LocalWhy.Type
export declare namespace LocalWhy {
  /**
   * The `NotEnrolled` case.
   *
   * @category models
   */
  export type NotEnrolled = Extract<LocalWhy, { readonly _tag: "NotEnrolled" }>
  /**
   * The `NotEnrolled` case, encoded.
   *
   * @category models
   */
  export namespace NotEnrolled {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotEnrolled"
      readonly file: O.Option<string>
    }
  }
  /**
   * The `Malformed` case.
   *
   * @category models
   */
  export type Malformed = Extract<LocalWhy, { readonly _tag: "Malformed" }>
  /**
   * The `Malformed` case, encoded.
   *
   * @category models
   */
  export namespace Malformed {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Malformed"
      readonly file: string
      readonly fault: string
    }
  }
  /**
   * The `TokenUnread` case.
   *
   * @category models
   */
  export type TokenUnread = Extract<LocalWhy, { readonly _tag: "TokenUnread" }>
  /**
   * The `TokenUnread` case, encoded.
   *
   * @category models
   */
  export namespace TokenUnread {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TokenUnread"
      readonly why: string
    }
  }
  /**
   * The `CallerLocal` case.
   *
   * @category models
   */
  export type CallerLocal = Extract<LocalWhy, { readonly _tag: "CallerLocal" }>
  /**
   * The `CallerLocal` case, encoded.
   *
   * @category models
   */
  export namespace CallerLocal {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CallerLocal"
    }
  }
  /**
   * The `CallerWritesOffPins` case.
   *
   * @category models
   */
  export type CallerWritesOffPins = Extract<LocalWhy, { readonly _tag: "CallerWritesOffPins" }>
  /**
   * The `CallerWritesOffPins` case, encoded.
   *
   * @category models
   */
  export namespace CallerWritesOffPins {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CallerWritesOffPins"
      readonly drift: ReadonlyArray<RuntimePin.Encoded>
    }
  }
  /**
   * The value as it is written, encoded.
   *
   * @see {@link LocalWhy} for the schema that checks the possible reasons for a local decision
   * @category models
   */
  export type Encoded =
    | NotEnrolled.Encoded
    | Malformed.Encoded
    | TokenUnread.Encoded
    | CallerLocal.Encoded
    | CallerWritesOffPins.Encoded
}

/**
 * The plan of one turbo run's cache
 *
 * **Details**
 *
 * `Workflow` on CI: the workflow owns the cache, and the runner adds nothing. `ReadWrite`: the remote cache is read
 * and written. `ReadOnly`: it is read, and results stay local, because a runtime is off its pin (`drift`) or the
 * caller's mode says so. `Local`: no remote cache, with why. `caller` is the caller's own words that set the mode
 * (`TURBO_CACHE=…`, `--cache=…`, `--force`, …), in which case the runner sets no `TURBO_CACHE`; none when the runner
 * sets it.
 *
 * @see {@link CachePlan.Encoded} for the input alternatives including `Workflow.Encoded` and `ReadWrite.Encoded`
 * @category models
 */
export const CachePlan = S.TaggedUnion({
  Workflow: {},
  ReadWrite: {
    settings: RemoteSettings.pipe(S.annotateKey({ description: "The remote cache's settings" })),
    caller: S.Option(S.String).pipe(S.annotateKey({ description: "The caller's words that set the mode" })),
    folder: LocalFolder.pipe(S.annotateKey({ description: "The local folder" }))
  },
  ReadOnly: {
    settings: RemoteSettings.pipe(S.annotateKey({ description: "The remote cache's settings" })),
    drift: S.Array(RuntimePin).pipe(S.annotateKey({ description: "The runtimes off their pins" })),
    caller: S.Option(S.String).pipe(S.annotateKey({ description: "The caller's words that set the mode" })),
    folder: LocalFolder.pipe(S.annotateKey({ description: "The local folder" }))
  },
  Local: {
    why: LocalWhy.pipe(S.annotateKey({ description: "Why no remote cache" })),
    caller: S.Option(S.String).pipe(S.annotateKey({ description: "The caller's words that set the mode" })),
    folder: LocalFolder.pipe(S.annotateKey({ description: "The local folder" }))
  }
}).pipe($I.annotate("CachePlan", { description: "The plan of one turbo run's cache" }))

export type CachePlan = typeof CachePlan.Type
export declare namespace CachePlan {
  /**
   * The `Workflow` case.
   *
   * @category models
   */
  export type Workflow = Extract<CachePlan, { readonly _tag: "Workflow" }>
  /**
   * The `Workflow` case, encoded.
   *
   * @category models
   */
  export namespace Workflow {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Workflow"
    }
  }
  /**
   * The `ReadWrite` case.
   *
   * @category models
   */
  export type ReadWrite = Extract<CachePlan, { readonly _tag: "ReadWrite" }>
  /**
   * The `ReadWrite` case, encoded.
   *
   * @category models
   */
  export namespace ReadWrite {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ReadWrite"
      readonly settings: RemoteSettings.Encoded
      readonly caller: O.Option<string>
      readonly folder: LocalFolder.Encoded
    }
  }
  /**
   * The `ReadOnly` case.
   *
   * @category models
   */
  export type ReadOnly = Extract<CachePlan, { readonly _tag: "ReadOnly" }>
  /**
   * The `ReadOnly` case, encoded.
   *
   * @category models
   */
  export namespace ReadOnly {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ReadOnly"
      readonly settings: RemoteSettings.Encoded
      readonly drift: ReadonlyArray<RuntimePin.Encoded>
      readonly caller: O.Option<string>
      readonly folder: LocalFolder.Encoded
    }
  }
  /**
   * The `Local` case.
   *
   * @category models
   */
  export type Local = Extract<CachePlan, { readonly _tag: "Local" }>
  /**
   * The `Local` case, encoded.
   *
   * @category models
   */
  export namespace Local {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Local"
      readonly why: LocalWhy.Encoded
      readonly caller: O.Option<string>
      readonly folder: LocalFolder.Encoded
    }
  }
  /**
   * The value as it is written, encoded.
   *
   * @see {@link CachePlan} for the schema that distinguishes the cases including `Workflow.Encoded` and `ReadWrite.Encoded`
   * @category models
   */
  export type Encoded = Workflow.Encoded | ReadWrite.Encoded | ReadOnly.Encoded | Local.Encoded
}

/**
 * The variables the plan gives turbo, on top of the run's own environment.
 *
 * **Details**
 *
 * A remote plan gives the settings, the token as a `Redacted` value, and `TURBO_CACHE` unless the caller set the mode:
 * `local:rw,remote:rw` to read and write, `local:rw,remote:r` to read only. A local plan takes away any `TURBO_TOKEN`
 * the environment holds (`undefined` removes a variable from the child's environment) and sets `local:rw` unless the
 * caller set the mode. On CI nothing is given.
 *
 * @category converting
 */
export const planEnv: (plan: CachePlan) => R.ReadonlyRecord<string, string | Redacted.Redacted<string> | undefined> =
  CachePlan.match({
    Workflow: () => ({}),
    ReadWrite: ({ settings, caller }) => ({
      TURBO_API: settings.api,
      TURBO_TEAM: settings.team,
      TURBO_TOKEN: settings.token,
      ...(O.isNone(caller) ? { TURBO_CACHE: "local:rw,remote:rw" } : {})
    }),
    ReadOnly: ({ settings, caller }) => ({
      TURBO_API: settings.api,
      TURBO_TEAM: settings.team,
      TURBO_TOKEN: settings.token,
      ...(O.isNone(caller) ? { TURBO_CACHE: "local:rw,remote:r" } : {})
    }),
    Local: ({ caller }) => ({
      TURBO_TOKEN: undefined,
      ...(O.isNone(caller) ? { TURBO_CACHE: "local:rw" } : {})
    })
  })

/** The folder of a plan, none on CI. */
const planFolderOf: (plan: CachePlan) => O.Option<LocalFolder> = CachePlan.match({
  Workflow: () => O.none(),
  ReadWrite: ({ folder }) => O.some(folder),
  ReadOnly: ({ folder }) => O.some(folder),
  Local: ({ folder }) => O.some(folder)
})

/**
 * The words the plan adds to turbo's own, before any `--`: `--cache-dir=<folder>` for the machine's shared folder,
 * nothing otherwise.
 *
 * @category converting
 */
export const planArgs = (plan: CachePlan): ReadonlyArray<string> =>
  O.match(planFolderOf(plan), {
    onNone: () => A.empty<string>(),
    onSome: LocalFolder.match({
      Named: () => A.empty<string>(),
      Shared: ({ path }) => [`--cache-dir=${path}`],
      Unnamed: () => A.empty<string>()
    })
  })

/** A path with the home folder written `~`. */
const homeWord = (input: { readonly path: string; readonly home: O.Option<string> }): string =>
  input.home.pipe(
    O.filter((home) => Str.isNonEmpty(home) && Str.startsWith(`${home}/`)(input.path)),
    O.match({
      onNone: () => input.path,
      onSome: (home) => `~${Str.slice(home.length)(input.path)}`
    })
  )

/** The local folder, in words. */
const folderWords = (input: { readonly folder: LocalFolder; readonly home: O.Option<string> }): string =>
  LocalFolder.match(input.folder, {
    Named: ({ path }) => `local ${homeWord({ path, home: input.home })}`,
    Shared: ({ path }) => `local ${homeWord({ path, home: input.home })}`,
    Unnamed: () => "local .turbo/cache of this checkout"
  })

/** Who the remote cache is used as, and where the settings came from. */
const settingsWords = (settings: Pick<RemoteSettings, "file" | "team" | "principal">): string => {
  const who = O.match(settings.principal, {
    onNone: () => `for team ${settings.team}`,
    onSome: (principal) => `as ${principal}`
  })
  const from = O.isSome(settings.file) ? "this machine's enrollment" : "this checkout's environment"
  return `${who} (${from})`
}

/**
 * The runtimes off their pins, in words: "Node 24.1.0 is not the pinned 22.23.4".
 *
 * @category formatting
 */
export const driftWords = (drift: ReadonlyArray<RuntimePin>): string =>
  A.join(
    A.map(drift, (pin) => {
      const found = O.getOrElse(pin.found, () => "")
      const pinned = O.getOrElse(pin.pinned, () => "")
      if (O.isNone(pin.pinned)) return `the ${pin.runtime} pin could not be read`
      if (O.isNone(pin.found)) return `no ${pin.runtime} answered on PATH (pinned ${pinned})`
      return `${pin.runtime} ${found} is not the pinned ${pinned}`
    }),
    ", and "
  )

/** The words a local plan's why is said in. */
const localWords: (why: LocalWhy) => string = LocalWhy.match({
  NotEnrolled: () => "this machine is not enrolled; run `bun run beep cache enroll`",
  Malformed: ({ file, fault }) =>
    `the machine's file ${file} is malformed (${fault}); run \`bun run beep cache status\``,
  TokenUnread: ({ why }) => `the cache token could not be read (${why}); run \`bun run beep cache status\``,
  CallerLocal: () => "as the caller's mode says",
  CallerWritesOffPins: ({ drift }) =>
    `the caller's mode writes the remote cache and ${driftWords(drift)}, so no credentials are given`
})

/**
 * The one line a turbo run prints about its cache: what was decided and why, never the token.
 *
 * **Details**
 *
 * "Cache: remote read and write as tbk-worker (this machine's enrollment), local ~/.cache/beep/turbo", or "Cache:
 * local only, the cache token could not be read (op read failed); run `bun run beep cache status`".
 *
 * @category formatting
 */
export const cacheLine = (input: { readonly plan: CachePlan; readonly home: O.Option<string> }): string => {
  const { home } = input
  const callerWords = (caller: O.Option<string>) =>
    O.match(caller, { onNone: () => "", onSome: (words) => `, mode set by the caller's ${words}` })
  return CachePlan.match(input.plan, {
    Workflow: () => "Cache: as the workflow sets it (CI); the runner adds nothing",
    ReadWrite: ({ settings, caller, folder }) =>
      `Cache: remote read and write ${settingsWords(settings)}${callerWords(caller)}, ${folderWords({ folder, home })}`,
    ReadOnly: ({ settings, drift, caller, folder }) =>
      O.match(caller, {
        onNone: () =>
          `Cache: remote read only ${settingsWords(settings)}, publishing nothing: ${driftWords(drift)}; ${folderWords({ folder, home })}`,
        onSome: (words) =>
          `Cache: remote read only ${settingsWords(settings)}, as the caller's ${words} says, ${folderWords({ folder, home })}`
      }),
    Local: ({ why, caller, folder }) =>
      `Cache: local only, ${localWords(why)}${O.match(caller, { onNone: () => "", onSome: (words) => ` (${words})` })}; ${folderWords({ folder, home })}`
  })
}
