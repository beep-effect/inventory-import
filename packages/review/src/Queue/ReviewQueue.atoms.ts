/**
 * Creates one set of phone queue atoms for each review region.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"

import type { Region } from "../Region/ReviewRegion.runtime.ts"
import { makeQueue } from "./ReviewQueue.runtime.ts"

/**
 * One queue's atoms, made when it is first drawn from the region it is in.
 *
 * @category constants
 */
export const QueueScope = ScopedAtom.make((region: Region) => Atom.make(makeQueue(region)))
