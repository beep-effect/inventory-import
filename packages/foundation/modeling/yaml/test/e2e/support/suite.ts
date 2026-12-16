/**
 * Test data loader for the official yaml-test-suite.
 *
 * Reads raw fixture files from the vendored yaml-test-suite corpus among the
 * package's fixtures (pinned to one data release, which its notes name), as bytes, so no line ending is rewritten.
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"

import { trimmed } from "../../../src/internal/text.ts"
import { entriesIn, readText } from "../../support/rawText.ts"

const SUITE_PREFIX = "../../fixtures/yaml-test-suite/"

const caseFileNames = ["===", "in.yaml", "in.json", "out.yaml", "test.event", "error"]

const isCaseId = (name: string): boolean => /^[0-9A-Z]{4}$/.test(name)

const caseFilesIn = (folder: string): ReadonlyArray<readonly [string, string]> =>
  A.flatMap(entriesIn(`test/fixtures/yaml-test-suite/${folder}`), (entry): ReadonlyArray<readonly [string, string]> =>
    entry.folder
      ? caseFilesIn(`${folder}/${entry.name}`)
      : A.contains(caseFileNames, entry.name)
        ? A.of([
            `${SUITE_PREFIX}${folder}/${entry.name}`,
            readText(`test/fixtures/yaml-test-suite/${folder}/${entry.name}`)
          ] as const)
        : []
  )

const caseFilesWithoutSymlinkIndexes: Record<string, string> = R.fromEntries(
  A.flatMap(
    A.filter(entriesIn("test/fixtures/yaml-test-suite"), (entry) => entry.folder && isCaseId(entry.name)),
    (entry: { readonly name: string }) => caseFilesIn(entry.name)
  )
)

/** A single yaml-test-suite test case. */
export interface TestCase {
  /** Expected parse event stream from `test.event`, when the case has one. */
  readonly events: O.Option<string>
  /** 4-character test ID (e.g., "229Q"). */
  readonly id: string
  /** True if the `error` file is present (YAML should be rejected). */
  readonly isError: boolean
  /** True if `in.json` contains multiple top-level JSON values (multi-document stream). */
  readonly isMultiDocument: boolean
  /** Parsed expected JSON output, when `in.json` exists. */
  readonly json: O.Option<unknown>
  /** Human-readable test name from the `===` file. */
  readonly name: string
  /** Expected re-serialized YAML, when `out.yaml` exists. */
  readonly outYaml: O.Option<string>
  /** Raw YAML input from `in.yaml`. */
  readonly yaml: string
}

interface ParsedJson {
  readonly isMultiDocument: boolean
  readonly value: unknown
}

interface CompositeScan {
  readonly depth: MutableRef.MutableRef<number>
  readonly inString: MutableRef.MutableRef<boolean>
  readonly isEscaped: MutableRef.MutableRef<boolean>
}

const isWhitespace: {
  (src: string, i: number): boolean
  (i: number): (src: string) => boolean
} = dual(2, (src: string, i: number): boolean => /\s/.test(Str.slice(i, i + 1)(src)))

const skipWhitespace: {
  (src: string, i: number): number
  (i: number): (src: string) => number
} = dual(2, (src: string, i: number): number => {
  let j = i
  while (j < src.length && isWhitespace(src, j)) j++
  return j
})

const stepInString: {
  (state: CompositeScan, c: string | undefined): void
  (c: string | undefined): (state: CompositeScan) => void
} = dual(2, (state: CompositeScan, c: string | undefined): void => {
  if (MutableRef.get(state.isEscaped)) MutableRef.set(state.isEscaped, false)
  else if (c === "\\") MutableRef.set(state.isEscaped, true)
  else if (c === '"') MutableRef.set(state.inString, false)
})

const stepOutsideString: {
  (state: CompositeScan, c: string | undefined): boolean
  (c: string | undefined): (state: CompositeScan) => boolean
} = dual(2, (state: CompositeScan, c: string | undefined): boolean => {
  if (c === '"') {
    MutableRef.set(state.inString, true)
    return false
  }
  if (c === "{" || c === "[") {
    MutableRef.increment(state.depth)
    return false
  }
  if (c !== "}" && c !== "]") return false
  MutableRef.decrement(state.depth)
  return MutableRef.get(state.depth) === 0
})

const compositeEnd: {
  (src: string, start: number): number
  (start: number): (src: string) => number
} = dual(2, (src: string, start: number): number => {
  const state: CompositeScan = {
    depth: MutableRef.make(0),
    inString: MutableRef.make(false),
    isEscaped: MutableRef.make(false)
  }
  for (let i = start; i < src.length; i++) {
    const c = src[i]
    if (MutableRef.get(state.inString)) stepInString(state, c)
    else if (stepOutsideString(state, c)) return i + 1
  }
  return -1
})

const quotedEnd: {
  (src: string, start: number): number
  (start: number): (src: string) => number
} = dual(2, (src: string, start: number): number => {
  let i = start + 1
  while (i < src.length) {
    if (src[i] === "\\" && i + 1 < src.length) {
      i += 2
    } else if (src[i] === '"') {
      return i + 1
    } else {
      i++
    }
  }
  return i
})

const bareEnd: {
  (src: string, start: number): number
  (start: number): (src: string) => number
} = dual(2, (src: string, start: number): number => {
  let i = start
  while (i < src.length && !isWhitespace(src, i)) i++
  return i
})

const valueEnd: {
  (src: string, start: number): number
  (start: number): (src: string) => number
} = dual(2, (src: string, start: number): number => {
  const ch = src[start]
  if (ch === "{" || ch === "[") return compositeEnd(src, start)
  if (ch === '"') return quotedEnd(src, start)
  return bareEnd(src, start)
})

function parseMultiJson(text: string): ParsedJson {
  const values: unknown[] = []
  const src = trimmed(text)
  let i = skipWhitespace(src, 0)

  while (i < src.length) {
    const end = valueEnd(src, i)
    if (end === -1) break
    values.push(Result.getOrThrowWith(UnknownValue.FromJson.decodeUnknownResult(Str.slice(i, end)(src)), identity))
    i = skipWhitespace(src, end)
  }

  const isMultiDocument = values.length > 1
  return {
    value: isMultiDocument ? values : values[0],
    isMultiDocument
  }
}

const caseFile: {
  (id: string, file: string): O.Option<string>
  (file: string): (id: string) => O.Option<string>
} = dual(2, (id: string, file: string): O.Option<string> =>
  R.get(caseFilesWithoutSymlinkIndexes, `${SUITE_PREFIX}${id}/${file}`)
)

const loadCase: {
  (id: string, yaml: string): TestCase
  (yaml: string): (id: string) => TestCase
} = dual(2, (id: string, yaml: string): TestCase => {
  const parsed = O.map(caseFile(id, "in.json"), parseMultiJson)
  return {
    id,
    name: O.match(caseFile(id, "==="), { onNone: () => id, onSome: trimmed }),
    yaml,
    events: caseFile(id, "test.event"),
    json: O.flatMap(parsed, (result) => O.fromUndefinedOr(result.value)),
    outYaml: caseFile(id, "out.yaml"),
    isError: O.isSome(caseFile(id, "error")),
    isMultiDocument: O.exists(parsed, (result) => result.isMultiDocument)
  }
})

/**
 * Load all test cases from the yaml-test-suite data directory.
 *
 * Handles both flat test directories (a case id holding its input) and
 * multi-case directories with numbered subdirectories, one per case.
 */
export function loadAllTestCases(): TestCase[] {
  const cases = A.map(
    A.filter(R.toEntries(caseFilesWithoutSymlinkIndexes), ([path]) => Str.endsWith("/in.yaml")(path)),
    ([path, text]) => loadCase(Str.slice(SUITE_PREFIX.length, -"/in.yaml".length)(path), text)
  )
  const found = O.getOrThrowWith(O.liftPredicate(cases, A.isReadonlyArrayNonEmpty), () =>
    Error(`yaml-test-suite not found under ${SUITE_PREFIX}.`)
  )

  return A.sort(
    found,
    Order.make((a: TestCase, b: TestCase) => Str.localeCompare(b.id)(a.id))
  )
}
