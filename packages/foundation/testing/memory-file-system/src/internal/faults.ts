/**
 * Faults laid over a file system: a registered handler answers a call in the method's place, or declines and the call
 * goes through.
 *
 * **Details**
 *
 * A handler runs when the call runs, never when it is built, so a handler that records its calls records the ones
 * that happened. The primitive methods are faulted before `FileSystem.make` derives `exists` from `access` and
 * `readFileString` from `readFile`, so a fault on a primitive reaches what is derived from it; a fault on a derived
 * method replaces it on the made service.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type { LazyArg } from "effect/Function"
import * as P from "effect/Predicate"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"

import type { Faults } from "../MemoryFileSystem.ts"
import type { Primitives } from "./primitives.ts"

/** What a handler answered, and the call to make when it declined. */
interface Interception<A> {
  readonly replaced: A | undefined
  readonly otherwise: LazyArg<A>
}

/** The handler's answer when it gave one, the call itself when it declined. */
const intercepting = <A>({ otherwise, replaced }: Interception<A>): A =>
  P.isUndefined(replaced) ? otherwise() : replaced

/**
 * A file system's primitive methods with the faults that name them laid over them.
 *
 * @category combinators
 */
export const faultPrimitives = (request: { readonly primitives: Primitives; readonly faults: Faults }): Primitives => {
  const { faults, primitives: base } = request
  return {
    access: (...args) =>
      Effect.suspend(() => intercepting({ replaced: faults.access?.(...args), otherwise: () => base.access(...args) })),
    chmod: (...args) =>
      Effect.suspend(() => intercepting({ replaced: faults.chmod?.(...args), otherwise: () => base.chmod(...args) })),
    chown: (...args) =>
      Effect.suspend(() => intercepting({ replaced: faults.chown?.(...args), otherwise: () => base.chown(...args) })),
    copy: (...args) =>
      Effect.suspend(() => intercepting({ replaced: faults.copy?.(...args), otherwise: () => base.copy(...args) })),
    copyFile: (...args) =>
      Effect.suspend(() =>
        intercepting({ replaced: faults.copyFile?.(...args), otherwise: () => base.copyFile(...args) })
      ),
    link: (...args) =>
      Effect.suspend(() => intercepting({ replaced: faults.link?.(...args), otherwise: () => base.link(...args) })),
    lstat: (...args) =>
      Effect.suspend(() => intercepting({ replaced: faults.lstat?.(...args), otherwise: () => base.lstat(...args) })),
    makeDirectory: (...args) =>
      Effect.suspend(() =>
        intercepting({ replaced: faults.makeDirectory?.(...args), otherwise: () => base.makeDirectory(...args) })
      ),
    makeTempDirectory: (...args) =>
      Effect.suspend(() =>
        intercepting({
          replaced: faults.makeTempDirectory?.(...args),
          otherwise: () => base.makeTempDirectory(...args)
        })
      ),
    makeTempDirectoryScoped: (...args) =>
      Effect.suspend(() =>
        intercepting({
          replaced: faults.makeTempDirectoryScoped?.(...args),
          otherwise: () => base.makeTempDirectoryScoped(...args)
        })
      ),
    makeTempFile: (...args) =>
      Effect.suspend(() =>
        intercepting({ replaced: faults.makeTempFile?.(...args), otherwise: () => base.makeTempFile(...args) })
      ),
    makeTempFileScoped: (...args) =>
      Effect.suspend(() =>
        intercepting({
          replaced: faults.makeTempFileScoped?.(...args),
          otherwise: () => base.makeTempFileScoped(...args)
        })
      ),
    open: (...args) =>
      Effect.suspend(() => intercepting({ replaced: faults.open?.(...args), otherwise: () => base.open(...args) })),
    readDirectory: (...args) =>
      Effect.suspend(() =>
        intercepting({ replaced: faults.readDirectory?.(...args), otherwise: () => base.readDirectory(...args) })
      ),
    readDirectoryEntries: (...args) =>
      Effect.suspend(() =>
        intercepting({
          replaced: faults.readDirectoryEntries?.(...args),
          otherwise: () => base.readDirectoryEntries(...args)
        })
      ),
    readFile: (...args) =>
      Effect.suspend(() =>
        intercepting({ replaced: faults.readFile?.(...args), otherwise: () => base.readFile(...args) })
      ),
    readLink: (...args) =>
      Effect.suspend(() =>
        intercepting({ replaced: faults.readLink?.(...args), otherwise: () => base.readLink(...args) })
      ),
    realPath: (...args) =>
      Effect.suspend(() =>
        intercepting({ replaced: faults.realPath?.(...args), otherwise: () => base.realPath(...args) })
      ),
    remove: (...args) =>
      Effect.suspend(() => intercepting({ replaced: faults.remove?.(...args), otherwise: () => base.remove(...args) })),
    rename: (...args) =>
      Effect.suspend(() => intercepting({ replaced: faults.rename?.(...args), otherwise: () => base.rename(...args) })),
    stat: (...args) =>
      Effect.suspend(() => intercepting({ replaced: faults.stat?.(...args), otherwise: () => base.stat(...args) })),
    symlink: (...args) =>
      Effect.suspend(() =>
        intercepting({ replaced: faults.symlink?.(...args), otherwise: () => base.symlink(...args) })
      ),
    truncate: (...args) =>
      Effect.suspend(() =>
        intercepting({ replaced: faults.truncate?.(...args), otherwise: () => base.truncate(...args) })
      ),
    utimes: (...args) =>
      Effect.suspend(() => intercepting({ replaced: faults.utimes?.(...args), otherwise: () => base.utimes(...args) })),
    watch: (...args) =>
      Stream.suspend(() => intercepting({ replaced: faults.watch?.(...args), otherwise: () => base.watch(...args) })),
    writeFile: (...args) =>
      Effect.suspend(() =>
        intercepting({ replaced: faults.writeFile?.(...args), otherwise: () => base.writeFile(...args) })
      )
  }
}

/** The methods `FileSystem.make` derives from the primitives. */
type Derived = Pick<FileSystem.FileSystem, "exists" | "glob" | "readFileString" | "sink" | "stream" | "writeFileString">

/** The derived methods of a made file system with the faults that name them laid over them. */
const faultedDerived = (request: { readonly made: FileSystem.FileSystem; readonly faults: Faults }): Derived => {
  const { faults, made } = request
  return {
    exists: (...args) =>
      Effect.suspend(() => intercepting({ replaced: faults.exists?.(...args), otherwise: () => made.exists(...args) })),
    glob: (...args) =>
      Effect.suspend(() => intercepting({ replaced: faults.glob?.(...args), otherwise: () => made.glob(...args) })),
    readFileString: (...args) =>
      Effect.suspend(() =>
        intercepting({ replaced: faults.readFileString?.(...args), otherwise: () => made.readFileString(...args) })
      ),
    sink: (...args) =>
      Sink.suspend(() => intercepting({ replaced: faults.sink?.(...args), otherwise: () => made.sink(...args) })),
    stream: (...args) =>
      Stream.suspend(() => intercepting({ replaced: faults.stream?.(...args), otherwise: () => made.stream(...args) })),
    writeFileString: (...args) =>
      Effect.suspend(() =>
        intercepting({ replaced: faults.writeFileString?.(...args), otherwise: () => made.writeFileString(...args) })
      )
  }
}

/**
 * A made file system with the faults on its derived methods laid over them.
 *
 * @category combinators
 */
export const faultDerived = (request: {
  readonly made: FileSystem.FileSystem
  readonly faults: Faults
}): FileSystem.FileSystem => {
  return FileSystem.FileSystem.of({ ...request.made, ...faultedDerived(request) })
}
