/**
 * A toggle button, and a group of them that shares one list of pressed values. A group hands its size, appearance
 * and spacing to the toggles inside it.
 *
 * @packageDocumentation
 */

"use client"

import {
  ToggleGroup as ToggleGroupPart,
  ToggleIcon as ToggleIconPart,
  Toggle as TogglePart
} from "@ui-sdk/react/toggle"
import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"
import * as React from "react"

import { controlParts } from "@inventory/ui/ControlParts.data"
import { kitChoices } from "@inventory/ui/KitChoices.data"
import { nativeParts } from "@inventory/ui/NativeParts.data"

const ToggleIconHost = nativeParts.ToggleIcon.bind({ ToggleIcon: ToggleIconPart })

// ui-sdk's Toggle: a button that writes `aria-pressed` and `data-pressed`. Inside a `ToggleGroup` the group's value
// (always a list) decides which toggles are pressed, and a disabled toggle stays focusable with `aria-disabled`, so
// the disabled look reads `data-disabled`. Each part writes its own `data-slot` (`toggle`, `toggle-group`,
// `toggle-icon`); `data-variant`, `data-size` and `data-spacing` are ours.

const toggleVariants = cva(controlParts.ToggleSurface.className, {
  variants: {
    variant: kitChoices.toggleVariant.bind({
      default: "bg-transparent",
      outline: "border border-input bg-transparent shadow-xs hover:bg-accent hover:text-accent-foreground"
    }),
    size: kitChoices.toggleSize.bind({
      default: "h-9 min-w-9 px-2",
      sm: "h-8 min-w-8 px-1.5",
      lg: "h-10 min-w-10 px-2.5"
    })
  },
  defaultVariants: {
    variant: kitChoices.toggleVariant.initial,
    size: kitChoices.toggleSize.initial
  }
})

type ToggleLook = VariantProps<typeof toggleVariants>

type GroupLook = ToggleLook & { readonly spacing: number }

// `undefined` outside a group: a toggle on its own draws only its own variant and size.
const ToggleGroupContext = React.createContext<GroupLook | undefined>(undefined)

function Toggle({
  className,
  variant,
  size,
  ...props
}: Omit<React.ComponentProps<typeof TogglePart>, "className"> & ToggleLook & { readonly className?: string }) {
  // The toggles read the variant, size and spacing their group was drawn with, as faceted.tsx and sortable.tsx do; an
  // atom would need them written during the draw or after it, in an effect.
  // oxlint-disable-next-line no-restricted-properties
  const group = React.useContext(ToggleGroupContext)

  if (group === undefined) {
    return <TogglePart className={cn(toggleVariants({ variant, size, className }))} {...props} />
  }

  const look = { variant: group.variant || variant, size: group.size || size }

  return (
    <TogglePart
      data-variant={look.variant}
      data-size={look.size}
      data-spacing={group.spacing}
      className={cn(
        toggleVariants(look),
        controlParts.Toggle.className,
        "data-[spacing=0]:rounded-none data-[spacing=0]:shadow-none data-[spacing=0]:first:rounded-l-md data-[spacing=0]:last:rounded-r-md data-[spacing=0]:data-[variant=outline]:border-l-0 data-[spacing=0]:data-[variant=outline]:first:border-l",
        className
      )}
      {...props}
    />
  )
}

function ToggleIcon({ ...props }: React.ComponentProps<typeof ToggleIconPart>) {
  return <ToggleIconHost {...props} />
}

function ToggleGroup<T extends string = string>({
  className,
  variant,
  size,
  spacing = 0,
  children,
  ...props
}: Omit<React.ComponentProps<typeof ToggleGroupPart<T>>, "className" | "children"> &
  ToggleLook & {
    readonly className?: string
    readonly children?: React.ReactNode
    readonly spacing?: number
  }) {
  const gap: React.CSSProperties & { readonly "--gap": number } = { "--gap": spacing }

  return (
    <ToggleGroupPart<T>
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      style={gap}
      className={cn(controlParts.ToggleGroup.className, className)}
      {...props}
    >
      <ToggleGroupContext.Provider value={{ variant, size, spacing }}>{children}</ToggleGroupContext.Provider>
    </ToggleGroupPart>
  )
}

export {
  /**
   * Switch an option between pressed and unpressed states; inside a `ToggleGroup`, give it the `value` it stands for.
   *
   * @category constructors
   */
  Toggle,
  /**
   * Select one or several options from a group of toggle buttons; its value is always a list.
   *
   * @category constructors
   */
  ToggleGroup,
  /**
   * See an icon inside a toggle, flipped in right-to-left text with `mirror`.
   *
   * @category constructors
   */
  ToggleIcon,
  /**
   * Choose CSS classes for the size and visual treatment of a toggle.
   *
   * @category converting
   */
  toggleVariants
}
