import * as A from "effect/Array"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import { afterEach, expect, it, vi } from "vitest"
import { location, navigate } from "../src/Route.atoms.ts"

class HistoryWindow extends EventTarget {
  private readonly entries = MutableRef.make<ReadonlyArray<URL>>([new URL("https://inventory.test/items?page=3")])
  private readonly index = MutableRef.make(0)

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
    MutableRef.update(this.index, (index) => index + delta)
    this.dispatchEvent(new Event("popstate"))
  }
}

afterEach(() => vi.unstubAllGlobals())

it("follows push, replace, Back and Forward through the same location atom", () => {
  const browser = new HistoryWindow()
  vi.stubGlobal("window", browser)
  const registry = AtomRegistry.make()
  registry.mount(location)
  const read = () => {
    const { path, params } = registry.get(location)
    return [path, params.toString(), browser.historyLength]
  }
  expect(read()).toEqual(["/items", "page=3", 1])
  navigate("/import?id=abc&step=review", { replace: false })
  expect(read()).toEqual(["/import", "id=abc&step=review", 2])
  navigate("/import?id=abc&step=confirm", { replace: true })
  expect(read()).toEqual(["/import", "id=abc&step=confirm", 2])
  browser.history.back()
  expect(read()).toEqual(["/items", "page=3", 2])
  browser.history.forward()
  expect(read()).toEqual(["/import", "id=abc&step=confirm", 2])
  registry.dispose()
})
