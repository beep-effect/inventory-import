// The notes of one release, written from the subjects of its commits: Release.task.ts puts them at the head of the
// notes' file.
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

/**
 * The heading over the commits a patch carries that differ from main's (Benjamin's decision of 2026-11-22, "Accept,
 * and name it"): in the notes, the tag's message and what the command and the deploy guard print.
 */
export const pickedTitle = "Picked with changes"

/** The commit kinds the notes name, in the order they are listed. */
const sections: ReadonlyArray<readonly [string, string]> = [
  ["feat", "Added"],
  ["fix", "Fixed"],
  ["perf", "Faster"],
  ["refactor", "Changed underneath"],
  ["docs", "Documents"],
  ["test", "Tests"],
  ["chore", "Upkeep"]
]

/**
 * The release notes from the subjects of the commits since the last release, grouped by their conventional type. A
 * subject that has none is listed under "Other"; a merge's subject is left out (its commits are listed).
 *
 * @example notesOf({ tag: "v0.7.0", date: "2026-11-22", subjects: ["feat: a staging stage", "fix(ui): the key"] })
 * // "## v0.7.0 — 2026-11-22\n\nAdded\n\n- a staging stage\n\nFixed\n\n- the key\n"
 */
export const notesOf = (input: {
  readonly tag: string
  readonly date: string
  readonly subjects: ReadonlyArray<string>
  /** Each commit that was picked from main with changes, as the release names it. */
  readonly changed?: ReadonlyArray<string>
}): string => {
  const kept = A.filter(input.subjects, (subject) => !Str.startsWith("Merge ")(subject))
  const typed = A.map(kept, (subject) =>
    O.match(Str.match(/^([a-z]+)(?:\([^)]*\))?!?: (.+)$/)(subject), {
      onNone: () => ({ type: "other", text: subject }),
      onSome: (found) => ({ type: `${found[1]}`, text: `${found[2]}` })
    })
  )
  const known = A.map(sections, ([type]) => type)
  const groups = A.append(
    A.map(sections, ([type, title]) => [title, A.filter(typed, (one) => one.type === type)] as const),
    ["Other", A.filter(typed, (one) => !A.contains(known, one.type))] as const
  )
  const listed = A.filter(groups, ([, commits]) => A.isReadonlyArrayNonEmpty(commits))
  const body = A.isReadonlyArrayNonEmpty(listed)
    ? A.join(
        A.map(
          listed,
          ([title, commits]) =>
            `${title}\n\n${A.join(
              A.map(commits, (one) => `- ${one.text}`),
              "\n"
            )}\n`
        ),
        "\n"
      )
    : "Nothing but the version.\n"
  const changed = input.changed ?? []
  const picked = A.isReadonlyArrayNonEmpty(changed)
    ? `\n${pickedTitle}\n\n${A.join(
        A.map(changed, (one) => `- ${one}`),
        "\n"
      )}\n`
    : ""
  return `## ${input.tag} — ${input.date}\n\n${body}${picked}`
}
