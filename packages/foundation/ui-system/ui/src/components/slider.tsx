/**
 * Renders a range track with one thumb per supplied value. Without a controlled or default value, it starts at both
 * endpoints, so it renders a thumb for each.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import {
  Slider as SliderPart,
  SliderControl as SliderControlPart,
  SliderIndicator as SliderIndicatorPart,
  SliderThumb as SliderThumbPart,
  SliderTrack as SliderTrackPart,
  SliderValue as SliderValuePart
} from "@ui-sdk/react/slider"
import { cn } from "cn"
import type * as React from "react"

// ui-sdk's Slider: the root is a group around the thumbs; each thumb holds a visually hidden range input that takes
// focus, so its ring is drawn from `:has(:focus-visible)`. The thumbs and the indicator are placed along the track by
// ui-sdk's inline styles. Every part writes its own `data-slot` and `data-orientation`.

function SliderControl({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SliderControlPart>, "className"> & { readonly className?: string }) {
  return (
    <SliderControlPart
      className={cn(
        "relative flex w-full touch-none items-center select-none data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col",
        className
      )}
      {...props}
    />
  )
}

function SliderTrack({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SliderTrackPart>, "className"> & { readonly className?: string }) {
  return (
    <SliderTrackPart
      className={cn(
        "relative grow rounded-full bg-muted data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5",
        className
      )}
      {...props}
    />
  )
}

function SliderIndicator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SliderIndicatorPart>, "className"> & { readonly className?: string }) {
  return (
    <SliderIndicatorPart
      className={cn(
        "rounded-full bg-primary data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full",
        className
      )}
      {...props}
    />
  )
}

function SliderThumb({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SliderThumbPart>, "className"> & { readonly className?: string }) {
  return (
    <SliderThumbPart
      className={cn(
        "block size-4 shrink-0 rounded-full border border-primary bg-white shadow-sm ring-ring/50 transition-[color,box-shadow] hover:ring-4 has-[:focus-visible]:ring-4 data-disabled:pointer-events-none data-disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

function SliderValue({
  className,
  ...props
}: Omit<React.ComponentProps<typeof SliderValuePart>, "className"> & { readonly className?: string }) {
  return <SliderValuePart className={cn("text-sm text-muted-foreground tabular-nums", className)} {...props} />
}

type SliderProps = Omit<React.ComponentProps<typeof SliderPart>, "className"> & {
  readonly className?: string
  /** Names each thumb for screen readers, in value order ("Minimum", "Maximum"). */
  readonly thumbLabels?: ReadonlyArray<string>
}

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  thumbLabels,
  children,
  ...props
}: SliderProps) {
  // Only its length is read (one thumb per value), so it is worked out in each draw. With neither value given, the
  // slider starts at both ends, as it always has.
  const start = defaultValue ?? [min, max]
  const shown = value ?? start
  const count = A.isArray(shown) ? shown.length : 1

  return (
    <SliderPart
      {...(value === undefined ? { defaultValue: start } : { value })}
      min={min}
      max={max}
      className={cn(
        "relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col",
        className
      )}
      {...props}
    >
      {children ?? (
        <SliderControl>
          <SliderTrack>
            <SliderIndicator />
            {A.makeBy(count, (index) => (
              <SliderThumb key={index} index={index} aria-label={thumbLabels?.[index]} />
            ))}
          </SliderTrack>
        </SliderControl>
      )}
    </SliderPart>
  )
}

export {
  /**
   * Adjust one value or a range by moving the thumb for each supplied value; `thumbLabels` names each thumb.
   *
   * @category constructors
   */
  Slider,
  /**
   * Press anywhere along the slider to move the nearest thumb there.
   *
   * @category constructors
   */
  SliderControl,
  /**
   * See the filled part of the track, up to one thumb or between a range's thumbs.
   *
   * @category constructors
   */
  SliderIndicator,
  /**
   * Drag or step one of the slider's values; give each thumb of a range its own `aria-label`.
   *
   * @category constructors
   */
  SliderThumb,
  /**
   * See the rail the thumbs move along.
   *
   * @category constructors
   */
  SliderTrack,
  /**
   * Read the slider's formatted value, a range joined with an en dash.
   *
   * @category constructors
   */
  SliderValue
}
