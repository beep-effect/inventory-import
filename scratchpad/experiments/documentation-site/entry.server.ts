/// <reference types="effect/ui/html/HtmlServerViteDocument" />
/**
 * The server entry: one route per API page, rendered in dev and prerendered in `vite build`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as HtmlServer from "effect/ui/html/HtmlServer"

import { document } from "virtual:effect/ui/document"

import model from "./Reference.model.json"
import { pages, pathOf } from "./Reference.rules.ts"
import { Reference } from "./Reference.schema.ts"
import { ReferenceComponents } from "./ReferencePage.component.ts"

const reference = S.decodeUnknownEffect(Reference)(model)

/** One GET route per API. */
export default reference.pipe(
  Effect.map((decoded) =>
    A.map(pages(decoded), (page) =>
      HttpRouter.route(
        "GET",
        pathOf(page, decoded.package),
        HtmlServer.renderToHtml(ReferenceComponents.ReferencePage, {
          reference: decoded,
          moduleName: page.module.moduleName,
          apiName: page.api.apiName
        }).pipe(Effect.map((rendered) => HttpServerResponse.html(document(rendered))))
      )
    )
  ),
  HttpRouter.addAll
)

/** Every page, written to `<path>.html` by the build. */
export const prerender = Effect.map(reference, (decoded) => A.map(pages(decoded), pathOf(decoded.package)))
