/**
 * The six treatments keep their original markup and resolve to both theme palettes.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as R from "effect/Record"
import * as Str from "effect/String"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { statusPill } from "@beep/kit-description/StatusPill"

import type { Tone } from "@inventory/ui/StatusPill.component"
import { StatusPill } from "@inventory/ui/StatusPill.component"
import { pillClasses } from "@inventory/ui/Theme.data"
import css from "@inventory/ui/theme.css?raw"

const base =
  "inline-flex h-5 items-center gap-1 rounded-chip px-1.5 text-xs font-medium whitespace-nowrap [&amp;_svg]:size-3"
const treatments = {
  Success: "bg-success text-success-foreground",
  Warning: "bg-warning text-warning-foreground",
  Danger: "bg-danger text-danger-foreground",
  Info: "bg-info text-info-foreground",
  Neutral: "bg-secondary text-secondary-foreground",
  Outline: "border border-input bg-transparent text-foreground"
} satisfies Readonly<Record<Tone, string>>

describe("the status pill", () => {
  it.each(R.keys(treatments))("keeps the %s label visible and escapes it once", (tone) => {
    const pill = React.createElement(StatusPill, { tone, children: "Déjà enregistré & vérifié" })
    expect(ReactDOMServer.renderToStaticMarkup(pill)).toBe(
      `<span class="${base} ${treatments[tone]}">Déjà enregistré &amp; vérifié</span>`
    )
  })

  it("keeps decorative icons before rich content and lets the caller override the fill", () => {
    const pill = React.createElement(StatusPill, {
      tone: "Neutral",
      className: "bg-background",
      icon: React.createElement("svg", { "aria-hidden": true }),
      children: React.createElement("em", null, "Imported")
    })
    const html = ReactDOMServer.renderToStaticMarkup(pill)
    expect(html).toContain('<svg aria-hidden="true"></svg><em>Imported</em>')
    expect(html).toContain("bg-background")
    expect(html).not.toContain("bg-secondary")
  })

  it("preserves the caller's spaces", () => {
    const pill = React.createElement(StatusPill, { tone: "Outline", children: " Ready " })
    expect(ReactDOMServer.renderToStaticMarkup(pill)).toContain("> Ready </span>")
  })

  it("binds the shared radius and each state colour in both themes", () => {
    const [light, dark] = Str.split(css, ".dark {")
    expect(css).toContain("--radius-chip:")
    A.forEach(statusPill.states, ([, keys]) => {
      A.forEach(keys, (key) => {
        expect(pillClasses[key]).toBeDefined()
        expect(light).toContain(`--${key}:`)
        expect(dark).toContain(`--${key}:`)
        expect(css).toContain(`--color-${key}: var(--${key})`)
      })
    })
  })
})
