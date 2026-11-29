/**
 * Runs the real picker, stepper, search and review skeleton in Chromium.
 *
 * @packageDocumentation
 */
import { RegistryContext } from "@effect/atom-react"
import { isNarrow } from "@inventory/ui/ContentWidth"
import { ReviewSkeleton } from "@inventory/ui/Skeletons"
import { TableSearch } from "@inventory/ui/TableSearch"
import { dataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { Input } from "@inventory/ui/components/input"
import { useTable } from "@tanstack/react-table"
import { FileUpload } from "@inventory/ui/components/file-upload"
import type { FileUploadProps } from "@inventory/ui/components/file-upload"
import { Stepper, StepperItem, StepperList, StepperTrigger } from "@inventory/ui/components/stepper"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as Result from "effect/Result"
import * as ReactDOM from "react-dom"
import * as ReactDOMClient from "react-dom/client"

const host = document.createElement("div")
document.body.append(host)
const root = ReactDOMClient.createRoot(host)
const clearRoot = Effect.sync(() => ReactDOM.flushSync(() => root.render(null)))
const check = (passed: boolean, message: string) =>
  Result.getOrThrowWith(passed ? Result.succeed(undefined) : Result.fail(message), (message) => message)
const find = <T extends Element>(selector: string) => O.getOrThrow(O.fromNullOr(host.querySelector<T>(selector)))

const chooseFile = (file: File) => {
  const input = find<HTMLInputElement>('input[type="file"]')
  const data = new DataTransfer()
  data.items.add(file)
  input.files = data.files
  input.dispatchEvent(new Event("change", { bubbles: true }))
}
const file = new File(["inventory"], "items.csv", { type: "text/csv" })

const pickerCases = Effect.gen(function* () {
  const registry = AtomRegistry.make({ timeoutResolution: 50 })
  const originalRequest = window.requestAnimationFrame
  const originalCancel = window.cancelAnimationFrame
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      window.requestAnimationFrame = originalRequest
      window.cancelAnimationFrame = originalCancel
    })
  )
  yield* Effect.addFinalizer(() => Effect.sync(() => registry.dispose()))
  yield* Effect.addFinalizer(() => clearRoot)
  let frames: ReadonlyArray<readonly [number, FrameRequestCallback]> = []
  let next = 0
  window.requestAnimationFrame = (callback) => {
    next += 1
    frames = [...frames, [next, callback]]
    return next
  }
  window.cancelAnimationFrame = (id) => {
    frames = A.filter(frames, ([held]) => held !== id)
  }
  const frame = () => {
    const pending = frames
    frames = []
    A.forEach(pending, ([, callback]) => callback(performance.now()))
  }

  let starts = 0
  let progress: O.Option<Parameters<NonNullable<FileUploadProps["onUpload"]>>[1]["onProgress"]> = O.none()
  const onUpload: NonNullable<FileUploadProps["onUpload"]> = (_files, callbacks) => {
    starts += 1
    progress = O.some(callbacks.onProgress)
  }
  const drawPicker = (remove: boolean) => {
    ReactDOM.flushSync(() =>
      root.render(
        <RegistryContext.Provider value={registry}>
          <FileUpload
            key={String(remove)}
            onUpload={onUpload}
            onAccept={() => {
              if (remove) ReactDOM.flushSync(() => root.render(null))
            }}
          />
        </RegistryContext.Provider>
      )
    )
  }

  drawPicker(true)
  chooseFile(file)
  check(O.isNone(O.fromNullOr(host.querySelector("input"))), "Accept should remove the input before the frame")
  check(A.isReadonlyArrayNonEmpty(frames), "The attachment check should run in a queued frame")
  frame()
  check(starts === 0, "An unattached picker started an upload")

  drawPicker(false)
  chooseFile(file)
  frame()
  check(starts === 1, "The attached picker should start exactly one upload")
  const reportProgress = O.getOrThrow(progress)
  reportProgress(file, 25)
  check(frames.length === 1, "Progress should queue one frame before the picker is released")
  yield* clearRoot
  // Leave the registry alive for the picker atom's one-second idle TTL and the next sweep.
  yield* Effect.sleep("1100 millis")
  check(A.isReadonlyArrayEmpty(frames), "Releasing the picker should clear existing frames")
  reportProgress(file, 50)
  check(A.isReadonlyArrayEmpty(frames), "Late progress scheduled another frame")
}).pipe(Effect.scoped)

const stepperCases = Effect.gen(function* () {
  const registry = AtomRegistry.make()
  yield* Effect.addFinalizer(() => Effect.sync(() => registry.dispose()))
  yield* Effect.addFinalizer(() => clearRoot)
  const trigger = (step: string) => find<HTMLButtonElement>(`[data-step="${step}"]`)
  const initialRef = (_node: HTMLDivElement | null) => undefined
  const nextRef = (node: HTMLDivElement | null) => {
    if (node instanceof HTMLDivElement) trigger("b").click()
  }
  const draw = (steps: ReadonlyArray<string>, replaceRef: boolean) => {
    ReactDOM.flushSync(() =>
      root.render(
        <RegistryContext.Provider value={registry}>
          <Stepper defaultValue="a">
            <StepperList>
              {A.map(steps, (step) => (
                <StepperItem
                  key={step}
                  value={step}
                  completed={step === "c" && replaceRef}
                  {...(step === "c" ? { ref: replaceRef ? nextRef : initialRef } : {})}
                >
                  <StepperTrigger data-step={step}>{step}</StepperTrigger>
                </StepperItem>
              ))}
            </StepperList>
          </Stepper>
        </RegistryContext.Provider>
      )
    )
  }
  const settle = Effect.callback<void>((resume) => {
    queueMicrotask(() => resume(Effect.sync(() => ReactDOM.flushSync(() => undefined))))
  })
  draw(["a", "b", "c"], false)
  yield* settle
  const a = trigger("a")
  const c = trigger("c")
  draw(["a", "c", "b"], false)
  yield* settle
  check(trigger("a") === a && trigger("c") === c, "Keyed triggers should survive reordering")
  check(c.getAttribute("aria-posinset") === "2", "The moved trigger should be second")
  check(trigger("b").getAttribute("aria-posinset") === "3", "The other trigger should be third")
  a.focus()
  ReactDOM.flushSync(() => a.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })))
  yield* settle
  check(document.activeElement === c, "Right arrow should focus the trigger in the new second position")
  check(c.getAttribute("aria-selected") === "true", "Arrow focus should activate the moved trigger")

  draw(["a", "c", "b"], true)
  yield* settle
  check(trigger("b").getAttribute("aria-selected") === "true", "The caller ref's activation should survive settling")
}).pipe(Effect.scoped)

const searchCases = Effect.gen(function* () {
  const registry = AtomRegistry.make()
  yield* Effect.addFinalizer(() => Effect.sync(() => registry.dispose()))
  yield* Effect.addFinalizer(() => clearRoot)
  function SearchFixture() {
    const table = useTable({
      features: dataTableFeatures,
      data: [],
      columns: [],
      initialState: { globalFilter: "brass" }
    })
    return (
      <>
        <div tabIndex={-1} data-page />
        <Input aria-label="Editor" />
        <div role="dialog" aria-label="Edit item">
          <Input aria-label="Dialog editor" />
        </div>
        <TableSearch table={table} placeholder="Search items" working={false} maxLength={100} shortcutHint={true} />
      </>
    )
  }
  ReactDOM.flushSync(() =>
    root.render(
      <RegistryContext.Provider value={registry}>
        <SearchFixture />
      </RegistryContext.Provider>
    )
  )
  const page = find<HTMLElement>("[data-page]")
  const search = find<HTMLInputElement>("[role=searchbox]")
  const editor = find<HTMLInputElement>('input[aria-label="Editor"]')
  const dialog = find<HTMLInputElement>("[role=dialog] input")
  const press = (target: HTMLElement, key: string, modifiers?: KeyboardEventInit) => {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...modifiers })
    target.dispatchEvent(event)
    return event.defaultPrevented
  }

  page.focus()
  check(press(page, "/"), "Slash from the page should be prevented")
  check(document.activeElement === search, "Slash from the page should focus search")
  check(search.selectionStart === 0 && search.selectionEnd === 5, "Slash should select all of the held search")

  search.setSelectionRange(2, 2)
  editor.focus()
  check(!press(editor, "/"), "Slash in an editor should keep its default action")
  check(document.activeElement === editor, "Slash should leave focus in the editor")
  check(search.selectionStart === 2 && search.selectionEnd === 2, "Slash in an editor should leave search selection")

  dialog.focus()
  for (const modifiers of [{ ctrlKey: true }, { metaKey: true }]) {
    check(!press(dialog, "k", modifiers), "A command shortcut in a dialog should keep its default action")
    check(document.activeElement === dialog, "A command shortcut should leave focus in the dialog")
    check(search.selectionStart === 2 && search.selectionEnd === 2, "A dialog shortcut should leave search selection")
  }
}).pipe(Effect.scoped)

const skeletonCase = Effect.gen(function* () {
  const registry = AtomRegistry.make({ initialValues: [[isNarrow, false]] })
  yield* Effect.addFinalizer(() => Effect.sync(() => registry.dispose()))
  yield* Effect.addFinalizer(() => clearRoot)
  ReactDOM.flushSync(() =>
    root.render(
      <RegistryContext.Provider value={registry}>
        <ReviewSkeleton />
      </RegistryContext.Provider>
    )
  )
  const grid = find<HTMLTableElement>('[data-slot="sticky-table"]')
  const columns = A.fromIterable(host.querySelectorAll<HTMLTableColElement>("colgroup col"))
  const widths = A.map(columns, (column) => column.style.width)
  const expected = ["240px", ...A.makeBy(8, () => "120px"), ""]
  check(
    widths.length === expected.length && A.every(widths, (width, index) => O.contains(A.get(expected, index), width)),
    "The ten review columns should keep their widths, with the last column flexible"
  )
  check(grid.style.minWidth === "1440px", "The flexible review column should contribute 240px to the minimum width")
}).pipe(Effect.scoped)

Effect.runCallback(
  pickerCases.pipe(
    Effect.andThen(stepperCases),
    Effect.andThen(searchCases),
    Effect.andThen(skeletonCase),
    Effect.ensuring(Effect.sync(() => root.unmount()))
  ),
  {
    onExit: Exit.match({
      onSuccess: () => {
        document.body.dataset.result = "passed"
      },
      onFailure: (cause) => {
        document.body.dataset.result = "failed"
        document.body.textContent = Cause.pretty(cause)
      }
    })
  }
)
