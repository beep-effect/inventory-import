/**
 * The rules that turn one accessibility snapshot into a state of the graph, and add it to the graph once.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js"

import type { RouteTemplate, SnapshotFile, StateId } from "./StateGraph.schema.ts"
import { GraphState, Overlay, StateGraph, Transition } from "./StateGraph.schema.ts"

const digest = (text: string): string => bytesToHex(sha256(utf8ToBytes(text)))

/** Bracketed attributes that change with focus, pointer or the driver's own numbering, never with the page. */
const volatile = /^(?:ref=.*|cursor=.*|active|focused)$/
const bracketed = /\[([^\]]*)\]/g
/** One snapshot line: `- role "name" [attributes]…`, the name optional. Both drivers write this form. */
const node = /^\s*-\s+([A-Za-z]+)(?:\s+"((?:[^"\\]|\\.)*)")?(.*)$/
/** A link's address line, as the Playwright CLI writes it: bare, or in YAML's quotes when it needs them. */
const urlLine = /^\s*-\s+\/url:\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+))\s*$/
/** A path to a file (a download, a sample, an asset) rather than a page. */
const fileEnding = /\.[A-Za-z0-9]{1,5}$/
const overlayRoles = HashSet.make("dialog", "alertdialog", "menu")

const lines = (text: string): ReadonlyArray<string> => Str.split(text, /\r?\n/)
const tokens = (group: string): ReadonlyArray<string> => A.filter(Str.split(group, /[,\s]+/), Str.isNonEmpty)
const groupsOf = (text: string): ReadonlyArray<string> =>
  A.map(A.fromIterable(Str.matchAll(text, bracketed)), ([, group]) => group ?? "")

/** A line with its bracketed attributes kept only where they describe the page, each written `[token]`. */
const steadyLine = (line: string): string => {
  const kept = A.filter(A.flatMap(groupsOf(line), tokens), (token) => !volatile.test(token))
  const bare = Str.trim(pipe(line, Str.replace(bracketed, " ")))
  return A.join([bare, ...A.map(kept, (token) => `[${token}]`)], " ")
}

/**
 * The snapshot with what changes between two looks at one screen taken out
 *
 * **Details**
 *
 * Drops each driver's element references, cursor and focus marks, writes every run of digits as `0` (counts, times,
 * dates and amounts), collapses spaces within a line and drops blank lines. Names, roles and structure (each line's
 * indentation) stay, so two screens that differ in what they hold, or in what holds it, still differ.
 *
 * @category converting
 */
export const normaliseSnapshot = (snapshot: string): string =>
  pipe(
    lines(snapshot),
    A.map((line) => {
      const steady = pipe(steadyLine(line), Str.replace(/\d+/g, "0"), Str.replace(/\s+/g, " "), Str.trim)
      // The indentation says which node holds which: a button inside a group is another screen than one beside it.
      const depth = Str.length(line) - Str.length(Str.trimStart(line))
      return Str.isEmpty(steady) ? steady : `${Str.repeat(" ", depth)}${steady}`
    }),
    A.filter(Str.isNonEmpty),
    A.join("\n")
  )

const unquote = (name: string): string => pipe(name, Str.replace(/\\"/g, '"'), Str.replace(/\\\\/g, "\\"))

interface SnapshotNode {
  readonly role: string
  readonly name: string
  readonly rest: string
}

const hasMark = (input: { readonly attributes: string; readonly mark: string }): boolean =>
  A.some(
    A.flatMap(groupsOf(input.attributes), tokens),
    (token) => token === input.mark || token === `${input.mark}=true`
  )

/** A tab that is selected, or a toggle button that is pressed: the view a tab group or a toggle group shows. */
const isChosenView = (entry: SnapshotNode): boolean =>
  Str.isNonEmpty(entry.name) &&
  ((entry.role === "tab" && hasMark({ attributes: entry.rest, mark: "selected" })) ||
    (entry.role === "button" && hasMark({ attributes: entry.rest, mark: "pressed" })))

const idSegment = [
  /^\d+$/,
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  /^(?=.*\d)[0-9a-f]{8,}$/i,
  /^(?=.*\d)(?=.*[A-Za-z])[A-Za-z0-9_-]{16,}$/
]

/**
 * Whether one segment of a path is an id (digits, a UUID, a long hex or token) rather than a word of a route
 *
 * @category predicates
 */
export const isIdSegment = (segment: string): boolean => A.some(idSegment, (pattern) => pattern.test(segment))

const segmentsOf = (path: string): ReadonlyArray<string> => A.filter(Str.split(path, "/"), Str.isNonEmpty)
const isParameter = Str.startsWith(":")

interface Fit {
  readonly template: RouteTemplate
  readonly fixed: number
}
const byMostFixed = Order.flip(Order.mapInput(Order.Number, (fit: Fit) => fit.fixed))

/**
 * The route template of a path
 *
 * **Details**
 *
 * The query and fragment are dropped. A known template with the same number of segments, whose fixed segments all
 * agree, is used; of several, the one with the most fixed segments. Otherwise each segment that reads as an id (all
 * digits, a UUID, a long hex or mixed token) becomes `:id`.
 *
 * @category converting
 */
export const routeTemplate = (input: {
  readonly path: string
  readonly templates: ReadonlyArray<RouteTemplate>
}): RouteTemplate => {
  const bare = O.getOrElse(A.head(Str.split(input.path, /[?#]/)), () => input.path)
  const segments = segmentsOf(bare)
  const fits = A.getSomes(
    A.map(input.templates, (template): O.Option<Fit> => {
      const parts = segmentsOf(template)
      const agrees =
        parts.length === segments.length &&
        A.every(A.zip(parts, segments), ([part, segment]) => isParameter(part) || part === segment)
      return agrees ? O.some({ template, fixed: A.length(A.filter(parts, (part) => !isParameter(part))) }) : O.none()
    })
  )
  return pipe(
    A.head(A.sort(fits, byMostFixed)),
    O.map((fit) => fit.template),
    O.getOrElse(
      () =>
        `/${A.join(
          A.map(segments, (segment) => (isIdSegment(segment) ? ":id" : segment)),
          "/"
        )}`
    )
  )
}

const nodeOf = (line: string): O.Option<SnapshotNode> =>
  O.map(O.fromNullishOr(node.exec(line)), ([, role, name, rest]) => ({
    role: role ?? "",
    name: unquote(name ?? ""),
    rest: rest ?? ""
  }))

/**
 * What one snapshot says about its screen: the overlay open, the selected tabs and the addresses it links to
 *
 * **Details**
 *
 * The overlay is the last dialog, alert dialog or menu in the snapshot, the one drawn on top. The tabs are the
 * selected tabs and the pressed toggle buttons, each name with its digits written as `0`, so a count beside a view's
 * name does not make another state. Links are read from
 * the `/url:` lines the Playwright CLI writes under a link; a driver whose snapshot carries no address gives none.
 *
 * @category getters
 */
export const readSnapshot = (
  snapshot: string
): {
  readonly overlay: O.Option<Overlay>
  readonly tabs: ReadonlyArray<string>
  readonly links: ReadonlyArray<string>
} => {
  const all = lines(snapshot)
  const nodes = A.getSomes(A.map(all, nodeOf))
  const overlay = O.map(
    A.findLast(nodes, (entry) => HashSet.has(overlayRoles, entry.role)),
    (entry) => Overlay.make({ role: entry.role, name: entry.name })
  )
  const tabs = pipe(
    nodes,
    A.filter(isChosenView),
    A.map((entry) => pipe(entry.name, Str.replace(/\d+/g, "0"))),
    A.dedupe,
    A.sort(Order.String)
  )
  const links = A.getSomes(
    A.map(all, (line) =>
      O.flatMap(O.fromNullishOr(urlLine.exec(line)), ([, double, single, bare]) =>
        O.fromNullishOr(double === undefined ? (single ?? bare) : unquote(double))
      )
    )
  )
  return { overlay, tabs, links }
}

/**
 * The path of a link when it stays on one of the target's hosts and names a page
 *
 * **Details**
 *
 * A relative path, or an absolute address on one of the hosts. A fragment alone stays on the page, and a path with a
 * file ending is a download or an asset, so neither is a route.
 *
 * @category getters
 */
export const linkPath = (input: { readonly link: string; readonly hosts: ReadonlyArray<string> }): O.Option<string> => {
  const path =
    Str.startsWith(input.link, "/") && !Str.startsWith(input.link, "//")
      ? O.some(input.link)
      : pipe(
          O.liftThrowable(() => new URL(input.link))(),
          O.filter((url) => A.contains(input.hosts, url.host)),
          O.map((url) => url.pathname)
        )
  return O.filter(path, (found) => !fileEnding.test(O.getOrElse(A.head(Str.split(found, /[?#]/)), () => found)))
}

/**
 * A state's id: the first sixteen hex digits of the SHA-256 of its route, overlay, tabs and snapshot hash
 *
 * @category constructors
 */
export const stateId = (input: {
  readonly route: RouteTemplate
  readonly overlay: O.Option<Overlay>
  readonly tabs: ReadonlyArray<string>
  readonly hash: string
}): StateId => {
  const overlay = pipe(
    input.overlay,
    O.map((open) => `${open.role}\u0001${open.name}`),
    O.getOrElse(() => "")
  )
  return pipe(
    digest(A.join([input.route, overlay, A.join(input.tabs, "\u0001"), input.hash], "\u0000")),
    Str.slice(0, 16)
  )
}

/**
 * The state one snapshot shows
 *
 * @category constructors
 */
export const stateOf = (input: {
  readonly path: string
  readonly snapshot: string
  readonly file: SnapshotFile
  readonly hosts: ReadonlyArray<string>
  readonly templates: ReadonlyArray<RouteTemplate>
  readonly seenAt: DateTime.Utc
}): GraphState => {
  const route = routeTemplate({ path: input.path, templates: input.templates })
  const facts = readSnapshot(input.snapshot)
  const hash = digest(normaliseSnapshot(input.snapshot))
  const links = pipe(
    A.getSomes(A.map(facts.links, (link) => linkPath({ link, hosts: input.hosts }))),
    A.map((path) => routeTemplate({ path, templates: input.templates })),
    A.dedupe,
    A.sort(Order.String)
  )
  return GraphState.make({
    id: stateId({ route, overlay: facts.overlay, tabs: facts.tabs, hash }),
    route,
    overlay: facts.overlay,
    tabs: facts.tabs,
    hash,
    snapshot: input.file,
    links,
    seenAt: input.seenAt
  })
}

/**
 * The graph with a state added once, and the step that led to it added once
 *
 * **Details**
 *
 * A state the graph already holds is kept as it was first seen, and the id returned is that state's. A step whose
 * `from` the graph does not hold is not added; the caller refuses it before.
 *
 * @category programs
 */
export const recordState = (input: {
  readonly graph: StateGraph
  readonly state: GraphState
  readonly step: O.Option<{ readonly from: StateId; readonly action: string }>
}): { readonly graph: StateGraph; readonly state: GraphState; readonly added: boolean } => {
  const held = A.findFirst(input.graph.states, (state) => state.id === input.state.id)
  const states = O.isSome(held) ? input.graph.states : A.append(input.graph.states, input.state)
  const state = O.isSome(held) ? GraphState.make(held.value) : input.state
  const known = HashSet.fromIterable(A.map(states, (entry) => entry.id))
  const transitions = O.match(input.step, {
    onNone: () => input.graph.transitions,
    onSome: (step) => {
      const transition = Transition.make({ from: step.from, to: state.id, action: step.action })
      const already = A.some(
        input.graph.transitions,
        (entry) => entry.from === transition.from && entry.to === transition.to && entry.action === transition.action
      )
      return already || !HashSet.has(known, step.from)
        ? input.graph.transitions
        : A.append(input.graph.transitions, transition)
    }
  })
  return { graph: StateGraph.make(Struct.assign(input.graph, { states, transitions })), state, added: O.isNone(held) }
}
