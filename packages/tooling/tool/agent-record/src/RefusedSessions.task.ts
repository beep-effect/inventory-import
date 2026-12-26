/**
 * Read a store's list of erased sessions from 1Password, write it there, and keep this machine's copy of it. A list that is set up and
 * cannot be read stops the work that needs it, so an erased session never comes back because 1Password was away.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RefusalsStopped } from "./AgentRecordTool.errors.ts"
import { storeName } from "./KeptEvidence.task.ts"
import { readReference, replaceReference } from "./OnePassword.task.ts"
import { savePrivateFile } from "./PrivateFile.task.ts"
import type { RefusalChange } from "./RefusedSessions.rules.ts"
import { showsChange, withChange, withKnown } from "./RefusedSessions.rules.ts"
import type { SecretReference } from "./RefusedSessions.schema.ts"
import { RefusedCopy, RefusedSessions } from "./RefusedSessions.schema.ts"

const stop = (reason: string) => RefusalsStopped.make({ reason })

type Failure = Config.ConfigError | PlatformError.PlatformError | RefusalsStopped

/** The folder with this machine's copies, one file for each store. */
const copyFolder = Effect.fnUntraced(function* (): Effect.fn.Return<string, Config.ConfigError, Path.Path> {
  const path = yield* Path.Path
  const home = yield* Config.String("HOME")
  return path.join(home, ".config", "agent-record", "refused")
})

/** The file with this machine's copy of one store's list. An address with no host has no file of its own. */
const copyFile = Effect.fn("agents.refusedCopyFile")(function* (
  url: string
): Effect.fn.Return<string, Config.ConfigError | RefusalsStopped, Path.Path> {
  const path = yield* Path.Path
  if (!URL.canParse(url) || Str.isEmpty(new URL(url).host))
    return yield* stop(
      `The Worker's address "${url}" is not one that starts with https://. Correct it in the enrollment.`
    )
  const folder = yield* copyFolder()
  return path.join(folder, `${storeName(url)}.json`)
})

const readCopy = Effect.fnUntraced(function* ({
  file,
  text
}: {
  readonly file: string
  readonly text: string
}): Effect.fn.Return<RefusedCopy, RefusalsStopped> {
  return yield* RefusedCopy.FromJson.decodeEffect(text).pipe(
    Effect.mapError(() =>
      stop(`The copy of the list of erased sessions at ${file} cannot be read. Set it up again with --reference.`)
    )
  )
})

/**
 * This machine's copy of a store's list, or nothing when no list is set up here for that store.
 *
 * **Details**
 *
 * A copy that is there and cannot be read stops, since reading it as "none" would let every erased session back in.
 *
 * @category programs
 */
export const heldRefusals = Effect.fn("agents.heldRefusals")(function* (
  url: string
): Effect.fn.Return<O.Option<RefusedCopy>, Failure, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const file = yield* copyFile(url)
  const text = yield* fs.readFileString(file).pipe(
    Effect.asSome,
    Effect.catchReason("PlatformError", "NotFound", () => Effect.succeedNone)
  )
  return yield* O.match(text, {
    onNone: () => Effect.succeedNone,
    onSome: (copy) => readCopy({ file, text: copy }).pipe(Effect.asSome)
  })
})

/**
 * Every session that some store's list on this machine names as erased.
 *
 * **Details**
 *
 * A capture folder does not say which store it is sent to, so the lists of all of them count for it. A copy that cannot
 * be read stops, as it does for one store.
 *
 * @see {@link heldRefusals} for one store's list
 * @category programs
 */
export const everyHeldRefusal = Effect.fn("agents.everyHeldRefusal")(function* (): Effect.fn.Return<
  Pick<RefusedSessions, "entries">,
  Failure,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const folder = yield* copyFolder()
  const names = yield* fs
    .readDirectory(folder)
    .pipe(Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(A.empty<string>())))
  const copies = yield* Effect.forEach(
    A.filter(names, Str.endsWith(".json")),
    Effect.fnUntraced(function* (name): Effect.fn.Return<RefusedCopy, Failure> {
      const file = path.join(folder, name)
      const text = yield* fs.readFileString(file)
      return yield* readCopy({ file, text })
    }),
    { concurrency: 1 }
  )
  return { entries: A.flatMap(copies, ({ list }) => list.entries) }
})

/** The list as 1Password has it now, with the text its field holds. The text never reaches a message. */
const readList = Effect.fn("agents.readRefusedList")(function* (
  reference: SecretReference
): Effect.fn.Return<
  { readonly list: RefusedSessions; readonly text: string },
  RefusalsStopped,
  ChildProcessSpawner.ChildProcessSpawner
> {
  const unread = stop("The list of erased sessions could not be read from 1Password.")
  const answer = yield* readReference({ reference, latest: true }).pipe(Effect.mapError(() => unread))
  const text = yield* Effect.fromOption(answer, () => unread)
  const list = yield* RefusedSessions.FromJson.decodeEffect(text).pipe(
    Effect.mapError(() =>
      stop(
        "The 1Password field does not hold a list of erased sessions, or an entry in it is wrong. A sessionId has no path and no file ending."
      )
    )
  )
  return { list, text }
})

/** Keep a list as this machine's copy, beside the place it was read from. */
const keepCopy = Effect.fn("agents.keepRefusedCopy")(function* (input: {
  readonly url: string
  readonly reference: SecretReference
  readonly list: RefusedSessions
}): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Path.Path> {
  const { url, reference, list } = input
  const text = yield* RefusedCopy.FromJson.encodeEffect(RefusedCopy.make({ reference, list })).pipe(
    Effect.mapError(() => stop("The list of erased sessions could not be written as text."))
  )
  yield* savePrivateFile({ file: yield* copyFile(url), text })
})

/**
 * Read a store's list from the place given, and keep it with everything this machine already knew.
 *
 * **Details**
 *
 * A copy that cannot be read is replaced, so naming the place again is what repairs one.
 *
 * @category programs
 */
export const adoptRefusals = Effect.fn("agents.adoptRefusals")(function* (input: {
  readonly url: string
  readonly reference: SecretReference
}): Effect.fn.Return<
  RefusedSessions,
  Failure,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const held = yield* heldRefusals(input.url).pipe(Effect.catchTag("RefusalsStopped", () => Effect.succeedNone))
  const { list: read } = yield* readList(input.reference)
  const list = O.match(held, {
    onNone: () => read,
    onSome: (copy) => withKnown({ read, held: copy.list })
  })
  yield* keepCopy({ url: input.url, reference: input.reference, list })
  return list
})

/**
 * Read a store's list again from the place its copy names, or give nothing when no list is set up here.
 *
 * @category programs
 */
export const pullRefusals = Effect.fn("agents.pullRefusals")(function* (
  url: string
): Effect.fn.Return<
  O.Option<RefusedSessions>,
  Failure,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const held = yield* heldRefusals(url)
  return yield* held.pipe(
    O.map((copy) => adoptRefusals({ url, reference: copy.reference })),
    Effect.transposeOption
  )
})

/**
 * A store's list for a rebuild: read again when that works, and else this machine's copy with a warning.
 *
 * **Details**
 *
 * A rebuild only hides what is refused, so an older list is better than no rebuild. Sending needs the newest list and
 * uses `pullRefusals`.
 *
 * @category programs
 */
export const refusalsAtHand = Effect.fn("agents.refusalsAtHand")(function* (
  url: string
): Effect.fn.Return<
  O.Option<Pick<RefusedSessions, "entries" | "holds">>,
  Failure,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const held = yield* heldRefusals(url)
  return yield* pullRefusals(url).pipe(
    Effect.catchTag("RefusalsStopped", ({ reason }) =>
      Effect.logWarning(`${reason} This rebuild uses the copy on this machine.`).pipe(
        Effect.as(O.map(held, (copy) => copy.list))
      )
    )
  )
})

/** Write a change until 1Password shows it, `writes` times at the most. What it answers is judged, never the copy. */
const writeList = Effect.fnUntraced(function* (input: {
  readonly url: string
  readonly copy: RefusedCopy
  readonly change: RefusalChange
  readonly writes: number
}): Effect.fn.Return<
  RefusedSessions,
  Failure,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const { url, copy, change, writes } = input
  const { reference, list: known } = copy
  const { list: read, text: from } = yield* readList(reference)
  if (showsChange({ list: read, known, change })) {
    yield* keepCopy({ url, reference, list: read })
    return read
  }
  const unwritten = stop("The list of erased sessions could not be written to 1Password and read back.")
  if (writes === 0) return yield* unwritten
  const now = yield* DateTime.now
  yield* RefusedSessions.FromJson.encodeEffect(withChange({ read, known, change, now })).pipe(
    Effect.flatMap((to) => replaceReference({ reference, from, to })),
    Effect.mapError(() => unwritten)
  )
  return yield* writeList({ url, copy, change, writes: writes - 1 })
})

/**
 * Write an erase's change to a store's list and read it back, or give nothing when no list is set up here.
 *
 * **Details**
 *
 * An entry that only this machine's copy holds is written with it. Another machine can write between the reading and
 * the writing here, so what 1Password holds afterwards decides, and the change is written again when it is not there.
 *
 * @category programs
 */
export const writeRefusals = Effect.fn("agents.writeRefusals")(function* (input: {
  readonly url: string
  readonly change: RefusalChange
}): Effect.fn.Return<
  O.Option<RefusedSessions>,
  Failure,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const held = yield* heldRefusals(input.url)
  return yield* held.pipe(
    O.map((copy) => writeList({ ...input, copy, writes: 3 })),
    Effect.transposeOption
  )
})
