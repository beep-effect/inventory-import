/**
 * The vocabulary browser coordinates search and tree disclosure with the selected term and view
 * held in browser history.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SemVer from "effect/SemVer"
import * as Str from "effect/String"
import * as Component from "effect/ui/Component"
import * as Head from "effect/ui/Head"
import * as Router from "effect/ui/Router"
import * as UiSchema from "effect/ui/UiSchema"
import * as Html from "effect/ui/html/Html"
import * as HtmlCommand from "effect/ui/html/HtmlCommand"
import * as HtmlHead from "effect/ui/html/HtmlHead"
import * as HtmlSubscription from "effect/ui/html/HtmlSubscription"
import * as Button from "effect/ui/kit/Button"
import * as Input from "effect/ui/kit/Input"

import { Taxonomy, Term, TermKind } from "@beep/vocabulary/Taxonomy"

import { detailsView } from "./Details.component.ts"
import { kindLabel, searchTerms } from "./Explorer.rules.ts"
import { ExplorerRoute } from "./ExplorerRoute.schema.ts"
import { graphView } from "./Graph.component.ts"
import { initialTreeGroups, selectedTreeLink, treePath, treeView } from "./Tree.component.ts"

const Message = UiSchema.TaggedEnum({
  ChangedRoute: { route: ExplorerRoute },
  ChangedColorScheme: { dark: S.Boolean },
  Searched: { query: S.String },
  ClearedSearch: {},
  ToggledBranch: { id: S.String }
})

const searchInput = Html.ref("TaxonomySearch", "input")
const termHeading = Html.ref("TaxonomyTermHeading", "h2")
const revealSelected = HtmlCommand.scrollIntoView(selectedTreeLink, () => Component.noop, { block: "nearest" })

const termIdOf = (route: ExplorerRoute): O.Option<string> =>
  ExplorerRoute.match(route, {
    Home: () => O.none<string>(),
    Details: ({ params }) => O.some(params.id),
    Graph: ({ params }) => O.some(params.id),
    NotFound: () => O.none<string>()
  })

const findTerm = ({ id, terms }: { readonly id: string; readonly terms: ReadonlyArray<Term> }): O.Option<Term> =>
  A.findFirst(terms, (term) => term.id === id)

const detailsHref = (term: Term): string => ExplorerRoute.Details.href({ params: { id: term.id } })

const Explorer = Html.component({
  name: "TaxonomyExplorer",
  props: S.Struct({ route: ExplorerRoute, taxonomy: Taxonomy }),
  model: S.Struct({
    route: ExplorerRoute,
    query: S.String,
    dark: S.Boolean,
    routed: S.Boolean,
    expanded: S.Array(S.String)
  }),
  message: Message
}).make({
  init: ($) =>
    $.set({
      route: $.props.route,
      query: "",
      dark: false,
      routed: false,
      expanded: A.dedupe([
        ...initialTreeGroups,
        ...A.flatMap(O.toArray(termIdOf($.props.route)), (id) => treePath({ terms: $.props.taxonomy.terms, id }))
      ])
    }).run(revealSelected),
  update: {
    ChangedRoute: ($, { route }) => {
      const next = $.evolve({
        route,
        query: "",
        routed: true,
        expanded: (expanded) =>
          A.dedupe([
            ...expanded,
            ...A.flatMap(O.toArray(termIdOf(route)), (id) => treePath({ terms: $.props.taxonomy.terms, id }))
          ])
      }).run(revealSelected)
      // The router keeps the same page when a result points to the open term. Clearing
      // the results removes the focused link, so focus the heading on this path.
      return Str.isNonEmpty($.model.query) && ExplorerRoute.print(route) === ExplorerRoute.print($.model.route)
        ? next.run(HtmlCommand.focus(termHeading, () => Component.noop))
        : next
    },
    ChangedColorScheme: ($, { dark }) => $.evolve({ dark }),
    Searched: ($, { query }) => $.evolve({ query }),
    ClearedSearch: ($) => $.evolve({ query: "" }).run(HtmlCommand.focus(searchInput, () => Component.noop)),
    ToggledBranch: ($, { id }) =>
      $.evolve({
        expanded: (expanded) =>
          A.contains(expanded, id) ? A.filter(expanded, (branch) => branch !== id) : A.append(expanded, id)
      })
  },
  subscriptions: ({ model }) => [
    Router.subscription(ExplorerRoute, model.route, (route) => Message.ChangedRoute({ route })),
    HtmlSubscription.onMediaQuery("(prefers-color-scheme: dark)", (dark) => Message.ChangedColorScheme({ dark }))
  ],
  head: ({ model, props }) => [
    ...(model.dark ? [HtmlHead.htmlClass("dark")] : []),
    Head.title(
      O.match(
        O.flatMap(termIdOf(model.route), (id) => findTerm({ id, terms: props.taxonomy.terms })),
        {
          onNone: () => "ERP Vocabulary",
          onSome: (term) => `${term.label} · ERP Vocabulary`
        }
      )
    )
  ],
  view: (h, model) => {
    const { taxonomy } = h.props
    const { terms } = taxonomy
    const { expanded, query, route, routed } = model
    const termId = termIdOf(route)
    const selected = O.flatMap(termId, (id) => findTerm({ id, terms }))
    const found = searchTerms({ terms, query })
    const focusableHeading = h.h2
      .ref(termHeading)
      .attr("tabindex", "-1")
      .attr("autofocus", routed ? "" : undefined)
    const termContent = (term: Term) => {
      const isClass = TermKind.is.Class(term.kind)
      const showGraph = isClass && ExplorerRoute.guards.Graph(route)
      return h.article.class("term-article").children(
        h.header
          .class("term-heading")
          .children(
            h.p
              .class("term-overline")
              .children(kindLabel(term.kind), h.span.attr("aria-hidden", "true").children("·"), Term.namespace(term)),
            focusableHeading.children(term.label)
          ),
        isClass
          ? h.nav
              .class("term-views")
              .attr("aria-label", "Term views")
              .children(
                h.a
                  .attr("href", detailsHref(term))
                  .attr("aria-current", showGraph ? undefined : "page")
                  .children("Details"),
                h.a
                  .attr("href", ExplorerRoute.Graph.href({ params: { id: term.id } }))
                  .attr("aria-current", showGraph ? "page" : undefined)
                  .children("Entity Graph")
              )
          : null,
        showGraph
          ? graphView(h, {
              term,
              terms,
              href: (id: string) =>
                O.match(findTerm({ id, terms }), {
                  onNone: () => ExplorerRoute.Details.href({ params: { id } }),
                  onSome: (target) =>
                    TermKind.is.Class(target.kind) ? ExplorerRoute.Graph.href({ params: { id } }) : detailsHref(target)
                })
            })
          : detailsView({ h, term, terms, href: detailsHref })
      )
    }
    const emptyContent = () =>
      ExplorerRoute.guards.Home(route)
        ? h.section
            .class("term-empty")
            .children(
              focusableHeading.children("Browse terms"),
              h.p.children("Choose a class, property, or controlled value to read its definition and relationships.")
            )
        : h.section.class("term-empty").children(
            focusableHeading.children("Term not found"),
            h.p.children(
              O.match(termId, {
                onNone: () => ["Search the vocabulary or browse the tree to find a term."],
                onSome: (id) => ["The vocabulary contains no term with the identifier ", h.code.children(id), "."]
              })
            ),
            h.a.attr("href", ExplorerRoute.Home.href()).children("Back to browse")
          )
    return h.div.class("explorer").children(
      h.header
        .class("explorer-header")
        .children(
          h.h1.children(h.a.attr("href", ExplorerRoute.Home.href()).children("ERP Vocabulary")),
          h.span.class("explorer-version").children(`v${SemVer.format(taxonomy.version)}`)
        ),
      h.div.class("explorer-layout").children(
        h.aside
          .class("explorer-sidebar")
          .attr("aria-label", "Find a term")
          .children(
            h.div
              .class("search-box")
              .attr("role", "search")
              .children(
                h.label.attr("for", "term-search").children("Search terms"),
                h.div.class("search-controls").children(
                  Input.Input(h, {
                    props: { value: query },
                    onUpdate: ({ value }) => Message.Searched({ query: value })
                  })
                    .id("term-search")
                    .ref(searchInput)
                    .on(
                      "keydown",
                      ({ key }) => (key === "Escape" && Str.isNonEmpty(query) ? Message.ClearedSearch() : undefined),
                      { preventDefault: true }
                    )
                    .class("term-search")
                    .attr("type", "search")
                    .attr("placeholder", "Label, key, or IRI")
                    .attr("autocomplete", "off"),
                  Str.isEmpty(query)
                    ? null
                    : Button.Button(h, { onPress: Message.ClearedSearch() })
                        .class("clear-search")
                        .attr("aria-label", "Clear search")
                        .children("Clear")
                )
              ),
            O.isSome(found)
              ? h.nav
                  .class("explorer-navigation")
                  .attr("aria-label", "Search results")
                  .children(
                    h.p
                      .class("result-status")
                      .attr("role", "status")
                      .children(
                        A.isReadonlyArrayEmpty(found.value)
                          ? "No matching terms."
                          : `Matching terms (${found.value.length})`
                      ),
                    h.ul.class("result-list").children(
                      A.map(found.value, ({ matched, term }) =>
                        h.li
                          .class("result-item")
                          .key(term.id)
                          .children(
                            h.a
                              .class("result-link")
                              .attr("href", detailsHref(term))
                              .children(
                                h.span.class("result-label").children(term.label),
                                h.span
                                  .class("result-meta")
                                  .children(`${kindLabel(term.kind)} · ${Term.namespace(term)}`),
                                matched === term.label ? null : h.span.class("result-match").children(matched)
                              )
                          )
                      )
                    )
                  )
              : h.nav
                  .class("explorer-navigation")
                  .attr("aria-label", "Taxonomy tree")
                  .children(
                    treeView({
                      h,
                      terms,
                      expanded,
                      selected: termId,
                      href: detailsHref,
                      toggle: (id) => Message.ToggledBranch({ id })
                    })
                  )
          ),
        h.main.class("explorer-main").children(O.match(selected, { onNone: emptyContent, onSome: termContent }))
      )
    )
  }
})

/**
 * The read-only explorer mount point.
 *
 * @category constants
 */
export const Components = { Explorer }
