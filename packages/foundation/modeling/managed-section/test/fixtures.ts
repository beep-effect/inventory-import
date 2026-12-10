import { assert } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { CommentStyle } from "@beep/managed-section/CommentStyle"
import type { Section } from "@beep/managed-section/Section"
import { SectionId } from "@beep/managed-section/Section"
import type { SectionRenderError } from "@beep/managed-section/SectionDialect"
import { SectionDialect } from "@beep/managed-section/SectionDialect"
import type { SectionParseError } from "@beep/managed-section/SectionDocument"
import { SectionDocument } from "@beep/managed-section/SectionDocument"

export const expectRender = (result: Result.Result<string, SectionRenderError>): string => {
  if (!Result.isSuccess(result)) {
    assert.fail(`expected a rendered section, got ${result.failure.reason}`)
  }
  return result.success
}

export const expectRenderFailure = (result: Result.Result<string, SectionRenderError>): SectionRenderError => {
  if (!Result.isFailure(result)) {
    assert.fail("expected a render failure")
  }
  return result.failure
}

/** A section identity in the default `#` style. */
export const id = (key: string): SectionId => SectionId.make({ key, commentStyle: CommentStyle.hash })

/** A section in the default `#` style. */
export const section: {
  (key: string, content: string): Section
  (content: string): (key: string) => Section
} = dual(2, (key: string, content: string): Section => id(key).section(content))

export const begin = (key: string): string => `# --- BEGIN ${key} MANAGED SECTION ---`
export const end = (key: string): string => `# --- END ${key} MANAGED SECTION ---`

/** A rendered block as it appears in a document. */
export const block: {
  (key: string, content: string): string
  (content: string): (key: string) => string
} = dual(2, (key: string, content: string): string => A.join([begin(key), content, end(key)], "\n"))

/** Join lines with LF; the trailing newline is explicit at each call site. */
export const lines = (...parts: ReadonlyArray<string>): string => A.join(parts, "\n")

/** Rewrite an LF fixture as CRLF. */
export const crlf = (text: string): string => Str.replace(/\n/g, "\r\n")(text)

export const parse: {
  (text: string, dialect?: SectionDialect): SectionDocument
  (dialect?: SectionDialect): (text: string) => SectionDocument
} = dual(
  (args) => P.isString(args[0]),
  (text: string, dialect: SectionDialect = SectionDialect.default): SectionDocument => {
    const result = SectionDocument.parseResult(text, dialect)
    if (!Result.isSuccess(result)) {
      assert.fail(`expected a parseable document, got ${result.failure.reason} at line ${result.failure.line}`)
    }
    return result.success
  }
)

export const parseFailure: {
  (text: string, dialect?: SectionDialect): SectionParseError
  (dialect?: SectionDialect): (text: string) => SectionParseError
} = dual(
  (args) => P.isString(args[0]),
  (text: string, dialect: SectionDialect = SectionDialect.default): SectionParseError => {
    const result = SectionDocument.parseResult(text, dialect)
    if (!Result.isFailure(result)) {
      assert.fail("expected the document to be rejected")
    }
    return result.failure
  }
)
