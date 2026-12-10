import {
  AvatarFallback as AvatarFallbackPart,
  AvatarImage as AvatarImagePart,
  Avatar as AvatarPart
} from "@ui-sdk/react/avatar"
import { cn } from "cn"

// ui-sdk's Avatar: each part writes its own `data-slot` and `data-loading-status` (idle, loading, loaded, error); the
// image keeps its own hidden styles until it loads. `data-size` is ours.

function Avatar({
  className,
  size = "default",
  ...props
}: Omit<React.ComponentProps<typeof AvatarPart>, "className"> & {
  readonly className?: string
  readonly size?: "default" | "sm" | "lg"
}) {
  return (
    <AvatarPart
      data-size={size}
      className={cn(
        "group/avatar relative flex size-8 shrink-0 overflow-hidden rounded-full select-none data-[size=lg]:size-10 data-[size=sm]:size-6",
        className
      )}
      {...props}
    />
  )
}

function AvatarImage({
  className,
  ...props
}: Omit<React.ComponentProps<typeof AvatarImagePart>, "className"> & { readonly className?: string }) {
  return <AvatarImagePart className={cn("aspect-square size-full", className)} {...props} />
}

function AvatarFallback({
  className,
  ...props
}: Omit<React.ComponentProps<typeof AvatarFallbackPart>, "className"> & { readonly className?: string }) {
  return (
    <AvatarFallbackPart
      className={cn(
        "flex size-full items-center justify-center rounded-full bg-muted text-sm text-muted-foreground group-data-[size=sm]/avatar:text-xs",
        className
      )}
      {...props}
    />
  )
}

function AvatarBadge({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="avatar-badge"
      className={cn(
        "absolute right-0 bottom-0 z-10 inline-flex items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-background select-none",
        "group-data-[size=sm]/avatar:size-2 group-data-[size=sm]/avatar:[&>svg]:hidden",
        "group-data-[size=default]/avatar:size-2.5 group-data-[size=default]/avatar:[&>svg]:size-2",
        "group-data-[size=lg]/avatar:size-3 group-data-[size=lg]/avatar:[&>svg]:size-2",
        className
      )}
      {...props}
    />
  )
}

function AvatarGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="avatar-group"
      className={cn(
        "group/avatar-group flex -space-x-2 *:data-[slot=avatar]:ring-2 *:data-[slot=avatar]:ring-background",
        className
      )}
      {...props}
    />
  )
}

function AvatarGroupCount({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="avatar-group-count"
      className={cn(
        "relative flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm text-muted-foreground ring-2 ring-background group-has-data-[size=lg]/avatar-group:size-10 group-has-data-[size=sm]/avatar-group:size-6 [&>svg]:size-4 group-has-data-[size=lg]/avatar-group:[&>svg]:size-5 group-has-data-[size=sm]/avatar-group:[&>svg]:size-3",
        className
      )}
      {...props}
    />
  )
}

export {
  /**
   * Recognize a person by their picture or fallback in a consistently sized frame.
   *
   * @category constructors
   */
  Avatar,
  /**
   * Display the person’s picture once the image loads.
   *
   * @category constructors
   */
  AvatarImage,
  /**
   * Identify the person by initials or a placeholder while their picture is unavailable.
   *
   * @category constructors
   */
  AvatarFallback,
  /**
   * See a small status indicator over the edge of a person’s avatar.
   *
   * @category constructors
   */
  AvatarBadge,
  /**
   * See the people in a group as a row of overlapping avatars.
   *
   * @category constructors
   */
  AvatarGroup,
  /**
   * See how many additional people a group represents beyond the avatars shown.
   *
   * @category constructors
   */
  AvatarGroupCount
}
