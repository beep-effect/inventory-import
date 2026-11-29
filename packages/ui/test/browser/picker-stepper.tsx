/**
 * Runs the real picker and stepper in Chromium so refs, keyboard focus and input attachment behave as in the app.
 *
 * @packageDocumentation
 */
import { RegistryContext } from "@effect/atom-react"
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
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"

const host = document.createElement("div")
document.body.append(host)
const root = createRoot(host)
const clearRoot = Effect.sync(() => flushSync(() => root.render(null)))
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
    flushSync(() =>
      root.render(
        <RegistryContext.Provider value={registry}>
          <FileUpload
            key={String(remove)}
            onUpload={onUpload}
            onAccept={() => {
              if (remove) flushSync(() => root.render(null))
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
    flushSync(() =>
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
    queueMicrotask(() => resume(Effect.sync(() => flushSync(() => undefined))))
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
  flushSync(() => a.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })))
  yield* settle
  check(document.activeElement === c, "Right arrow should focus the trigger in the new second position")
  check(c.getAttribute("aria-selected") === "true", "Arrow focus should activate the moved trigger")

  draw(["a", "c", "b"], true)
  yield* settle
  check(trigger("b").getAttribute("aria-selected") === "true", "The caller ref's activation should survive settling")
}).pipe(Effect.scoped)

Effect.runCallback(pickerCases.pipe(Effect.andThen(stepperCases), Effect.ensuring(Effect.sync(() => root.unmount()))), {
  onExit: Exit.match({
    onSuccess: () => {
      document.body.dataset.result = "passed"
    },
    onFailure: (cause) => {
      document.body.dataset.result = "failed"
      document.body.textContent = Cause.pretty(cause)
    }
  })
})
