import { cn } from "cn"

import { styledPart } from "@inventory/ui/StyledPart.rules"
import { feedbackParts } from "@inventory/ui/components/FeedbackParts.data"

const MessageGroup = styledPart("div")({ ...feedbackParts.MessageGroup, attributes: { "data-slot": "message-group" } })

function Message({ className, align = "start", ...props }: React.ComponentProps<"div"> & { align?: "start" | "end" }) {
  return (
    <div data-slot="message" data-align={align} className={cn(feedbackParts.Message.className, className)} {...props} />
  )
}

const MessageAvatar = styledPart("div")({
  ...feedbackParts.MessageAvatar,
  attributes: { "data-slot": "message-avatar" }
})

const MessageContent = styledPart("div")({
  ...feedbackParts.MessageContent,
  attributes: { "data-slot": "message-content" }
})

const MessageHeader = styledPart("div")({
  ...feedbackParts.MessageHeader,
  attributes: { "data-slot": "message-header" }
})

const MessageFooter = styledPart("div")({
  ...feedbackParts.MessageFooter,
  attributes: { "data-slot": "message-footer" }
})

export {
  /**
   * Read messages from the same conversation together.
   *
   * @category constructors
   */
  MessageGroup,
  /**
   * Read one message along with its author and supporting details.
   *
   * @category constructors
   */
  Message,
  /**
   * Identify the speaker from the avatar beside a message.
   *
   * @category constructors
   */
  MessageAvatar,
  /**
   * Read the body of a message.
   *
   * @category constructors
   */
  MessageContent,
  /**
   * Find supporting information beneath the message body.
   *
   * @category constructors
   */
  MessageFooter,
  /**
   * Identify the author or context above a message.
   *
   * @category constructors
   */
  MessageHeader
}
