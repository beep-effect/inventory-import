/**
 * Read a finished browser build: which files the offline page can ask for, and which files the online site's first
 * screen loads before anything is pressed. Both follow the files' own references, so neither is a list kept by hand.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Str from "effect/String"

/** Follow references from nothing until a round adds no file. `next` answers every file reached from those seen. */
const follow = (next: (seen: ReadonlyArray<string>) => ReadonlyArray<string>): ReadonlyArray<string> => {
  const visit = (seen: ReadonlyArray<string>): ReadonlyArray<string> => {
    const reached = next(seen)
    return A.every(reached, (path) => A.contains(seen, path)) ? reached : visit(reached)
  }
  return visit([])
}

/**
 * The static assets that the offline page can request.
 *
 * **Details**
 *
 * It follows the page's static dependencies, including Vite's separately bundled module workers. Worker imports are
 * relative to the emitted script, and Wasm, data and font URLs are absolute. Only names also present in the client
 * output can become cache entries.
 *
 * @category getters
 */
export const shellFiles = ({
  html,
  serviceWorker,
  files
}: {
  readonly html: string
  readonly serviceWorker: string
  readonly files: ReadonlyArray<{ readonly path: string; readonly text: string }>
}): ReadonlyArray<string> =>
  follow((seen) => {
    const sources = [
      html,
      ...A.map(
        A.filter(files, (file) => A.contains(seen, file.path)),
        (file) => file.text
      )
    ]
    const reached = A.filter(
      files,
      ({ path }) =>
        /^offline-import\/assets\/[\w.-]+-[\w-]{8}\.(?:js|css|woff2|wasm|data)$/.test(path) &&
        (Str.includes(Str.replace(/^offline-import\//, "./")(path))(serviceWorker) ||
          A.some(
            sources,
            (source) =>
              Str.includes(path)(source) || Str.includes(Str.replace(/^offline-import\/assets\//, "./")(path))(source)
          ))
    )
    return A.map(reached, (file) => file.path)
  })

const offlineFolder = Str.startsWith("offline-import/")
// The key's own module imports nothing. The site reads it to ask whether this browser holds offline work.
const offlineModule = /\/@electric-sql\/pglite\/|\/catalog\/local\/src\/|\/src\/web\/Offline\/(?!Index\.data\.ts$)/

/**
 * The files of the online site's first screen that belong to the offline import. A build with any must stop.
 *
 * **Details**
 *
 * The first screen is what the page names (scripts, preloads and styles) and whatever those scripts import at once. A
 * script counts by the modules inside it, whatever its name, so offline code folded into a shared chunk is found too. A
 * file in the offline page's folder always counts. What a screen imports only when it is opened is not followed: the
 * prepare page may ask for the engine.
 *
 * **Gotchas**
 *
 * One offline module is allowed: the storage key's, which the site reads to ask whether this browser holds offline work.
 *
 * @category getters
 */
export const offlineOnFirstScreen = ({
  html,
  files
}: {
  readonly html: string
  readonly files: ReadonlyArray<{
    readonly path: string
    readonly imports: ReadonlyArray<string>
    readonly modules: ReadonlyArray<string>
  }>
}): ReadonlyArray<string> => {
  const first = follow((seen) => {
    const imported = A.flatMap(files, (file) => (A.contains(seen, file.path) ? file.imports : []))
    return A.filter(
      A.map(files, (file) => file.path),
      (path) => Str.includes(`"/${path}"`)(html) || A.contains(imported, path)
    )
  })
  const offline = A.filter(
    files,
    ({ path, modules }) =>
      A.contains(first, path) && (offlineFolder(path) || A.some(modules, (id) => offlineModule.test(id)))
  )
  return A.map(offline, (file) => file.path)
}
