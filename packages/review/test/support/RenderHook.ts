import { RegistryContext } from "@effect/atom-react"
import * as O from "effect/Option"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"

/** Reads a hook during a server render using the test's atom registry. */
export const readHook =
  (registry: AtomRegistry.AtomRegistry) =>
  <Value>(useValue: () => Value): Value => {
    let result: O.Option<Value> = O.none()
    function Probe() {
      result = O.some(useValue())
      return null
    }
    ReactDOMServer.renderToStaticMarkup(
      React.createElement(RegistryContext.Provider, { value: registry }, React.createElement(Probe))
    )
    return O.getOrThrow(result)
  }
