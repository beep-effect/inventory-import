/**
 * Rendering of GitHub Actions workflow commands (`::name key=value::message`).
 *
 * **Details**
 *
 * {@link WorkflowCommand} applies the runner's escaping rules to command
 * properties and messages, and {@link AnnotationProperties} models the title and
 * source location carried by `notice`, `warning` and `error` annotations.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, flow, pipe } from "effect/Function"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "./internal/identity.ts"

/**
 * The title and source location of a GitHub Actions notice, warning or error annotation.
 *
 * **Details**
 *
 * The field names here are the readable ones; GitHub's wire protocol uses
 * abbreviations (`line`, `col`) that this module maps on the way out, so a
 * caller never has to remember which of the six is abbreviated.
 *
 * **Example** (Validate annotation properties)
 *
 * ```ts
 * import * as S from "effect/Schema";
 * import { AnnotationProperties } from "@beep/github-commands/WorkflowCommand";
 *
 * S.is(AnnotationProperties)({ file: "src/main.ts", startLine: 12 }) // => true
 * AnnotationProperties.make({ title: "Build" }).title // => "Build"
 * ```
 *
 * @see {@link AnnotationProperties.Encoded} for the plain object accepted by the annotation helpers
 * @category models
 */
export class AnnotationProperties extends S.Opaque<AnnotationProperties, { readonly brand: unique symbol }>()(
  S.Struct({
    /** A short title shown above the annotation. */
    title: S.optionalKey(S.String).pipe(S.annotateKey({ description: "A short title shown above the annotation." })),
    /** Repository-relative path of the annotated file. */
    file: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Repository-relative path of the annotated file." })
    ),
    /** First annotated line, 1-based. */
    startLine: S.optionalKey(S.Finite).pipe(S.annotateKey({ description: "First annotated line, 1-based." })),
    /** Last annotated line, 1-based. */
    endLine: S.optionalKey(S.Finite).pipe(S.annotateKey({ description: "Last annotated line, 1-based." })),
    /** First annotated column, 1-based. */
    startColumn: S.optionalKey(S.Finite).pipe(S.annotateKey({ description: "First annotated column, 1-based." })),
    /** Last annotated column, 1-based. */
    endColumn: S.optionalKey(S.Finite).pipe(S.annotateKey({ description: "Last annotated column, 1-based." }))
  }).pipe(
    $I.annotate("AnnotationProperties", {
      description: "The title and source location of a GitHub Actions notice, warning or error annotation."
    })
  )
) {}

export declare namespace AnnotationProperties {
  /**
   * The plain, unbranded annotation properties accepted by the workflow
   * command helpers.
   *
   * **Details**
   *
   * The helpers take this structural shape rather than the branded decoded
   * type, so a caller can pass an object literal without decoding it first. A
   * decoded {@link AnnotationProperties} is assignable to it.
   *
   * **Example** (Pass an object literal to a command helper)
   *
   * ```ts
   * import type { AnnotationProperties } from "@beep/github-commands/WorkflowCommand";
   * import { WorkflowCommand } from "@beep/github-commands/WorkflowCommand";
   *
   * const properties: AnnotationProperties.Encoded = { file: "src/main.ts", startLine: 12 };
   * WorkflowCommand.error("failed", properties) // => "::error file=src/main.ts,line=12::failed"
   * ```
   *
   * @see {@link AnnotationProperties} for the schema that validates the title and source location
   * @category models
   */
  export interface Encoded {
    readonly title?: string
    readonly file?: string
    readonly startLine?: number
    readonly endLine?: number
    readonly startColumn?: number
    readonly endColumn?: number
  }
}

/** Property values the runner accepts on a command. */
type CommandProperties = R.ReadonlyRecord<string, string | number | boolean | undefined>

/**
 * Escape a command's message.
 *
 * **Gotchas**
 *
 * The percent sign is replaced **first**, and the order is load-bearing: doing
 * it last would re-escape the `%` of an escape sequence this function just
 * produced, turning `%0A` into `%250A`.
 */
const escapeMessage = flow(Str.replaceAll("%", "%25"), Str.replaceAll("\r", "%0D"), Str.replaceAll("\n", "%0A"))

/**
 * Escape a property value.
 *
 * **Gotchas**
 *
 * Everything a message escapes, plus `:` and `,` — the two characters that
 * delimit the property list and terminate it. An unescaped one truncates the
 * command or lets a value be read as a new property.
 */
const escapeProperty = flow(escapeMessage, Str.replaceAll(":", "%3A"), Str.replaceAll(",", "%2C"))

/** Map the readable fields of {@link AnnotationProperties.Encoded} onto GitHub's abbreviated wire names. */
const annotation = (properties: AnnotationProperties.Encoded | undefined): CommandProperties => ({
  title: properties?.title,
  file: properties?.file,
  line: properties?.startLine,
  endLine: properties?.endLine,
  col: properties?.startColumn,
  endColumn: properties?.endColumn
})

/** The data-first and data-last signatures for {@link AnnotationProperties.Encoded} shared by `notice`, `warning` and `error`. */
interface AnnotationCommand {
  (message: string, properties?: AnnotationProperties.Encoded): string
  (properties?: AnnotationProperties.Encoded): (message: string) => string
}

/** Build an annotation command (`notice`, `warning`, `error`) with {@link WorkflowCommand.render}. */
const annotationCommand = (name: "notice" | "warning" | "error"): AnnotationCommand =>
  dual(
    (args) => P.isString(args[0]),
    (message: string, properties?: AnnotationProperties.Encoded): string =>
      WorkflowCommand.render(name, annotation(properties), message)
  )

/**
 * The GitHub Actions workflow-command wire protocol: `::name key=value::message`.
 *
 * **Details**
 *
 * **Pure.** This module renders strings and nothing else — it performs no IO
 * and holds no service — which is what makes the escaping rules testable
 * without a runner, and what lets a non-Actions consumer reuse the protocol.
 * Writing a rendered command to stdout is the caller's job (`@effected/github-actions` does it).
 *
 * The escaping is the whole point of the module. A message carrying a raw
 * newline does not merely render oddly: the runner reads the text after it as
 * a **new command**, so an unescaped log line is a command-injection vector.
 *
 * **Example** (Render an error annotation with a source location)
 *
 * ```ts
 * import { WorkflowCommand } from "@beep/github-commands/WorkflowCommand";
 *
 * WorkflowCommand.error("build failed", { file: "src/main.ts", startLine: 12 }) // => "::error file=src/main.ts,line=12::build failed"
 * ```
 *
 * @see {@link WorkflowCommand.render} for the shared renderer for command messages and properties
 * @category formatting
 */
export class WorkflowCommand {
  private constructor() {}

  /**
   * Render an arbitrary command: `::name key=value::message`, with the message and
   * property values escaped. The primitive every other member uses.
   *
   * **Details**
   *
   * The property type is written out structurally rather than as the module's
   * `CommandProperties` alias: an internal named type on a `@public` signature
   * fails the API Extractor gate, and neither an `@internal` tag nor a second
   * alias helps — only inlining does.
   *
   * **Gotchas**
   *
   * Properties whose value is `undefined` are omitted.
   *
   * Use a name the runner registers (`error`, `warning`, `notice`, `debug`, `group`, `endgroup`, `add-mask` and the
   * rest of its list). The runner tries its V2 parser first and, if the name is not registered, rejects the line, and
   * its legacy parser then reads the line for `##[` ANYWHERE in it: a `##[` in the data of a command with an
   * unregistered name is therefore a command. {@link CommandNeutralizer} is the tool for text that is only data.
   *
   * @category formatting
   */
  static readonly render: {
    /**
     * Data-first: the command name, its properties and the message.
     *
     * **Example** (Escape message and property delimiters)
     *
     * ```ts
     * import { WorkflowCommand } from "@beep/github-commands/WorkflowCommand";
     *
     * WorkflowCommand.render("notice", { title: "API: v1", file: undefined }, "50%\nready") // => "::notice title=API%3A v1::50%25%0Aready"
     * ```
     */
    (name: string, properties: R.ReadonlyRecord<string, string | number | boolean | undefined>, message: string): string
    /**
     * Data-last: the properties and the message first, for a pipe over the command name.
     *
     * **Example** (Render a notice in a pipe)
     *
     * ```ts
     * import { WorkflowCommand } from "@beep/github-commands/WorkflowCommand";
     * import { pipe } from "effect/Function";
     *
     * pipe("notice", WorkflowCommand.render({ title: "API: v1" }, "50%\nready")) // => "::notice title=API%3A v1::50%25%0Aready"
     * ```
     */
    (
      properties: R.ReadonlyRecord<string, string | number | boolean | undefined>,
      message: string
    ): (name: string) => string
  } = dual(
    3,
    (
      name: string,
      properties: R.ReadonlyRecord<string, string | number | boolean | undefined>,
      message: string
    ): string => {
      const rendered = pipe(
        R.toEntries(properties),
        A.flatMap(([key, value]) => (P.isUndefined(value) ? [] : [`${key}=${escapeProperty(String(value))}`])),
        A.join(",")
      )
      const head = Str.isEmpty(rendered) ? `::${name}::` : `::${name} ${rendered}::`
      return `${head}${escapeMessage(message)}`
    }
  )

  /**
   * Render a `::debug::` message, shown only when `ACTIONS_STEP_DEBUG` is enabled.
   *
   * **Example** (Render a debug message)
   *
   * ```ts
   * import { WorkflowCommand } from "@beep/github-commands/WorkflowCommand";
   *
   * WorkflowCommand.debug("trace") // => "::debug::trace"
   * ```
   *
   * @category formatting
   */
  static debug(message: string): string {
    return WorkflowCommand.render("debug", {}, message)
  }

  /**
   * Render a `::notice::` message with optional source annotation.
   *
   * **Example** (Render a notice with a title)
   *
   * ```ts
   * import { WorkflowCommand } from "@beep/github-commands/WorkflowCommand";
   *
   * WorkflowCommand.notice("ready", { title: "Build" }) // => "::notice title=Build::ready"
   * ```
   *
   * @see {@link AnnotationProperties.Encoded} for the optional title and source location
   * @category formatting
   */
  static readonly notice: {
    (message: string, properties?: AnnotationProperties.Encoded): string
    (properties?: AnnotationProperties.Encoded): (message: string) => string
  } = annotationCommand("notice")

  /**
   * Render a `::warning::` message with optional source annotation.
   *
   * **Example** (Render a warning at a source column)
   *
   * ```ts
   * import { WorkflowCommand } from "@beep/github-commands/WorkflowCommand";
   *
   * WorkflowCommand.warning("deprecated", { startColumn: 3 }) // => "::warning col=3::deprecated"
   * ```
   *
   * @see {@link AnnotationProperties.Encoded} for the optional title and source location
   * @category formatting
   */
  static readonly warning: {
    (message: string, properties?: AnnotationProperties.Encoded): string
    (properties?: AnnotationProperties.Encoded): (message: string) => string
  } = annotationCommand("warning")

  /**
   * Render a `::error::` message with optional source annotation.
   *
   * **Example** (Render an error at a source line)
   *
   * ```ts
   * import { WorkflowCommand } from "@beep/github-commands/WorkflowCommand";
   *
   * WorkflowCommand.error("failed", { startLine: 12 }) // => "::error line=12::failed"
   * ```
   *
   * @see {@link AnnotationProperties.Encoded} for the optional title and source location
   * @category formatting
   */
  static readonly error: {
    (message: string, properties?: AnnotationProperties.Encoded): string
    (properties?: AnnotationProperties.Encoded): (message: string) => string
  } = annotationCommand("error")

  /**
   * Render `::group::` to open a collapsible section in the runner log.
   *
   * **Example** (Open a named log group)
   *
   * ```ts
   * import { WorkflowCommand } from "@beep/github-commands/WorkflowCommand";
   *
   * WorkflowCommand.group("Build") // => "::group::Build"
   * ```
   *
   * @see {@link WorkflowCommand.endGroup} for the command that closes this section
   * @category formatting
   */
  static group(name: string): string {
    return WorkflowCommand.render("group", {}, name)
  }

  /**
   * Render `::endgroup::` to close the innermost open group.
   *
   * **Example** (Close the current log group)
   *
   * ```ts
   * import { WorkflowCommand } from "@beep/github-commands/WorkflowCommand";
   *
   * WorkflowCommand.endGroup() // => "::endgroup::"
   * ```
   *
   * @see {@link WorkflowCommand.group} for the command that opens a section
   * @category formatting
   */
  static endGroup(): string {
    return WorkflowCommand.render("endgroup", {}, "")
  }

  /**
   * Render `::add-mask::` to register a value for redaction in the runner log.
   *
   * **Example** (Render a redaction registration)
   *
   * ```ts
   * import { WorkflowCommand } from "@beep/github-commands/WorkflowCommand";
   *
   * WorkflowCommand.addMask("secret") // => "::add-mask::secret"
   * ```
   *
   * @category formatting
   */
  static addMask(value: string): string {
    return WorkflowCommand.render("add-mask", {}, value)
  }
}
