/**
 * The pre-push hook's leases, as schemas: who owns a lease and how its name spells that owner, what the clean-up finds
 * (leases, names that are no lease, and the hook's old unmarked folders and refs), and the pure rules that say which
 * of them may be removed.
 *
 * **Details**
 *
 * The one thing not to break: nothing is removed unless these rules prove it may be. A name that does not decode as a
 * lease is never a lease; an owner is gone only when an earlier boot of this machine, a missing pid or another start
 * time proves it; an old folder goes only when it proves it is this repository's hook's, the processes are read and
 * none works inside it, no other hook runs, and it has not changed for two hours.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import * as Utf8 from "@beep/text/Utf8"

import { $I } from "../../internal/identity.ts"
import type { ProcStat } from "../Check/ProcessTable.schema.ts"
import { BootTag, ProcessState } from "../Check/ProcessTable.schema.ts"

/** A count of zero or more. */
const Count0 = S.Int.check(S.isGreaterThanOrEqualTo(0))

/** A count of at least one: a pid, a namespace's inode. */
const Count1 = S.Int.check(S.isGreaterThanOrEqualTo(1))

/** A base-36 word that tells two leases of one process apart. */
const Nonce = S.String.check(S.isPattern(/^[0-9a-z]{1,8}$/))

/**
 * The hook run that owns a lease: its boot, PID namespace, pid, start time and a nonce.
 *
 * **Details**
 *
 * Together they prove the owner: the process with this pid, in this PID namespace, on this boot, that started at this
 * clock tick. A later process that reuses the pid started at another tick, and a new boot draws another tag.
 *
 * @see {@link PrePushLease.Encoded} for fields such as `boot` and `namespace`
 * @category models
 */
export class PrePushLease extends S.Opaque<PrePushLease, { readonly brand: unique symbol }>()(
  S.Struct({
    boot: BootTag.pipe(S.annotateKey({ description: "The boot the owner ran in" })),
    namespace: Count1.pipe(
      S.annotateKey({ description: "The owner's PID namespace: the inode /proc/<pid>/ns/pid names" })
    ),
    pid: Count1.pipe(S.annotateKey({ description: "The owner's pid" })),
    startTicks: Count0.pipe(
      S.annotateKey({ description: "When the owner started, in clock ticks after boot (field 22 of its stat)" })
    ),
    nonce: Nonce.pipe(S.annotateKey({ description: "Tells two leases of one owner apart" }))
  }).pipe(
    $I.annotate("PrePushLease", {
      description: "The hook run that owns a lease: its boot, PID namespace, pid, start time and a nonce."
    })
  )
) {}

export declare namespace PrePushLease {
  /**
   * `PrePushLease` as it is written.
   *
   * @see {@link PrePushLease} for the schema that checks fields such as `boot` and `namespace`
   * @category models
   */
  export interface Encoded {
    readonly boot: string
    readonly namespace: number
    readonly pid: number
    readonly startTicks: number
    readonly nonce: string
  }
}

/** `<boot>-<namespace>-<pid>-<startTicks>-<nonce>`, every number without a leading zero. */
const leaseNamePattern = /^([0-9a-f]{8})-([1-9][0-9]*)-([1-9][0-9]*)-(0|[1-9][0-9]*)-([0-9a-z]{1,8})$/

/**
 * A lease written as a folder's or a ref's last name: `<boot>-<namespace>-<pid>-<startTicks>-<nonce>`.
 *
 * @category converting
 */
export const leaseNameOf = (lease: PrePushLease.Encoded): string =>
  `${lease.boot}-${lease.namespace}-${lease.pid}-${lease.startTicks}-${lease.nonce}`

/**
 * A lease written as a folder's or a ref's last name.
 *
 * **Details**
 *
 * `<boot>-<namespace>-<pid>-<startTicks>-<nonce>`. Anything else (the old `beep-base-3F6hYV`, a `nolease-` folder made
 * where `/proc` could not be read, a name with upper-case hex or a leading zero) is refused, so the clean-up never
 * takes it for a lease.
 *
 * @see {@link PrePushLeaseName.Encoded} for the pre push lease name supplied as a string
 * @see {@link PrePushLease} for the lease decoded from a folder name
 * @category models
 */
export const PrePushLeaseName = S.String.pipe(
  S.decodeTo(PrePushLease, {
    decode: SchemaGetter.transformEffect((name: string) =>
      Str.match(leaseNamePattern)(name).pipe(
        O.flatMap((found) =>
          O.all({
            boot: A.get(found, 1),
            namespace: O.map(A.get(found, 2), Number),
            pid: O.map(A.get(found, 3), Number),
            startTicks: O.map(A.get(found, 4), Number),
            nonce: A.get(found, 5)
          })
        ),
        Effect.fromOption,
        Effect.mapError(() => new SchemaIssue.InvalidValue({ message: "no lease name" }, O.some(name)))
      )
    ),
    encode: SchemaGetter.transform(leaseNameOf)
  }),
  $I.annotate("PrePushLeaseName", { description: "A lease written as a folder's or a ref's last name." }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    encodeOption: S.encodeOption(schema)
  }))
)

export type PrePushLeaseName = typeof PrePushLeaseName.Type

export declare namespace PrePushLeaseName {
  /**
   * `PrePushLeaseName` as it is written.
   *
   * @see {@link PrePushLeaseName} for the schema that checks the pre push lease name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Whether a lease's owner still runs: Live, Dead (proved gone), or Unknown (not proved either way, so kept).
 *
 * @see {@link LeaseState.Encoded} for the input alternatives including `"Live"` and `"Dead"`
 * @category models
 */
export const LeaseState = ProcessState.pipe(
  $I.annotate("LeaseState", {
    description:
      "Whether a lease's owner still runs: Live, Dead (proved gone), or Unknown (not proved either way, so kept)."
  }),
  withStatics((schema) => ({
    /** The word `ci leftovers` puts before a lease, by its owner's state. */
    stateWord: schema.match({
      Live: () => "LIVE ",
      Dead: () => "DEAD ",
      Unknown: () => "DOUBT"
    })
  }))
)

export type LeaseState = typeof LeaseState.Type

export declare namespace LeaseState {
  /**
   * `LeaseState` as it is written.
   *
   * @see {@link LeaseState} for the schema that distinguishes the cases including `"Live"` and `"Dead"`
   * @category models
   */
  export type Encoded = "Live" | "Dead" | "Unknown"
}

/**
 * What is known of a lease's owner, and the sentence that says how it is known.
 *
 * @see {@link LeaseVerdict.Encoded} for the `state` and `reason` fields
 * @category models
 */
export class LeaseVerdict extends S.Opaque<LeaseVerdict, { readonly brand: unique symbol }>()(
  S.Struct({
    state: LeaseState.pipe(S.annotateKey({ description: "Whether the owner still runs" })),
    reason: S.String.pipe(S.annotateKey({ description: "How that is known, as a sentence" }))
  }).pipe(
    $I.annotate("LeaseVerdict", {
      description: "What is known of a lease's owner, and the sentence that says how it is known."
    })
  )
) {}

export declare namespace LeaseVerdict {
  /**
   * `LeaseVerdict` as it is written.
   *
   * @see {@link LeaseVerdict} for the schema that checks the `state` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly state: LeaseState.Encoded
    readonly reason: string
  }
}

/**
 * Whether a lease's owner still runs, from what this process can see.
 *
 * **Details**
 *
 * `here` is this process's boot and PID namespace, none where `/proc` cannot be read. `owner` is the stat of the
 * lease's pid now, none when it could not be read, and `gone` is true only when `/proc` was listed and holds no
 * folder for that pid. `local` is true only when the lease's folder is in this machine's lease home, whose name
 * holds this machine's id. Dead needs a proof: an earlier boot of this machine, no process with the pid, or a process
 * with the pid that started at another tick. An owner in another PID namespace, a pid that could not be read, or
 * another boot whose lease has no folder in this machine's home (it may be another machine's, sharing the repository
 * or the home) is Unknown.
 *
 * @category getters
 */
export const leaseVerdictOf = (input: {
  readonly lease: PrePushLease
  readonly here: O.Option<{ readonly boot: BootTag; readonly namespace: number }>
  readonly owner: O.Option<ProcStat>
  readonly gone: boolean
  readonly local: boolean
}): LeaseVerdict => {
  const { lease } = input
  if (O.isNone(input.here))
    return LeaseVerdict.make({
      state: "Unknown",
      reason: "/proc cannot be read here, so no owner can be proved gone"
    })
  if (input.here.value.namespace !== lease.namespace)
    return LeaseVerdict.make({
      state: "Unknown",
      reason: `its owner ran in another PID namespace (${lease.namespace}), whose processes this one cannot see`
    })
  if (input.here.value.boot !== lease.boot)
    return input.local
      ? LeaseVerdict.make({ state: "Dead", reason: `its owner ran in an earlier boot of this machine (${lease.boot})` })
      : LeaseVerdict.make({
          state: "Unknown",
          reason: `its owner ran in another boot (${lease.boot}) and it has no folder in this machine's lease home, so it may be another machine's`
        })
  return O.match(input.owner, {
    onNone: () =>
      input.gone
        ? LeaseVerdict.make({ state: "Dead", reason: `no process ${lease.pid} is running` })
        : LeaseVerdict.make({ state: "Unknown", reason: `process ${lease.pid} could not be read` }),
    onSome: (stat) =>
      stat.startTicks === lease.startTicks
        ? LeaseVerdict.make({ state: "Live", reason: `process ${lease.pid} is running` })
        : LeaseVerdict.make({
            state: "Dead",
            reason: `pid ${lease.pid} is now another process, started at tick ${stat.startTicks}, not ${lease.startTicks}`
          })
  })
}

/**
 * A lease found in the lease folder or the ref store, with what is known of its owner.
 *
 * @see {@link LeaseLeftover.Encoded} for fields such as `name` and `lease`
 * @category models
 */
export class LeaseLeftover extends S.Opaque<LeaseLeftover, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The lease's name, as its folder and ref end" })),
    lease: PrePushLease.pipe(S.annotateKey({ description: "The owner the name decodes to" })),
    verdict: LeaseVerdict.pipe(S.annotateKey({ description: "Whether the owner still runs, and how that is known" })),
    folder: S.Option(S.String).pipe(S.annotateKey({ description: "Its folder, when there is one" })),
    ref: S.Option(S.String).pipe(S.annotateKey({ description: "Its ref, when there is one" }))
  }).pipe(
    $I.annotate("LeaseLeftover", {
      description: "A lease found in the lease folder or the ref store, with what is known of its owner."
    })
  )
) {}

export declare namespace LeaseLeftover {
  /**
   * `LeaseLeftover` as it is written.
   *
   * @see {@link LeaseLeftover} for the schema that checks fields such as `name` and `lease`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly lease: PrePushLease.Encoded
    readonly verdict: LeaseVerdict.Encoded
    readonly folder: O.Option<string>
    readonly ref: O.Option<string>
  }
}

/**
 * Something in the lease folder, under refs/beep/pre-push/ or in the steps' temporary folders that is no lease, listed
 * and never removed.
 *
 * @see {@link Stray.Encoded} for the `place` and `reason` fields
 * @category models
 */
export class Stray extends S.Opaque<Stray, { readonly brand: unique symbol }>()(
  S.Struct({
    place: S.String.pipe(S.annotateKey({ description: "The path or the ref" })),
    reason: S.String.pipe(S.annotateKey({ description: "Why it is not taken for a lease, as a sentence" }))
  }).pipe(
    $I.annotate("Stray", {
      description:
        "Something in the lease folder, under refs/beep/pre-push/ or in the steps' temporary folders that is no lease, listed and never removed."
    })
  )
) {}

export declare namespace Stray {
  /**
   * `Stray` as it is written.
   *
   * @see {@link Stray} for the schema that checks the `place` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly place: string
    readonly reason: string
  }
}

/**
 * Which folder of the hook before leases: a checkout (beep-pre-push-*), a base (beep-base-*) or a baseline (beep-baseline-*).
 *
 * @see {@link LegacyKind.Encoded} for the input alternatives including `"Clone"` and `"Base"`
 * @category models
 */
export const LegacyKind = LiteralKit(["Clone", "Base", "Baseline"]).pipe(
  $I.annotate("LegacyKind", {
    description:
      "Which folder of the hook before leases: a checkout (beep-pre-push-*), a base (beep-base-*) or a baseline (beep-baseline-*)."
  }),
  withStatics((schema) => ({
    /** The word for an old folder's kind. */
    kindWord: schema.match({
      Clone: () => "clone",
      Base: () => "base",
      Baseline: () => "baseline"
    })
  }))
)

export type LegacyKind = typeof LegacyKind.Type

export declare namespace LegacyKind {
  /**
   * `LegacyKind` as it is written.
   *
   * @see {@link LegacyKind} for the schema that distinguishes the cases including `"Clone"` and `"Base"`
   * @category models
   */
  export type Encoded = "Clone" | "Base" | "Baseline"
}

/**
 * The kind of an old hook folder by its name, none for a name the hook before leases never made.
 *
 * @category getters
 */
export const legacyKindOf = (name: string): O.Option<LegacyKind> =>
  /^beep-pre-push-[A-Za-z0-9]+$/.test(name)
    ? O.some("Clone")
    : /^beep-base-[A-Za-z0-9]+$/.test(name)
      ? O.some("Base")
      : /^beep-baseline-[A-Za-z0-9]+$/.test(name)
        ? O.some("Baseline")
        : O.none()

/**
 * A folder the hook left before leases, in a temporary folder, with what proves whose it is.
 *
 * @see {@link LegacyFolder.Encoded} for fields such as `kind` and `folder`
 * @category models
 */
export class LegacyFolder extends S.Opaque<LegacyFolder, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: LegacyKind.pipe(S.annotateKey({ description: "Which of the hook's folders it is" })),
    folder: S.String.pipe(S.annotateKey({ description: "The folder" })),
    modified: S.Option(S.DateTimeUtc).pipe(
      S.annotateKey({ description: "The last change seen in it; none when it could not be read" })
    ),
    kib: S.Option(Count0).pipe(S.annotateKey({ description: "Its size on disk in KiB, when it was measured" })),
    ours: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether it proves it is this repository's hook's: a clone's alternates name this repository's objects, a base has its ref here"
      })
    ),
    inUse: S.Boolean.pipe(
      S.annotateKey({ description: "Whether a process works in it or has it or a file inside it open" })
    )
  }).pipe(
    $I.annotate("LegacyFolder", {
      description: "A folder the hook left before leases, in a temporary folder, with what proves whose it is."
    })
  )
) {}

export declare namespace LegacyFolder {
  /**
   * `LegacyFolder` as it is written.
   *
   * @see {@link LegacyFolder} for the schema that checks fields such as `kind` and `folder`
   * @category models
   */
  export interface Encoded {
    readonly kind: LegacyKind.Encoded
    readonly folder: string
    readonly modified: O.Option<DateTime.Utc>
    readonly kib: O.Option<number>
    readonly ours: boolean
    readonly inUse: boolean
  }
}

/**
 * A refs/beep/pre-push/beep-base-* ref the hook left before leases, with every matching base folder found.
 *
 * @see {@link LegacyRef.Encoded} for fields such as `ref` and `folders`
 * @category models
 */
export class LegacyRef extends S.Opaque<LegacyRef, { readonly brand: unique symbol }>()(
  S.Struct({
    ref: S.String.pipe(S.annotateKey({ description: "The ref" })),
    folders: S.Array(S.String.annotateKey({ description: "A matching base folder" })).pipe(
      S.annotateKey({ description: "Every matching base folder in the scanned temporary folders" })
    ),
    modified: S.Option(S.DateTimeUtc).pipe(
      S.annotateKey({
        description: "When it was written: its loose file's time, else the packed-refs file's; none when unread"
      })
    )
  }).pipe(
    $I.annotate("LegacyRef", {
      description:
        "A refs/beep/pre-push/beep-base-* ref the hook left before leases, with every matching base folder found."
    })
  )
) {}

export declare namespace LegacyRef {
  /**
   * `LegacyRef` as it is written.
   *
   * @see {@link LegacyRef} for the schema that checks fields such as `ref` and `folders`
   * @category models
   */
  export interface Encoded {
    readonly ref: string
    readonly folders: ReadonlyArray<string>
    readonly modified: O.Option<DateTime.Utc>
  }
}

/**
 * A steps' temporary folder that no lease found here holds, with the lease its `.beep-lease` names.
 *
 * **Details**
 *
 * `verdict` is there only when `.beep-lease` decodes as a lease name whose nonce is the folder's own name. It is judged
 * as a lease with no folder in this machine's lease home, since `<cache>/beep/t` is shared by every repository and by
 * every machine sharing the home: an owner of another boot is Unknown, never Dead.
 *
 * @see {@link TmpFolder.Encoded} for fields such as `folder` and `lease`
 * @see {@link PrePushLeaseName} for how to decode the lease from the folder name
 * @see {@link LeaseVerdict} for the possible assessments of a lease
 * @category models
 */
export class TmpFolder extends S.Opaque<TmpFolder, { readonly brand: unique symbol }>()(
  S.Struct({
    folder: S.String.pipe(S.annotateKey({ description: "<cache>/beep/t/<name>" })),
    lease: S.Option(S.String).pipe(
      S.annotateKey({ description: "What its .beep-lease holds; none when there is no such file or it was not read" })
    ),
    verdict: S.Option(LeaseVerdict).pipe(
      S.annotateKey({
        description:
          "Whether the owner of the lease it names still runs; none unless that name decodes as a lease whose nonce is the folder's name"
      })
    ),
    modified: S.Option(S.DateTimeUtc).pipe(
      S.annotateKey({ description: "The last change of the folder itself; none when it could not be read" })
    ),
    kib: S.Option(Count0).pipe(S.annotateKey({ description: "Its size on disk in KiB, when it was measured" }))
  }).pipe(
    $I.annotate("TmpFolder", {
      description: "A steps' temporary folder that no lease found here holds, with the lease its `.beep-lease` names."
    })
  )
) {}

export declare namespace TmpFolder {
  /**
   * `TmpFolder` as it is written.
   *
   * @see {@link TmpFolder} for the schema that checks fields such as `folder` and `lease`
   * @category models
   */
  export interface Encoded {
    readonly folder: string
    readonly lease: O.Option<string>
    readonly verdict: O.Option<LeaseVerdict.Encoded>
    readonly modified: O.Option<DateTime.Utc>
    readonly kib: O.Option<number>
  }
}

/**
 * Everything the hook left: its leases, what is no lease, its old folders and refs, its temporary folders with no
 * lease, and the hooks running now.
 *
 * @see {@link Leftovers.Encoded} for fields such as `blind` and `legacyBlind`
 * @category models
 */
export class Leftovers extends S.Opaque<Leftovers, { readonly brand: unique symbol }>()(
  S.Struct({
    blind: S.Option(S.String).pipe(
      S.annotateKey({
        description:
          "Why nothing can be proved gone or unused on this host; none where /proc and its processes are read"
      })
    ),
    legacyBlind: S.Option(S.String).pipe(
      S.annotateKey({ description: "Why open paths could not be checked for every process, when that check failed" })
    ),
    leases: S.Array(LeaseLeftover).pipe(S.annotateKey({ description: "The leases, live and dead" })),
    strays: S.Array(Stray).pipe(S.annotateKey({ description: "What is no lease, never removed" })),
    legacy: S.Array(LegacyFolder).pipe(S.annotateKey({ description: "The hook's folders from before leases" })),
    legacyRefs: S.Array(LegacyRef).pipe(S.annotateKey({ description: "The hook's base refs from before leases" })),
    temporary: S.Array(TmpFolder).pipe(
      S.annotateKey({ description: "The steps' temporary folders that no lease found here holds" })
    ),
    hooks: S.Array(Count1).pipe(
      S.annotateKey({ description: "The pids of other pre-push hooks running now that hold no live lease" })
    )
  }).pipe(
    $I.annotate("Leftovers", {
      description:
        "Everything the hook left: its leases, what is no lease, its old folders and refs, its temporary folders with no lease, and the hooks running now."
    })
  )
) {}

export declare namespace Leftovers {
  /**
   * `Leftovers` as it is written.
   *
   * @see {@link Leftovers} for the schema that checks fields such as `blind` and `legacyBlind`
   * @category models
   */
  export interface Encoded {
    readonly blind: O.Option<string>
    readonly legacyBlind: O.Option<string>
    readonly leases: ReadonlyArray<LeaseLeftover.Encoded>
    readonly strays: ReadonlyArray<Stray.Encoded>
    readonly legacy: ReadonlyArray<LegacyFolder.Encoded>
    readonly legacyRefs: ReadonlyArray<LegacyRef.Encoded>
    readonly temporary: ReadonlyArray<TmpFolder.Encoded>
    readonly hooks: ReadonlyArray<number>
  }
}

/**
 * What a clean-up removed: leases, folders and refs, and one sentence for each thing it kept.
 *
 * @see {@link SweepReport.Encoded} for fields such as `leftovers` and `folders`
 * @category models
 */
export class SweepReport extends S.Opaque<SweepReport, { readonly brand: unique symbol }>()(
  S.Struct({
    leftovers: Count0.pipe(S.annotateKey({ description: "The leftovers removed, each whole or in part" })),
    folders: Count0.pipe(S.annotateKey({ description: "The folders removed" })),
    refs: Count0.pipe(S.annotateKey({ description: "The refs deleted" })),
    kept: S.Array(S.String).pipe(
      S.annotateKey({ description: "One sentence for each thing kept: not proved removable, or not removed" })
    )
  }).pipe(
    $I.annotate("SweepReport", {
      description: "What a clean-up removed: leases, folders and refs, and one sentence for each thing it kept."
    })
  )
) {}

export declare namespace SweepReport {
  /**
   * `SweepReport` as it is written.
   *
   * @see {@link SweepReport} for the schema that checks fields such as `leftovers` and `folders`
   * @category models
   */
  export interface Encoded {
    readonly leftovers: number
    readonly folders: number
    readonly refs: number
    readonly kept: ReadonlyArray<string>
  }
}

/**
 * The folder a repository's leases live in, on disk, and the type of the file system it is on.
 *
 * @see {@link LeaseHome.Encoded} for the `folder` and `fileSystem` fields
 * @category models
 */
export class LeaseHome extends S.Opaque<LeaseHome, { readonly brand: unique symbol }>()(
  S.Struct({
    folder: S.String.pipe(S.annotateKey({ description: "<cache>/beep/pre-push/<repository key>, its links resolved" })),
    fileSystem: S.Option(S.String).pipe(
      S.annotateKey({ description: "The file system's type; none where the mount table cannot be read" })
    )
  }).pipe(
    $I.annotate("LeaseHome", {
      description: "The folder a repository's leases live in, on disk, and the type of the file system it is on."
    })
  )
) {}

export declare namespace LeaseHome {
  /**
   * `LeaseHome` as it is written.
   *
   * @see {@link LeaseHome} for the schema that checks the `folder` and `fileSystem` fields
   * @category models
   */
  export interface Encoded {
    readonly folder: string
    readonly fileSystem: O.Option<string>
  }
}

/**
 * The lease one run of the hook holds: its folder of checkouts and baseline, its base ref, and its steps' TMPDIR.
 *
 * **Details**
 *
 * The TMPDIR is a short folder of its own outside the lease folder, `<cache>/beep/t/<nonce>`, so that a socket a step
 * binds under it fits a Unix socket's path (see {@link fitsUnixSocket}).
 *
 * @see {@link HeldLease.Encoded} for fields such as `name` and `folder`
 * @category models
 */
export class HeldLease extends S.Opaque<HeldLease, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The lease's name; a nolease- name where /proc is not read" })),
    folder: S.String.pipe(S.annotateKey({ description: "<home>/<name>, holding the run's checkouts" })),
    ref: S.String.pipe(S.annotateKey({ description: "refs/beep/pre-push/<name>, pinning the fetched main" })),
    tmp: S.String.pipe(
      S.annotateKey({
        description:
          "<cache>/beep/t/<nonce>, the TMPDIR of the run's steps: a short folder outside the lease folder, whose .beep-lease holds the lease's name"
      })
    ),
    baseline: S.String.pipe(S.annotateKey({ description: "<folder>/baseline, the untouched main of a draft push" })),
    fileSystem: S.Option(S.String).pipe(S.annotateKey({ description: "The file system's type, when it was read" }))
  }).pipe(
    $I.annotate("HeldLease", {
      description:
        "The lease one run of the hook holds: its folder of checkouts and baseline, its base ref, and its steps' TMPDIR."
    })
  )
) {}

export declare namespace HeldLease {
  /**
   * `HeldLease` as it is written.
   *
   * @see {@link HeldLease} for the schema that checks fields such as `name` and `folder`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly folder: string
    readonly ref: string
    readonly tmp: string
    readonly baseline: string
    readonly fileSystem: O.Option<string>
  }
}

/**
 * Where a pushed head is checked out inside a held lease: `<folder>/checkout-<first twelve digits of the head>`.
 *
 * @category getters
 */
export const checkoutOf = (input: { readonly lease: HeldLease; readonly head: string }): string =>
  `${input.lease.folder}/checkout-${Str.slice(0, 12)(input.head)}`

/**
 * The folder the steps' TMPDIRs are made in, `<cache>/beep/t`: beside the lease homes and shared by every repository.
 *
 * @category getters
 */
export const tmpRootOf = (cache: string): string => `${cache}/beep/t`

/**
 * A lease's TMPDIR: `<root>/<nonce>`, `root` being `tmpRootOf` the cache, a folder of its own outside the lease folder
 * named by the lease's nonce of at most six base-36 digits.
 *
 * **Details**
 *
 * The lease folder's path is about a hundred characters, too long to hold a socket a step binds in a folder of its own
 * under TMPDIR. This one is the cache's path and at most fourteen characters more.
 *
 * @category getters
 */
export const tmpFolderOf = (input: { readonly root: string; readonly nonce: string }): string =>
  `${input.root}/${input.nonce}`

/** The bytes of a Unix socket's path, its ending NUL included: `sun_path` holds 108. */
const socketPathCapacity = ByteSize.bytes(108)

/**
 * Whether a Unix socket can be bound at `socket`: its path and the NUL that ends it fit the 108 bytes of `sun_path`.
 *
 * @category predicates
 */
export const fitsUnixSocket = (socket: string): boolean => ByteSize.isLessThan(Utf8.size(socket), socketPathCapacity)

/** How long an old folder or ref must have been left alone before `ci leftovers --remove` takes it. */
const legacyIdle = Duration.hours(2)

/** Why something last changed at `modified` is kept at `now`; none once it has been left alone two hours. */
const tooRecent = (input: { readonly modified: O.Option<DateTime.Utc>; readonly now: DateTime.Utc }) =>
  O.match(input.modified, {
    onNone: () => O.some("its last change could not be read"),
    onSome: (at) => {
      const idle = DateTime.distance(at, input.now)
      return Duration.isLessThan(idle, legacyIdle)
        ? O.some(`it changed ${Math.max(0, Math.floor(Duration.toMinutes(idle)))} min ago, under two hours`)
        : O.none()
    }
  })

/**
 * Why an old hook folder is kept, none when `ci leftovers --remove` may remove it.
 *
 * **Details**
 *
 * It may only when it proves it is this repository's hook's, no process works inside it, and it has not changed for
 * two hours. Every one is kept while `blind` says why the processes cannot be read, so none is proved out of use, and
 * while another pre-push hook runs (`hooks`): a base folder stays empty all its hook's life, and a checkout is idle
 * while its draft's baseline, which borrows its objects, runs.
 *
 * @category getters
 */
export const legacyKeptFor = (input: {
  readonly entry: LegacyFolder
  readonly now: DateTime.Utc
  readonly hooks: ReadonlyArray<number>
  readonly blind: O.Option<string>
}): O.Option<string> => {
  const { entry } = input
  if (O.isSome(input.blind)) return input.blind
  if (!entry.ours) return O.some("it does not prove it is this repository's hook's")
  if (entry.inUse) return O.some("a process works inside it or has a path in it open")
  if (A.isReadonlyArrayNonEmpty(input.hooks))
    return O.some(`a pre-push hook is running (pid ${A.join(A.map(input.hooks, String), ", ")})`)
  return tooRecent({ modified: entry.modified, now: input.now })
}

/**
 * Why an old base ref is kept, none when `ci leftovers --remove` may delete it: while the processes cannot be read
 * (`blind`), while another pre-push hook runs, while any matching base folder is kept, or until it has been left alone two
 * hours.
 *
 * @category getters
 */
export const legacyRefKeptFor = (input: {
  readonly ref: LegacyRef
  readonly now: DateTime.Utc
  readonly hooks: ReadonlyArray<number>
  readonly folderKept: boolean
  readonly blind: O.Option<string>
}): O.Option<string> => {
  if (O.isSome(input.blind)) return input.blind
  if (A.isReadonlyArrayNonEmpty(input.hooks))
    return O.some(`a pre-push hook is running (pid ${A.join(A.map(input.hooks, String), ", ")})`)
  if (input.folderKept) return O.some("its base folder is kept")
  return tooRecent({ modified: input.ref.modified, now: input.now })
}

/** The commands of this CLI that run the hook's checks, each a group and the word after it. */
const hookCommands: ReadonlyArray<readonly [string, ReadonlyArray<string>]> = [
  ["ci", ["pre-push", "preflight"]],
  ["pr", ["ready"]]
]

/**
 * Whether a command line (`/proc/<pid>/cmdline`, its arguments ended by NUL) is a pre-push hook's: the hook Lefthook
 * starts (`…/pre-push/publication`), or `ci pre-push`, `ci preflight` and `pr ready` of this CLI, which all run the
 * hook's checks in clones of their own.
 *
 * @category predicates
 */
export const isPushHook = (cmdline: string): boolean => {
  const words = A.filter(Str.split("\u0000")(cmdline), Str.isNonEmpty)
  return (
    A.some(words, Str.endsWith("pre-push/publication")) ||
    A.some(hookCommands, ([group, commands]) =>
      O.exists(
        A.findFirstIndex(words, (word) => word === group),
        (at) => O.exists(A.get(words, at + 1), (next) => A.contains(commands, next))
      )
    )
  )
}

/** How long ago `at` was, from `now`, in minutes, hours or days. */
const agoText = (input: { readonly at: O.Option<DateTime.Utc>; readonly now: DateTime.Utc }): string =>
  O.match(input.at, {
    onNone: () => "at an unread time",
    onSome: (at) => {
      const minutes = Math.max(0, Math.floor(at.pipe(DateTime.distance(input.now), Duration.toMinutes)))
      return minutes < 120
        ? `${minutes} min ago`
        : minutes < 48 * 60
          ? `${Math.floor(minutes / 60)} h ago`
          : `${Math.floor(minutes / (24 * 60))} days ago`
    }
  })

/** A size in KiB in the unit a person reads it in. */
const sizeText = (kib: O.Option<number>): string =>
  O.match(kib, {
    onNone: () => "size not measured",
    onSome: (each) =>
      each >= 1024 * 1024 ? `${(each / (1024 * 1024)).toFixed(1)} GiB` : `${(each / 1024).toFixed(1)} MiB`
  })

/**
 * What `ci leftovers` prints: one line per leftover, then a sentence of counts.
 *
 * **Details**
 *
 * LIVE, DEAD and DOUBT leases (a doubt is kept: its owner could not be proved gone), STRAY names that are no lease,
 * TEMP folders of the steps that no lease found here holds, with the lease their `.beep-lease` names, LEGACY folders
 * and refs of the hook before leases with their size and age, the other hooks running, and why nothing is swept on a
 * host where `/proc` cannot be read.
 *
 * @category formatting
 */
export const leftoverLines = (input: {
  readonly found: Leftovers
  readonly now: DateTime.Utc
}): ReadonlyArray<string> => {
  const { found, now } = input
  const yesNo = (value: boolean) => (value ? "yes" : "no")
  const dead = A.filter(found.leases, (each) => LeaseState.is.Dead(each.verdict.state))
  const old = found.legacy.length + found.legacyRefs.length
  const orphans = A.filter(found.temporary, (each) =>
    O.exists(each.verdict, (verdict) => LeaseState.is.Dead(verdict.state))
  )
  const ownerOf = (each: TmpFolder) =>
    O.match(each.lease, {
      onNone: () => "no readable .beep-lease, left alone",
      onSome: (name) =>
        O.match(each.verdict, {
          onNone: () => `its .beep-lease names ${name}, no lease of this folder's name, left alone`,
          onSome: (verdict) => `${Str.trim(LeaseState.stateWord(verdict.state))} lease ${name}: ${verdict.reason}`
        })
    })
  const legacyBlind = O.orElse(found.blind, () => found.legacyBlind)
  return [
    ...O.match(found.blind, { onNone: () => [], onSome: (why) => [`BLIND  ${why}`] }),
    ...O.match(found.legacyBlind, { onNone: () => [], onSome: (why) => [`LEGACY BLIND  ${why}`] }),
    ...A.map(
      found.leases,
      (each) =>
        `${LeaseState.stateWord(each.verdict.state)}  lease ${each.name}  ${each.verdict.reason}  ${O.getOrElse(each.folder, () => "no folder")}  ${O.getOrElse(each.ref, () => "no ref")}`
    ),
    ...A.map(found.strays, (each) => `STRAY  ${each.place}  ${each.reason}, left alone`),
    ...A.map(
      found.temporary,
      (each) =>
        `TEMP   ${each.folder}  ${sizeText(each.kib)}  changed ${agoText({ at: each.modified, now })}  ${ownerOf(each)}`
    ),
    ...A.map(
      found.legacy,
      (each) =>
        `LEGACY ${LegacyKind.kindWord(each.kind)} ${each.folder}  ${sizeText(each.kib)}  changed ${agoText({ at: each.modified, now })}  ours=${yesNo(each.ours)} in-use=${each.inUse ? "yes" : O.isSome(legacyBlind) ? "unknown" : "no"}`
    ),
    ...A.map(
      found.legacyRefs,
      (each) =>
        `LEGACY ref ${each.ref}  folders=${A.isReadonlyArrayNonEmpty(each.folders) ? A.join(each.folders, ", ") : "gone"}  written ${agoText({ at: each.modified, now })}`
    ),
    ...(A.isReadonlyArrayNonEmpty(found.hooks)
      ? [`HOOKS  other pre-push hooks are running: pid ${A.join(A.map(found.hooks, String), ", ")}`]
      : []),
    `${dead.length} dead leases and ${orphans.length} temporary folders whose lease's owner is gone (removed by the next push's start, or now with --remove); ${old} leftovers of the hook before leases (--remove deletes those of this repository's hook that no process has open and that were not touched for two hours)`
  ]
}

/**
 * What a clean-up says: the CLEANED line when it removed anything, then one KEPT line for each thing it kept.
 *
 * @category formatting
 */
export const sweepLines = (input: { readonly report: SweepReport; readonly what: string }): ReadonlyArray<string> => [
  ...(input.report.leftovers > 0
    ? [`CLEANED ${input.report.leftovers} ${input.what}: ${input.report.folders} folders, ${input.report.refs} refs`]
    : []),
  ...A.map(input.report.kept, (sentence) => `KEPT   ${sentence}`)
]
