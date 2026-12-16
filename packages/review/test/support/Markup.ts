/**
 * Static markup of an element drawn with its own atom registry, inside the reader's scope, as the region's tests read
 * it.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { onTestFinished } from "vitest"

import { ReaderScope } from "@inventory/review/Region/RegionReader.atoms"

const h = React.createElement

/** The markup of `element`, drawn with a registry that is let go when the test finishes. */
export const draw = (element: React.ReactElement) => {
  const registry = AtomRegistry.make()
  onTestFinished(() => registry.dispose())
  return ReactDOMServer.renderToStaticMarkup(
    h(RegistryContext.Provider, { value: registry }, h(ReaderScope.Provider, null, element))
  )
}
