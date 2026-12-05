/**
 * The browser entry: adopts the prerendered page so the theme button works. The page's props are found from the
 * path, and the model's JSON is bundled.
 */
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HtmlHydrate from "effect/ui/html/HtmlHydrate"

import model from "./Reference.model.json"
import { pages, pathOf } from "./Reference.rules.ts"
import { Reference } from "./Reference.schema.ts"
import { ReferenceComponents } from "./ReferencePage.component.ts"

const State = S.fromJsonString(S.Record(S.String, S.Unknown))

const main = Effect.gen(function* () {
  const reference = yield* S.decodeUnknownEffect(Reference)(model)
  const path = Str.replace(/\.html$/, "")(window.location.pathname)
  const here = A.findFirst(pages(reference), (page) => pathOf(page, reference.package) === path)
  const root = document.getElementById("root")
  const script = document.getElementById("state")
  if (O.isNone(here) || root === null || script === null) return
  const state = yield* S.decodeEffect(State)(script.textContent ?? "{}")
  const props = { reference, moduleName: here.value.module.moduleName, apiName: here.value.api.apiName }
  return yield* Layer.launch(HtmlHydrate.hydrate(ReferenceComponents.ReferencePage, props, root, state))
})

Effect.runFork(main)
