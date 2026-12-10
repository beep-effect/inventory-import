import { Textarea as TextareaPart } from "@ui-sdk/react/textarea"
import { cn } from "cn"

type TextareaProps = Omit<React.ComponentProps<typeof TextareaPart>, "className"> & {
  readonly className?: string | undefined
}

// ui-sdk's Textarea: a native `textarea` wired to its Field, with Input's change reasons. `onSubmit` is its
// submit-shortcut callback `(value, details)`, not the form event. `field-sizing-content` grows it, so `autoResize`
// stays unset. `data-slot="textarea"` is the part's own.
function Textarea({ className, ...props }: TextareaProps) {
  return (
    <TextareaPart
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export {
  /**
   * Enter and edit text across multiple lines.
   *
   * @category constructors
   */
  Textarea
}
