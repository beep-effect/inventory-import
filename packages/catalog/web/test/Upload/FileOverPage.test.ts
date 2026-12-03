import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { afterEach, expect, it, vi } from "vitest"

import { fileOverPage } from "@inventory/catalog-web/Upload/Upload.atoms"

afterEach(() => vi.unstubAllGlobals())

it("tracks nested file drags, swallows a viewer's drop and releases its listeners", () => {
  const page = new EventTarget()
  const step = { dataset: {}, querySelector: vi.fn() }
  vi.stubGlobal("window", page)
  vi.stubGlobal("document", { querySelector: () => step })
  const registry = AtomRegistry.make()
  registry.mount(fileOverPage)
  const drag = (types: ReadonlyArray<string>) => (name: string) =>
    page.dispatchEvent(Object.assign(new Event(name, { cancelable: true }), { dataTransfer: { types } }))

  drag(["text/plain"])("dragenter")
  expect(registry.get(fileOverPage)).toBe(false)
  drag(["Files"])("dragenter")
  drag(["Files"])("dragenter")
  drag(["Files"])("dragleave")
  expect(registry.get(fileOverPage)).toBe(true)
  expect(drag(["Files"])("dragover")).toBe(false)
  expect(drag(["Files"])("drop")).toBe(false)
  expect(step.querySelector).not.toHaveBeenCalled()
  expect(registry.get(fileOverPage)).toBe(false)
  registry.dispose()
  expect(drag(["Files"])("dragover")).toBe(true)
  expect(drag(["Files"])("drop")).toBe(true)
})

it("hands an editor's page drop to the file input once and respects a drop already taken by the box", () => {
  const page = new EventTarget()
  const file = new File(["sku"], "items.csv")
  const changed = vi.fn()
  const input = Object.assign(new EventTarget(), { files: [] })
  input.addEventListener("change", changed)
  const step = {
    dataset: { takesFiles: "" },
    querySelector: (selector: string) => (selector === 'input[type="file"]' ? input : null)
  }
  vi.stubGlobal("window", page)
  vi.stubGlobal("document", { querySelector: (selector: string) => (selector === "[data-upload-step]" ? step : null) })
  vi.stubGlobal(
    "DataTransfer",
    class {
      private readonly transfer = new FormData()
      readonly items = { add: (item: File) => this.transfer.append("file", item) }
      get files() {
        return this.transfer.getAll("file")
      }
    }
  )
  const registry = AtomRegistry.make()
  registry.mount(fileOverPage)
  const drop = () =>
    Object.assign(new Event("drop", { cancelable: true }), { dataTransfer: { types: ["Files"], files: [file] } })
  expect(page.dispatchEvent(drop())).toBe(false)
  expect(changed).toHaveBeenCalledTimes(1)
  expect(input.files).toHaveLength(1)
  expect(input.files[0]).toBe(file)
  const taken = drop()
  taken.preventDefault()
  page.dispatchEvent(taken)
  expect(changed).toHaveBeenCalledTimes(1)
  registry.dispose()
  expect(page.dispatchEvent(drop())).toBe(true)
  expect(changed).toHaveBeenCalledTimes(1)
})
