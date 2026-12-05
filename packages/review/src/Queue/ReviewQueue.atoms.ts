/**
 * One phone queue's atoms, made once from the region it is in. The queue's runtime (`ReviewQueue.runtime.ts`) works
 * them out. Moved from `internal/ReviewQueue.tsx`.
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
