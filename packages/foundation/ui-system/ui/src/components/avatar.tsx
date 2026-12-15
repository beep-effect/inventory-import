import {
  AvatarFallback as AvatarFallbackPart,
  AvatarImage as AvatarImagePart,
  Avatar as AvatarPart
} from "@ui-sdk/react/avatar"
import { cn } from "cn"

import { styledPart } from "@inventory/ui/StyledPart.rules"
import { feedbackParts } from "@inventory/ui/components/FeedbackParts.data"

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
  return <AvatarPart data-size={size} className={cn(feedbackParts.Avatar.className, className)} {...props} />
}

const AvatarImage = styledPart(AvatarImagePart)(feedbackParts.AvatarImage)

const AvatarFallback = styledPart(AvatarFallbackPart)(feedbackParts.AvatarFallback)

function AvatarBadge({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="avatar-badge"
      className={cn(
        feedbackParts.AvatarBadge.className,
        "group-data-[size=sm]/avatar:size-2 group-data-[size=sm]/avatar:[&>svg]:hidden",
        "group-data-[size=default]/avatar:size-2.5 group-data-[size=default]/avatar:[&>svg]:size-2",
        "group-data-[size=lg]/avatar:size-3 group-data-[size=lg]/avatar:[&>svg]:size-2",
        className
      )}
      {...props}
    />
  )
}

const AvatarGroup = styledPart("div")({ ...feedbackParts.AvatarGroup, attributes: { "data-slot": "avatar-group" } })

const AvatarGroupCount = styledPart("div")({
  ...feedbackParts.AvatarGroupCount,
  attributes: { "data-slot": "avatar-group-count" }
})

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
