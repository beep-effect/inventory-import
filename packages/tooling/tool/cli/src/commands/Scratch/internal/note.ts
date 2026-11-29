// An experiment's note as the text of its file: read out of it, and written. The note's shape is Scratch.task.ts's.
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import { Note } from "../Scratch.task.ts"

/**
 * The head of a `NOTE.md` (the lines between its two `---`) as a note; what does not read as one is none.
 *
 * @category rules
 */
export const readNote = (text: string): O.Option<Note> => {
  // A note saved on Windows, or with a byte-order mark, is the same note.
  const plain = Str.replace(/\r\n?/g, "\n")(Str.replace(/^\uFEFF/, "")(text))
  const head = O.fromNullishOr(/^---\n([\s\S]*?)\n---/.exec(plain)?.[1])
  const fields = O.map(head, (found) =>
    R.fromEntries(
      A.flatMap(Str.split("\n")(found), (line) =>
        O.match(O.fromNullishOr(/^([a-z]+):\s*(.*)$/.exec(line)), {
          onNone: () => A.empty<readonly [string, string]>(),
          onSome: (match) => [[match[1] ?? "", Str.trim(match[2] ?? "")] as const]
        })
      )
    )
  )
  return O.flatMap(fields, (found) =>
    S.decodeUnknownOption(Note)({
      status: O.getOrUndefined(R.get(found, "status")),
      started: O.getOrUndefined(R.get(found, "started")),
      template: O.getOrUndefined(R.get(found, "template")),
      libraries: A.filter(
        A.map(Str.split(",")(O.getOrElse(R.get(found, "libraries"), () => "")), Str.trim),
        (library) => library !== ""
      )
    })
  )
}

/**
 * A new experiment's `NOTE.md`.
 *
 * @category rules
 */
export const noteText = (options: { readonly name: string; readonly note: Note; readonly question: string }): string =>
  A.join(
    [
      "---",
      `status: ${options.note.status}`,
      `started: ${options.note.started}`,
      `template: ${options.note.template}`,
      `libraries: ${A.join(options.note.libraries, ", ")}`,
      "---",
      "",
      `# ${options.name}`,
      "",
      options.question === "" ? "What is this experiment trying to find out? One sentence." : options.question,
      "",
      "## What was tried",
      "",
      "## What was found",
      ""
    ],
    "\n"
  )
