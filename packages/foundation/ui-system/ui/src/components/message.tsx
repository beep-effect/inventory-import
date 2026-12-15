import { cn } from "cn"

import { feedbackParts } from "@inventory/ui/FeedbackParts.data"

function MessageGroup({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="message-group" className={cn(feedbackParts.MessageGroup.className, className)} {...props} />
}

function Message({ className, align = "start", ...props }: React.ComponentProps<"div"> & { align?: "start" | "end" }) {
  return (
    <div data-slot="message" data-align={align} className={cn(feedbackParts.Message.className, className)} {...props} />
  )
}

function MessageAvatar({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="message-avatar" className={cn(feedbackParts.MessageAvatar.className, className)} {...props} />
}

function MessageContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div data-slot="message-content" className={cn(feedbackParts.MessageContent.className, className)} {...props} />
  )
}

function MessageHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="message-header" className={cn(feedbackParts.MessageHeader.className, className)} {...props} />
}

function MessageFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="message-footer" className={cn(feedbackParts.MessageFooter.className, className)} {...props} />
}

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
