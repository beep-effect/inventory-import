/**
 * Reads a value shown once in the dedicated agent browser over DevTools, blurred before it is read and concealed
 * once the vault holds it. The value travels from the page to this process only.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import * as Socket from "effect/socket/Socket"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { $I } from "../../internal/identity.ts"
import { secretFailure } from "./SecretCapture.rules.ts"
import type { PageCapture } from "./SecretCapture.schema.ts"
import { DevToolsPage } from "./SecretCapture.schema.ts"

/**
 * The DevTools endpoint of the dedicated agent browser.
 *
 * @category services
 */
export interface DevToolsShape {
  /** The open page targets. */
  readonly pages: Effect.Effect<ReadonlyArray<DevToolsPage>, RepoError>
  /** Evaluate one expression in a page and return its JSON value, unread. */
  readonly evaluate: (input: {
    readonly page: DevToolsPage
    readonly expression: Redacted.Redacted<string>
  }) => Effect.Effect<unknown, RepoError>
}

/**
 * The DevTools connection to the running agent browser.
 *
 * @category services
 */
export class DevTools extends Context.Service<DevTools, DevToolsShape>()($I.id("DevTools")) {}

/**
 * Reads and conceals a value displayed once in one open tab.
 *
 * @category services
 */
export interface PageSecretSourceShape {
  /** Blur the one element the selector matches, then read its value. */
  readonly read: (request: PageCapture) => Effect.Effect<Redacted.Redacted<string>, RepoError>
  /** Replace every copy of the value in the page once the vault holds it. */
  readonly conceal: (input: {
    readonly request: PageCapture
    readonly value: Redacted.Redacted<string>
  }) => Effect.Effect<void, RepoError>
}

/**
 * The page route of blind capture.
 *
 * @category services
 */
export class PageSecretSource extends Context.Service<PageSecretSource, PageSecretSourceShape>()(
  $I.id("PageSecretSource")
) {}

/**
 * The page-side reader. It blurs the element and stops selection before it reads the field value or text.
 *
 * @category constants
 */
export const readInPage = `(selector) => {
  const found = document.querySelectorAll(selector);
  if (found.length === 0) return { kind: "None" };
  if (found.length > 1) return { kind: "Many" };
  const element = found[0];
  element.style.setProperty("filter", "blur(24px)", "important");
  element.style.setProperty("user-select", "none", "important");
  const shown = typeof element.value === "string" ? element.value : (element.textContent ?? "");
  return { kind: "One", value: shown.trim() };
}`

/**
 * The page-side concealer. It replaces the value in text, attributes and field values and counts the replacements.
 *
 * @category constants
 */
export const concealInPage = `(selector, value) => {
  const mask = "[stored in 1Password]";
  let replaced = 0;
  const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (node.nodeValue.includes(value)) { node.nodeValue = node.nodeValue.split(value).join(mask); replaced++; }
  }
  for (const element of document.querySelectorAll("*")) {
    for (const attribute of Array.from(element.attributes)) {
      if (attribute.value.includes(value)) { element.setAttribute(attribute.name, attribute.value.split(value).join(mask)); replaced++; }
    }
    if (typeof element.value === "string" && element.value.includes(value)) { element.value = element.value.split(value).join(mask); replaced++; }
  }
  for (const element of document.querySelectorAll(selector)) {
    element.style.setProperty("filter", "blur(24px)", "important");
  }
  return { kind: "Concealed", replaced };
}`

const PageAnswer = S.Union([
  S.Struct({
    kind: S.tag("One"),
    value: S.RedactedFromValue(S.String.check(S.isPattern(/^\P{Cc}+$/u), S.isMinLength(5), S.isMaxLength(4096)))
  }),
  S.Struct({ kind: S.tag("None") }),
  S.Struct({ kind: S.tag("Many") }),
  S.Struct({ kind: S.tag("Concealed"), replaced: S.Int.check(S.isGreaterThan(0)) })
]).pipe(
  S.toTaggedUnion("kind"),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)

const JsonText = S.fromJsonString(S.String).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)

const pageCall = (input: { readonly fn: string; readonly args: ReadonlyArray<string> }) =>
  Effect.forEach(input.args, (arg) => JsonText.encodeEffect(arg), { concurrency: 1 }).pipe(
    Effect.map((encoded) => Redacted.make(`(${input.fn})(${A.join(encoded, ", ")})`))
  )

const onePage = (prefix: string) => (pages: ReadonlyArray<DevToolsPage>) => {
  const matching = A.filter(pages, (page) => Str.startsWith(prefix)(page.url))
  return A.match(matching, {
    onEmpty: () => Effect.fail(RepoError.make(noSingleTab(0))),
    onNonEmpty: ([first, ...rest]) =>
      A.isArrayEmpty(rest) ? Effect.succeed(first) : Effect.fail(RepoError.make(noSingleTab(matching.length)))
  })
}

const noSingleTab = (count: number) => ({
  path: "secrets capture-page",
  message: `${count} open tabs of the agent browser start with the given page; exactly one must. Open the page, close duplicates or give a longer page prefix.`
})

const unreadable = {
  path: "secrets capture-page",
  message:
    "Could not read exactly one element with a single-line value of 5 to 4096 characters. Check the selector, that one tab shows the page and that the value is still shown."
}

/**
 * Blurs, reads and conceals through the DevTools service.
 *
 * @category layers
 */
export const pageSecretSourceLive = Layer.effect(
  PageSecretSource,
  Effect.gen(function* () {
    const devTools = yield* DevTools
    const read: PageSecretSourceShape["read"] = Effect.fnUntraced(function* (
      request: PageCapture
    ): Effect.fn.Return<Redacted.Redacted<string>, RepoError | S.SchemaError> {
      const page = yield* devTools.pages.pipe(Effect.flatMap(onePage(request.page)))
      const expression = yield* pageCall({ fn: readInPage, args: [request.selector] })
      const answer = yield* devTools.evaluate({ page, expression }).pipe(Effect.flatMap(PageAnswer.decodeUnknownEffect))
      if (PageAnswer.guards.One(answer)) return answer.value
      return yield* RepoError.make(unreadable)
    }, secretFailure(unreadable))
    const conceal: PageSecretSourceShape["conceal"] = Effect.fnUntraced(
      function* ({
        request,
        value
      }: Parameters<PageSecretSourceShape["conceal"]>[0]): Effect.fn.Return<void, RepoError | S.SchemaError> {
        const page = yield* devTools.pages.pipe(Effect.flatMap(onePage(request.page)))
        const expression = yield* pageCall({ fn: concealInPage, args: [request.selector, Redacted.value(value)] })
        const answer = yield* devTools
          .evaluate({ page, expression })
          .pipe(Effect.flatMap(PageAnswer.decodeUnknownEffect))
        if (!PageAnswer.guards.Concealed(answer))
          return yield* RepoError.make({ path: "secrets capture-page", message: "The page was not concealed." })
      },
      secretFailure({
        path: "secrets capture-page",
        message: "1Password holds the value, but the page could not be concealed. Close that tab before any screenshot."
      })
    )
    return PageSecretSource.of({ read, conceal })
  })
)

// literal-case: the DevTools endpoint names its target kind
const isPageTarget = S.is(S.Literal("page"))

const PagesAnswer = DevToolsPage.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

const EvaluateReply = S.fromJsonString(
  S.Struct({
    id: S.tag(1),
    result: S.Struct({
      result: S.Struct({ value: S.Unknown.pipe(S.optionalKey) }),
      exceptionDetails: S.Unknown.pipe(S.optionalKey)
    })
  })
).pipe(
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

const EvaluateRequest = S.fromJsonString(
  S.Struct({
    id: S.tag(1),
    // literal-case: the Chrome DevTools Protocol names this method.
    method: S.tag("Runtime.evaluate"),
    params: S.Struct({
      expression: S.RedactedFromValue(S.String),
      returnByValue: S.Boolean,
      awaitPromise: S.Boolean
    })
  })
).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)

const browserUnavailable = {
  path: "secrets capture-page",
  message:
    "The agent browser's DevTools did not answer. Start inventory-import-agent-chrome.service and open the page first (agent-sign-in skill)."
}

const activePort = Effect.gen(function* () {
  const home = yield* Config.String("HOME")
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const written = yield* fs.readFileString(
    path.join(home, ".local", "share", "inventory-import-agent-chrome", "chrome", "DevToolsActivePort")
  )
  const port = A.head(Str.split("\n")(written))
  if (O.isNone(port) || !/^[0-9]{1,5}$/u.test(port.value)) return yield* RepoError.make(browserUnavailable)
  return port.value
})

const replyOf = Effect.fnUntraced(function* (
  pull: Effect.Effect<A.NonEmptyReadonlyArray<string>, Socket.SocketError>
): Effect.fn.Return<unknown, RepoError | Socket.SocketError> {
  while (true) {
    const frames = yield* pull
    const reply = A.findFirst(frames, (frame) => O.isSome(EvaluateReply.decodeUnknownOption(frame)))
    if (O.isSome(reply)) {
      const decoded = EvaluateReply.decodeUnknownOption(reply.value)
      if (O.isNone(decoded) || decoded.value.result.exceptionDetails !== undefined)
        return yield* RepoError.make(browserUnavailable)
      return decoded.value.result.result.value
    }
  }
})

/**
 * Talks to the dedicated agent browser on the loopback port that Chrome publishes in its profile.
 *
 * @category layers
 */
export const devToolsLive = Layer.effect(
  DevTools,
  Effect.gen(function* () {
    const client = yield* HttpClient.HttpClient
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const constructor = yield* Socket.WebSocketConstructor
    const port = activePort.pipe(
      Effect.provideService(FileSystem.FileSystem, fs),
      Effect.provideService(Path.Path, path)
    )
    const pages: DevToolsShape["pages"] = Effect.gen(function* () {
      const response = yield* client.get(`http://127.0.0.1:${yield* port}/json/list`)
      const targets = yield* response.text.pipe(Effect.flatMap(PagesAnswer.decodeEffect))
      return A.filter(targets, (target) => isPageTarget(target.type))
    }).pipe(Effect.timeout("10 seconds"), secretFailure(browserUnavailable))
    const evaluate: DevToolsShape["evaluate"] = Effect.fnUntraced(
      function* ({
        page,
        expression
      }: Parameters<DevToolsShape["evaluate"]>[0]): Effect.fn.Return<
        unknown,
        | RepoError
        | Socket.SocketError
        | S.SchemaError
        | Config.ConfigError
        | PlatformError.PlatformError
        | HttpClientError.HttpClientError
        | Cause.TimeoutError,
        Scope.Scope
      > {
        const expected = `ws://127.0.0.1:${yield* port}/devtools/page/`
        const address = O.filter(page.webSocketDebuggerUrl, Str.startsWith(expected))
        if (O.isNone(address)) return yield* RepoError.make(browserUnavailable)
        const socket = yield* Socket.makeWebSocket(address.value, { openTimeout: "5 seconds" }).pipe(
          Effect.provideService(Socket.WebSocketConstructor, constructor)
        )
        const pull = yield* Socket.readerString(socket)
        const writer = yield* socket.writer
        yield* EvaluateRequest.encodeEffect({
          id: 1,
          method: "Runtime.evaluate",
          params: { expression, returnByValue: true, awaitPromise: false }
        }).pipe(Effect.flatMap(writer.write))
        return yield* replyOf(pull)
      },
      Effect.scoped,
      Effect.timeout("15 seconds"),
      secretFailure(browserUnavailable)
    )
    return DevTools.of({ pages, evaluate })
  })
)
