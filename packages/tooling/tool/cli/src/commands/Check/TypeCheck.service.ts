/**
 * The question an edit can put to the machine's shared type checker.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import { $I } from "../../internal/identity.ts"
import type { TypeCheckAnswer, TypeCheckQuestion } from "./TypeCheck.schema.ts"

/**
 * A check of one file in its checkout's project.
 *
 * @category services
 */
export interface TypeCheckShape {
  /** Return a verdict only for the requested version. Unavailability and stale content are ordinary replies. */
  readonly ask: (question: TypeCheckQuestion) => Effect.Effect<TypeCheckAnswer>
}

/**
 * The shared checker an edit asks about one file.
 *
 * @category services
 */
export class TypeCheck extends Context.Service<TypeCheck, TypeCheckShape>()($I.id("TypeCheck")) {}
