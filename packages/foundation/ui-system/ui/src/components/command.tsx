"use client"

import {
  CommandEmpty as CommandEmptyPart,
  CommandGroupLabel as CommandGroupLabelPart,
  CommandGroup as CommandGroupPart,
  CommandInput as CommandInputPart,
  CommandItemIcon as CommandItemIconPart,
  CommandItem as CommandItemPart,
  CommandItemText as CommandItemTextPart,
  CommandList as CommandListPart,
  Command as CommandPart,
  CommandSeparator as CommandSeparatorPart,
  CommandShortcut as CommandShortcutPart,
  CommandStatus as CommandStatusPart
} from "@ui-sdk/react/command"
import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"
import { SearchIcon } from "lucide-react"

import { kitChoices } from "@inventory/ui/KitChoices.data"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@inventory/ui/components/dialog"

// ui-sdk's Command: a search field over an always-open list. Focus stays in the field while the arrow keys move the
// highlight (`data-highlighted`). The root's `query`/`onQueryChange` hold the search text (the input's old `value`), its
// `value` is the highlighted command, and `onAction(value, details)` runs the chosen one; an item's own
// `onSelect(event)` runs first, and `event.preventDefault()` skips `onAction`. `filter` is `"fuzzy"` by default, or
// `"contains"`, `"startsWith"`, a function, or `false` for results already filtered. Each part writes its own
// `data-slot`; `className` is a string here.

// Local addition: `variant="bare"` is a list inside a panel that already draws the popover (a cell's choices): no
// background or outline of its own, a pixel inside the panel's edge.
const commandVariants = cva(
  "flex h-full w-full flex-col overflow-hidden rounded-md bg-popover text-popover-foreground",
  {
    variants: { variant: kitChoices.commandVariant.bind({ default: "", bare: "bg-transparent p-px outline-none" }) },
    defaultVariants: { variant: kitChoices.commandVariant.initial }
  }
)

function Command({
  className,
  variant = "default",
  ...props
}: Omit<React.ComponentProps<typeof CommandPart>, "className"> &
  VariantProps<typeof commandVariants> & { readonly className?: string }) {
  return <CommandPart className={cn(commandVariants({ variant }), className)} {...props} />
}

function CommandDialog({
  title = "Command Palette",
  description = "Search for a command to run...",
  children,
  className,
  showCloseButton = true,
  ...props
}: Omit<React.ComponentProps<typeof Dialog>, "children"> & {
  readonly title?: string
  readonly description?: string
  readonly className?: string
  readonly showCloseButton?: boolean
  readonly children?: React.ReactNode
}) {
  return (
    <Dialog {...props}>
      <DialogContent className={cn("overflow-hidden p-0", className)} showCloseButton={showCloseButton}>
        <DialogHeader className="sr-only">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <Command className="[&_[data-slot=command-group-label]]:px-2 [&_[data-slot=command-group-label]]:font-medium [&_[data-slot=command-group-label]]:text-muted-foreground [&_[data-slot=command-group]]:px-2 [&_[data-slot=command-group]:not([hidden])_~[data-slot=command-group]]:pt-0 [&_[data-slot=command-input-wrapper]]:h-12 [&_[data-slot=command-input-wrapper]_svg]:h-5 [&_[data-slot=command-input-wrapper]_svg]:w-5 [&_[data-slot=command-input]]:h-12 [&_[data-slot=command-item]]:px-2 [&_[data-slot=command-item]]:py-3 [&_[data-slot=command-item]_svg]:h-5 [&_[data-slot=command-item]_svg]:w-5">
          {children}
        </Command>
      </DialogContent>
    </Dialog>
  )
}

// Our wrapper `div` (`command-input-wrapper`) holds the search icon beside the field. Name the field with `aria-label`.
function CommandInput({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CommandInputPart>, "className"> & { readonly className?: string }) {
  return (
    <div data-slot="command-input-wrapper" className="flex h-9 items-center gap-2 border-b px-3">
      <SearchIcon className="size-4 shrink-0 opacity-50" aria-hidden="true" />
      <CommandInputPart
        className={cn(
          "flex h-10 w-full rounded-md bg-transparent py-3 text-sm outline-hidden placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        {...props}
      />
    </div>
  )
}

function CommandList({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CommandListPart>, "className"> & { readonly className?: string }) {
  return (
    <CommandListPart
      className={cn("max-h-[300px] scroll-py-1 overflow-x-hidden overflow-y-auto", className)}
      {...props}
    />
  )
}

// Shown while no command matches, and announced when it appears. ui-sdk places it outside the list.
function CommandEmpty({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CommandEmptyPart>, "className"> & { readonly className?: string }) {
  return <CommandEmptyPart className={cn("py-6 text-center text-sm", className)} {...props} />
}

// A polite live region for loading and result counts; its content is usually a function of its state.
function CommandStatus({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CommandStatusPart>, "className"> & { readonly className?: string }) {
  return <CommandStatusPart className={cn("py-6 text-center text-sm text-muted-foreground", className)} {...props} />
}

function CommandGroupLabel({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CommandGroupLabelPart>, "className"> & { readonly className?: string }) {
  return (
    <CommandGroupLabelPart
      className={cn("px-2 py-1.5 text-xs font-medium text-muted-foreground", className)}
      {...props}
    />
  )
}

// Local addition: `size="roomy"` gives the group's choices a little more room from the list's edge.
const commandGroupVariants = cva("overflow-hidden p-1 text-foreground", {
  variants: { size: kitChoices.commandGroupSize.bind({ default: "", roomy: "p-1.5" }) },
  defaultVariants: { size: kitChoices.commandGroupSize.initial }
})

// The old `heading` prop is kept as a convenience: it renders a `CommandGroupLabel` first, which names the group.
function CommandGroup({
  className,
  size = "default",
  heading,
  children,
  ...props
}: Omit<React.ComponentProps<typeof CommandGroupPart>, "className" | "children"> &
  VariantProps<typeof commandGroupVariants> & {
    readonly className?: string
    readonly heading?: React.ReactNode
    readonly children?: React.ReactNode
  }) {
  return (
    <CommandGroupPart className={cn(commandGroupVariants({ size }), className)} {...props}>
      {heading !== undefined && <CommandGroupLabel>{heading}</CommandGroupLabel>}
      {children}
    </CommandGroupPart>
  )
}

function CommandSeparator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CommandSeparatorPart>, "className"> & { readonly className?: string }) {
  return <CommandSeparatorPart className={cn("-mx-1 h-px bg-border", className)} {...props} />
}

function CommandItem({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CommandItemPart>, "className"> & { readonly className?: string }) {
  return (
    <CommandItemPart
      className={cn(
        "relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground data-pending:opacity-70 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

function CommandItemIcon({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CommandItemIconPart>, "className"> & { readonly className?: string }) {
  return <CommandItemIconPart className={cn("flex shrink-0 items-center justify-center", className)} {...props} />
}

// The command's text, with the part the search matched in a `<mark>`, drawn bold rather than highlighted.
function CommandItemText({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CommandItemTextPart>, "className"> & { readonly className?: string }) {
  return (
    <CommandItemTextPart
      className={cn("truncate [&_mark]:bg-transparent [&_mark]:font-semibold [&_mark]:text-current", className)}
      {...props}
    />
  )
}

// Inside an item it shows that item's `shortcut`, formatted for the platform; it also takes its own `shortcut`, or
// children.
function CommandShortcut({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CommandShortcutPart>, "className"> & { readonly className?: string }) {
  return (
    <CommandShortcutPart
      className={cn("ml-auto text-xs tracking-widest text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  /**
   * Find a command by typing and choosing from the resulting list.
   *
   * @category constructors
   */
  Command,
  /**
   * Open the command palette in a dialog.
   *
   * @category constructors
   */
  CommandDialog,
  /**
   * Narrow the command list by entering a search term.
   *
   * @category constructors
   */
  CommandInput,
  /**
   * Browse the commands matching the current search.
   *
   * @category constructors
   */
  CommandList,
  /**
   * Learn that no command matches the current search.
   *
   * @category constructors
   */
  CommandEmpty,
  /**
   * Hear that results are loading, or how many match.
   *
   * @category constructors
   */
  CommandStatus,
  /**
   * Browse related commands under a shared heading.
   *
   * @category constructors
   */
  CommandGroup,
  /**
   * Read the heading that names a group of commands.
   *
   * @category constructors
   */
  CommandGroupLabel,
  /**
   * Run a command by selecting its entry in the list.
   *
   * @category constructors
   */
  CommandItem,
  /**
   * Recognize a command by its icon, which screen readers and the search skip.
   *
   * @category constructors
   */
  CommandItemIcon,
  /**
   * Read a command's name, with the part the search matched marked.
   *
   * @category constructors
   */
  CommandItemText,
  /**
   * Read the shortcut alongside a command.
   *
   * @category constructors
   */
  CommandShortcut,
  /**
   * Distinguish neighboring groups of commands in the palette.
   *
   * @category constructors
   */
  CommandSeparator
}
