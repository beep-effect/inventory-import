/**
 * The selected class and its immediate relationships, presented as a pannable graph and link list.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as UiSchema from "effect/ui/UiSchema"
import type * as View from "effect/ui/View"
import * as Html from "effect/ui/html/Html"
import * as Button from "effect/ui/kit/Button"
import * as Toggle from "effect/ui/kit/Toggle"

import { RelationKind, Term } from "@beep/vocabulary/Taxonomy"

import { classEdges, classNode, isHierarchy, layoutClassGraph } from "./Graph.rules.ts"
import { $I } from "./internal/identity.ts"

class GraphInput extends S.Opaque<GraphInput, { readonly brand: unique symbol }>()(
  S.Struct({
    term: Term,
    terms: S.Array(Term),
    links: S.Record(S.String, S.String)
  }).pipe($I.annotate("GraphInput", { description: "The selection, available terms and their browser links." }))
) {}

class GraphViewport extends S.Opaque<GraphViewport, { readonly brand: unique symbol }>()(
  S.Struct({
    properties: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(false))),
    zoom: S.Finite.pipe(S.withConstructorDefault(Effect.succeed(1))),
    x: S.Finite.pipe(S.withConstructorDefault(Effect.succeed(0))),
    y: S.Finite.pipe(S.withConstructorDefault(Effect.succeed(0))),
    drag: S.Option(S.Struct({ pointerId: S.Int, x: S.Finite, y: S.Finite })).pipe(
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("GraphViewport", { description: "Which edges are visible and where the diagram is positioned." }))
) {}

const Message = UiSchema.TaggedEnum({
  Properties: { pressed: S.Boolean },
  Zoom: { factor: S.Finite },
  Fit: {},
  Pan: { x: S.Int, y: S.Int },
  DragStarted: { pointerId: S.Int, x: S.Finite, y: S.Finite },
  DragMoved: { pointerId: S.Int, x: S.Finite, y: S.Finite },
  DragEnded: { pointerId: S.Int }
})

type Message = typeof Message.Type
type Edge = ReturnType<typeof classEdges>["parents"][number]
type Endpoint = Edge["to"]

const edgeName = (edge: Edge): string => {
  if (isHierarchy(edge)) return "subclass of"
  if (RelationKind.is.ValueScheme(edge.kind)) return `${edge.property.key} (value scheme)`
  return edge.property.key
}

const nodeName = (term: Endpoint): string => (RelationKind.is.Datatype(term.kind) ? "Datatype" : term.id)

const positionFromKey = ({ key, alt, ctrl, meta, shift }: Html.KeyPayload): Message | undefined => {
  if (alt || ctrl || meta || shift) return undefined

  const directions: Readonly<Record<string, { readonly x: number; readonly y: number }>> = {
    ArrowLeft: { x: -40, y: 0 },
    ArrowRight: { x: 40, y: 0 },
    ArrowUp: { x: 0, y: -40 },
    ArrowDown: { x: 0, y: 40 }
  }
  return O.match(R.get(directions, key), {
    onNone: () => undefined,
    onSome: Message.Pan
  })
}

/** One titled list of edges, or the sentence for none. */
const namedEdges = <Msg, Row>(input: {
  readonly h: Html.H<Msg>
  readonly title: string
  readonly empty: string
  readonly edges: ReadonlyArray<Edge>
  readonly row: (edge: Edge) => Row
}) =>
  A.isReadonlyArrayEmpty(input.edges)
    ? input.h.p(input.empty)
    : input.h.div(input.h.h4(input.title), input.h.ul(A.map(input.edges, input.row)))

/** The property connections, drawn only while that toggle is on. */
const propertyEdges = <Msg, Row>(input: {
  readonly h: Html.H<Msg>
  readonly properties: ReadonlyArray<Edge>
  readonly show: boolean
  readonly row: (edge: Edge) => Row
}) =>
  input.show
  && (A.isReadonlyArrayEmpty(input.properties)
    ? input.h.p("No property connections.")
    : input.h.div(input.h.h4("Property connections"), input.h.ul(A.map(input.properties, input.row))))

const Graph = Html.component({
  name: "TaxonomyGraph",
  props: GraphInput,
  model: GraphViewport,
  message: Message
}).make({
  init: () => GraphViewport.make({}),
  update: {
    Properties: (_$, { pressed }) => GraphViewport.make({ properties: pressed }),
    Zoom: ($, { factor }) =>
      GraphViewport.make({
        ...$.model,
        zoom: Num.clamp($.model.zoom * factor, { minimum: 0.5, maximum: 4 })
      }),
    Fit: ($) => GraphViewport.make({ properties: $.model.properties }),
    Pan: ($, { x, y }) => GraphViewport.make({ ...$.model, x: $.model.x + x, y: $.model.y + y }),
    DragStarted: ($, { pointerId, x, y }) => GraphViewport.make({ ...$.model, drag: O.some({ pointerId, x, y }) }),
    DragMoved: ($, { pointerId, x, y }) => {
      const drag = $.model.drag
      if (O.isNone(drag) || drag.value.pointerId !== pointerId) return $.model
      return GraphViewport.make({
        ...$.model,
        x: $.model.x + x - drag.value.x,
        y: $.model.y + y - drag.value.y,
        drag: O.some({ pointerId, x, y })
      })
    },
    DragEnded: ($, { pointerId }) =>
      O.isSome($.model.drag) && $.model.drag.value.pointerId === pointerId
        ? GraphViewport.make({ ...$.model, drag: O.none() })
        : $.model
  },
  view: (h, model) => {
    const { term, terms, links } = h.props
    const { parents, children, properties } = classEdges({ term, terms })
    const layout = layoutClassGraph({ term, parents, children, properties: model.properties ? properties : [] })
    const arrow = h.id("arrow")
    const instructions = h.id("instructions")
    const link = (target: Endpoint) => {
      const href = R.get(links, target.id)
      const label = RelationKind.is.Datatype(target.kind) ? target.label : `${target.label} (${target.id})`
      return O.isSome(href) && target.id !== term.id
        ? h.a.attr("href", href.value).children(label)
        : h.span.children(label)
    }

    const row = (edge: Edge) =>
      h.li(
        link(edge.from),
        " ",
        h.span.class("taxonomy-graph-direction").attr("aria-hidden", "true").children("→"),
        " ",
        isHierarchy(edge) ? edgeName(edge) : [h.span.class("sr-only").children("links through "), link(edge.property)],
        RelationKind.is.ValueScheme(edge.kind) ? " (value scheme)" : "",
        " ",
        h.span.class("taxonomy-graph-direction").attr("aria-hidden", "true").children("→"),
        " ",
        !isHierarchy(edge) && h.span.class("sr-only").children("to "),
        link(edge.to)
      )

    const drawNode = ({
      target,
      position,
      selected
    }: {
      readonly target: Endpoint
      readonly position: typeof layout.center
      readonly selected: boolean
    }) => {
      const href = R.get(links, target.id)
      const title = `${target.label} (${target.id})`
      const copy = [h.span(target.label), h.code(nodeName(target))]
      const box =
        !selected && O.isSome(href)
          ? h.a
              .attrs({ href: href.value, title, "aria-label": title, tabindex: "-1" })
              .class("taxonomy-graph-node")
              .children(copy)
          : h.div.class(selected ? "taxonomy-graph-node is-selected" : "taxonomy-graph-node").children(copy)
      return h.foreignObject
        .attrs({
          x: `${position.x - classNode.width / 2}`,
          y: `${position.y - classNode.height / 2}`,
          width: `${classNode.width}`,
          height: `${classNode.height}`
        })
        .children(box)
    }

    return h.section
      .class("taxonomy-graph")
      .attr("aria-label", `Class graph for ${term.label}`)
      .children(
        h.div.class("taxonomy-graph-controls").children(
          Toggle.Toggle(h, {
            props: { pressed: model.properties },
            onToggle: Message.Properties
          })
            .class("taxonomy-graph-control taxonomy-graph-toggle")
            .children("Property connections"),
          h.div
            .class("taxonomy-graph-viewport-controls")
            .attr("role", "group")
            .attr("aria-label", "Graph viewport controls")
            .children(
              Button.Button(h, { props: { disabled: model.zoom <= 0.5 }, onPress: Message.Zoom({ factor: 0.8 }) })
                .class("taxonomy-graph-control")
                .attr("aria-label", "Zoom out")
                .children("−"),
              h.output
                .class("taxonomy-graph-zoom")
                .attr("aria-label", "Zoom level")
                .children(`${Math.round(model.zoom * 100)}%`),
              Button.Button(h, { props: { disabled: model.zoom >= 4 }, onPress: Message.Zoom({ factor: 1.25 }) })
                .class("taxonomy-graph-control")
                .attr("aria-label", "Zoom in")
                .children("+"),
              Button.Button(h, { props: {}, onPress: Message.Fit() })
                .class("taxonomy-graph-control")
                .attr("aria-label", "Fit graph")
                .children("Fit")
            )
        ),
        h.div
          .class("taxonomy-graph-viewport")
          .attrs({
            role: "group",
            "aria-label": `Diagram for ${term.label}`,
            "aria-describedby": instructions,
            tabindex: "0"
          })
          .on("keydown", positionFromKey, { preventDefault: true })
          .children(
            h.div
              .class(O.isSome(model.drag) ? "taxonomy-graph-pan is-dragging" : "taxonomy-graph-pan")
              .on(
                "pointerdown",
                ({ button, pointerId, x, y }) =>
                  button === 0 && O.isNone(model.drag) ? Message.DragStarted({ pointerId, x, y }) : undefined,
                { capturePointer: true }
              )
              .on("pointermove", ({ pointerId, x, y }) =>
                O.isSome(model.drag) ? Message.DragMoved({ pointerId, x, y }) : undefined
              )
              .on("pointerup", ({ pointerId }) => Message.DragEnded({ pointerId }))
              .on("pointercancel", ({ pointerId }) => Message.DragEnded({ pointerId }))
              .children(),
            h.div
              .class("taxonomy-graph-diagram")
              .style({ transform: `translate(${model.x}px, ${model.y}px) scale(${model.zoom})` })
              .children(
                h.svg.attrs({ viewBox: `0 0 ${layout.width} ${layout.height}` }).children(
                  h.defs(
                    h.marker
                      .attrs({
                        id: arrow,
                        markerWidth: "8",
                        markerHeight: "8",
                        refX: "7",
                        refY: "4",
                        orient: "auto"
                      })
                      .children(h.path.class("taxonomy-graph-arrow").attr("d", "M 0 0 L 8 4 L 0 8 L 2 4 Z").children())
                  ),
                  h.g.attr("aria-hidden", "true").children(
                    A.map(layout.connections, ({ edge, line, label }) =>
                      h.g(
                        h.path
                          .attrs({ d: line, "marker-end": `url(#${arrow})` })
                          .class(isHierarchy(edge) ? "taxonomy-graph-edge" : "taxonomy-graph-edge is-property")
                          .children(),
                        !isHierarchy(edge) &&
                          h.svgText
                            .attrs({ x: `${label.x}`, y: `${label.y}` })
                            .class("taxonomy-graph-edge-label")
                            .children(edgeName(edge))
                      )
                    )
                  ),
                  A.map(
                    A.filterMap(
                      layout.connections,
                      Filter.fromPredicateOption(({ endpoint }) => endpoint)
                    ),
                    ({ term, position }) => drawNode({ target: term, position, selected: false })
                  ),
                  drawNode({ target: term, position: layout.center, selected: true })
                )
              )
          ),
        h.p
          .id(instructions)
          .class("taxonomy-graph-instructions")
          .children(
            "Drag the diagram or use arrow keys to pan. Solid arrows point from subclass to parent.",
            model.properties && " Dashed arrows point from property domain to target."
          ),
        h.div
          .class("taxonomy-graph-links")
          .children(
            h.h3("Relationships"),
            namedEdges({ h, title: "Parents", empty: "No direct parents.", edges: parents, row }),
            namedEdges({ h, title: "Subclasses", empty: "No direct subclasses.", edges: children, row }),
            propertyEdges({ h, properties, show: model.properties, row })
          )
      )
  }
})

interface GraphViewProps {
  readonly term: Term
  readonly terms: ReadonlyArray<Term>
  readonly href: (id: string) => string
}

/** Mount the class graph at the selected term.
 *
 * @category converting
 */
export const graphView: {
  /**
   * Data-first, render the selected class with the current HTML builder.
   *
   * **Example** (Render the selected class)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import * as Str from "effect/String"
   * import * as HtmlServer from "effect/ui/html/HtmlServer"
   * import * as Html from "effect/ui/html/Html"
   * import { Term } from "@beep/vocabulary/Taxonomy"
   * import { graphView } from "./Graph.component.ts"
   *
   * const term = Term.make({
   *   id: "inv:Item", key: "Item", iri: "urn:inventory:Item", kind: "Class",
   *   label: "Item", aliases: [], definition: "", relations: []
   * })
   * const props = { term, terms: [term], href: (id: string) => "#" + id }
   * const Page = Html.component({ name: "Page", model: S.Struct({}), message: S.Never }).make({
   *   init: () => ({}), update: ($) => $.model,
   *   view: (h) => graphView(h, props)
   * })
   * const page = await Effect.runPromise(HtmlServer.renderToHtml(Page, {}))
   * Str.includes(page.html, "taxonomy-graph-node is-selected")
   * // => true
   * ```
   */
  <Msg>(h: Html.H<Msg>, props: GraphViewProps): View.Child<Msg>
  /**
   * Data-last, bind the selected class and its links before supplying the HTML builder.
   *
   * **Example** (Prepare a graph for a view)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import * as Str from "effect/String"
   * import * as HtmlServer from "effect/ui/html/HtmlServer"
   * import * as Html from "effect/ui/html/Html"
   * import { Term } from "@beep/vocabulary/Taxonomy"
   * import { graphView } from "./Graph.component.ts"
   *
   * const term = Term.make({
   *   id: "inv:Item", key: "Item", iri: "urn:inventory:Item", kind: "Class",
   *   label: "Item", aliases: [], definition: "", relations: []
   * })
   * const props = { term, terms: [term], href: (id: string) => "#" + id }
   * const renderGraph = graphView(props)
   * const Page = Html.component({ name: "Page", model: S.Struct({}), message: S.Never }).make({
   *   init: () => ({}), update: ($) => $.model,
   *   view: (h) => renderGraph(h)
   * })
   * const page = await Effect.runPromise(HtmlServer.renderToHtml(Page, {}))
   * Str.includes(page.html, "taxonomy-graph-node is-selected")
   * // => true
   * ```
   */
  (props: GraphViewProps): <Msg>(h: Html.H<Msg>) => View.Child<Msg>
} = dual(2, <Msg>(h: Html.H<Msg>, { term, terms, href }: GraphViewProps) =>
  Graph(h, {
    key: term.id,
    props: GraphInput.make({ term, terms, links: R.fromEntries(A.map(terms, ({ id }) => [id, href(id)] as const)) })
  })
)
