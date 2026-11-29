/**
 * Browser history for testing address writes, restoration and navigation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"

export class HistoryWindow extends EventTarget {
  private readonly entries: MutableRef.MutableRef<ReadonlyArray<URL>>
  private readonly index = MutableRef.make(0)

  constructor(start: string) {
    super()
    this.entries = MutableRef.make([new URL(start)])
  }

  get location() {
    return A.getUnsafe(MutableRef.get(this.entries), MutableRef.get(this.index))
  }

  readonly history = {
    pushState: (_state: unknown, _unused: string, target: string) => {
      MutableRef.update(this.entries, (entries) => [
        ...A.take(entries, MutableRef.get(this.index) + 1),
        new URL(target, this.location)
      ])
      MutableRef.increment(this.index)
    },
    replaceState: (_state: unknown, _unused: string, target: string) => {
      MutableRef.update(this.entries, (entries) =>
        O.getOrThrow(A.replace(entries, MutableRef.get(this.index), new URL(target, this.location)))
      )
    },
    back: () => this.move(-1),
    forward: () => this.move(1)
  }

  get historyLength() {
    return MutableRef.get(this.entries).length
  }

  private move(delta: number) {
    const next = MutableRef.get(this.index) + delta
    O.map(A.get(MutableRef.get(this.entries), next), () => {
      MutableRef.set(this.index, next)
      this.dispatchEvent(new Event("popstate"))
    })
  }
}
