/**
 * Mount the explorer on the static page with the vocabulary embedded by the build and routes in the browser fragment.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Router from "effect/ui/Router"
import * as BrowserHost from "effect/ui/html/BrowserHost"
import * as BrowserRouter from "effect/ui/html/BrowserRouter"

import { Taxonomy } from "@beep/vocabulary/Taxonomy"

import snapshot from "../.generated/terms.public-index.json?raw"
import { Components } from "./Explorer.component.ts"
import { ExplorerRoute } from "./ExplorerRoute.schema.ts"

const root = O.fromNullishOr(document.getElementById("app"))

if (O.isSome(root)) {
  S.decodeEffect(S.fromJsonString(Taxonomy))(snapshot).pipe(
    Effect.flatMap((taxonomy) =>
      BrowserHost.mount(
        Components.Explorer,
        ExplorerRoute.pipe(
          Router.currentRoute,
          Effect.map((route) => ({ route, taxonomy }))
        ),
        root.value
      ).pipe(Layer.provide(BrowserRouter.layerHash({ routes: ExplorerRoute })), Layer.launch)
    ),
    Effect.catchTag("SchemaError", () =>
      Effect.sync(() => {
        root.value.textContent = "The vocabulary could not be opened. Reload the page to try again."
      })
    ),
    Effect.runFork
  )
}
