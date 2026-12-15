/**
 * Every kit part keeps its theme bindings outside the portable description.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { ComponentDescription } from "@beep/kit-description/ComponentDescription"

import { controlParts } from "@inventory/ui/ControlParts.data"
import { feedbackParts } from "@inventory/ui/FeedbackParts.data"
import { gridParts } from "@inventory/ui/GridParts.data"
import { kitActions } from "@inventory/ui/KitActions.data"
import { layoutParts } from "@inventory/ui/LayoutParts.data"
import { nativeParts } from "@inventory/ui/NativeParts.data"
import { navigationParts } from "@inventory/ui/NavigationParts.data"
import { popupParts } from "@inventory/ui/PopupParts.data"
import { screenParts } from "@inventory/ui/ScreenParts.data"
import { tableParts } from "@inventory/ui/TableParts.data"
import { Checkbox } from "@inventory/ui/components/checkbox"
import { Collapsible, CollapsibleTrigger } from "@inventory/ui/components/collapsible"
import { Spinner } from "@inventory/ui/components/spinner"

it("round trips every part with a bound theme and no React nodes", () => {
  const parts = [
    ...R.values(controlParts),
    ...R.values(feedbackParts),
    ...R.values(gridParts),
    ...R.values(layoutParts),
    ...R.values(navigationParts),
    ...R.values(popupParts),
    ...R.values(screenParts),
    ...R.values(tableParts)
  ]
  A.forEach(parts, ({ description, className }) => {
    const roundTrip = ComponentDescription.encodeOption(description).pipe(
      O.flatMap(ComponentDescription.decodeUnknownOption)
    )
    assertSome(roundTrip, description)
    expect(className.trim().length).toBeGreaterThan(0)
  })
})

it("preserves the name of every action and the identity of every native part", () => {
  A.forEach(R.values(kitActions), ({ description, label }) => {
    assertSome(ComponentDescription.accessibleName(description), label)
  })
  A.forEach(R.toEntries(nativeParts), ([key, { description }]) => {
    expect(description.name).toBe(key)
    assertSome(
      ComponentDescription.encodeOption(description).pipe(O.flatMap(ComponentDescription.decodeUnknownOption)),
      description
    )
  })
})

it("keeps a mixed checkbox named, with the checked and disabled treatments available", () => {
  const markup = ReactDOMServer.renderToStaticMarkup(
    React.createElement(Checkbox, { defaultChecked: "indeterminate", "aria-label": "Include row", disabled: true })
  )
  expect(markup).toContain('role="checkbox"')
  expect(markup).toContain('aria-checked="mixed"')
  expect(markup).toContain('aria-label="Include row"')
  expect(markup).toContain('aria-hidden="true"')
  expect(markup).toContain("data-disabled:opacity-50")
  expect(markup).toContain("data-indeterminate:bg-primary")
  assertSome(ComponentDescription.tokensFor("Checked")(controlParts.Checkbox.description), [
    "checkbox-base",
    "checkbox-checked"
  ])
})

it("keeps the native trigger collapsed until opened by its owner", () => {
  const draw = (open: boolean) =>
    ReactDOMServer.renderToStaticMarkup(
      React.createElement(Collapsible, { open }, React.createElement(CollapsibleTrigger, {}, "Details"))
    )
  expect(draw(false)).toContain('aria-expanded="false"')
  expect(draw(true)).toContain('aria-expanded="true"')
})

it("keeps a caller's localized name ahead of the spinner's default", () => {
  const loading = ReactDOMServer.renderToStaticMarkup(React.createElement(Spinner))
  const updating = ReactDOMServer.renderToStaticMarkup(React.createElement(Spinner, { "aria-label": "Updating" }))
  expect(loading).toContain('role="status"')
  expect(loading).toContain('aria-label="Loading"')
  expect(updating).toContain('aria-label="Updating"')
})
