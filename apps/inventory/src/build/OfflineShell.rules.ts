/**
 * Follow the built page's static dependencies, including Vite's separately bundled module workers. Worker
 * imports are relative to the emitted script, and Wasm, data and font URLs are absolute. Only names also
 * present in the client output can become cache entries.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Str from "effect/String"

/**
 * The static assets that the dedicated page can request.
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
}): ReadonlyArray<string> => {
  const visit = (seen: ReadonlyArray<string>): ReadonlyArray<string> => {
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
    const paths = A.map(reached, (file) => file.path)
    return A.every(paths, (path) => A.contains(seen, path)) ? paths : visit(paths)
  }
  return visit([])
}
