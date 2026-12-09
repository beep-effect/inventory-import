"use client"

import type { StickToBottomState } from "@ui-sdk/core"
import { createStickToBottom, definePrimitive } from "@ui-sdk/core"
import { createParts } from "@ui-sdk/react/primitive"
import { cn } from "cn"
import { ArrowDownIcon } from "lucide-react"

import { Button } from "@inventory/ui/components/button"

// A conversation that follows new messages at its end and lets go when the reader scrolls up, on ui-sdk's
// `createStickToBottom`. The root holds the state and writes it as presence attributes: `data-following` (new
// content scrolls into view), `data-at-bottom` (the end is in view) and `data-unseen` (something arrived below while
// the reader was up the page). The viewport is the scroller, a `log` a keyboard can scroll; the button jumps back to
// the end and is `data-active` only while the end is out of view. Older messages added above keep the reader's place
// on their own; content that grows at its top calls `prepend()` on the behaviour first, which no screen needs yet.

type MessageScrollerOptions = {
  /** Whether it starts at the end, following; `false` opens it where the reader is. Default `true`. */
  readonly initial?: boolean
  /** How close to the end, in pixels, still counts as at the bottom. Default 24. */
  readonly threshold?: number
}

const messageScroller = definePrimitive({
  name: "message-scroller",
  options: { initial: "boolean", threshold: "number" },
  state: (options: MessageScrollerOptions): StickToBottomState => ({
    following: options.initial !== false,
    atBottom: options.initial !== false,
    unseen: false
  }),
  api: (context) => {
    const { initial, threshold } = context.options()
    const stick = createStickToBottom({
      initial: initial !== false,
      threshold: threshold ?? 24,
      onChange: (state) => context.store.set(state)
    })
    return {
      stick,
      // The button hides once the end is in view, so focus moves to the log it scrolled.
      jumpToEnd: () => {
        stick.scrollToBottom({ behavior: "smooth" })
        context.element("viewport")?.focus()
      }
    }
  },
  slots: (slot) => ({
    root: slot({
      attrs: (state) => ({
        "data-following": state.following ? "" : undefined,
        "data-at-bottom": state.atBottom ? "" : undefined,
        "data-unseen": state.unseen ? "" : undefined
      })
    }),
    viewport: slot({
      role: "log",
      attrs: (state) => ({
        tabindex: "0",
        "data-following": state.following ? "" : undefined
      }),
      bind: (el, part) => part.api.stick.connect(el)
    }),
    content: slot({}),
    item: slot({}),
    button: slot({
      role: "button",
      focus: "native",
      press: ({ api }) => api.jumpToEnd(),
      attrs: (state) => ({
        type: "button",
        tabindex: state.atBottom ? "-1" : undefined,
        "aria-hidden": state.atBottom ? "true" : undefined,
        "data-active": state.atBottom ? undefined : ""
      })
    })
  })
})

const parts = createParts(messageScroller, {
  root: "div",
  viewport: "div",
  content: "div",
  item: "div",
  button: "button"
})

function MessageScroller({
  className,
  ...props
}: Omit<React.ComponentProps<typeof parts.Root>, "className"> & { readonly className?: string }) {
  return (
    <parts.Root
      className={cn("group/message-scroller relative flex size-full min-h-0 flex-col overflow-hidden", className)}
      {...props}
    />
  )
}

function MessageScrollerViewport({
  className,
  ...props
}: Omit<React.ComponentProps<typeof parts.Viewport>, "className"> & { readonly className?: string }) {
  return (
    <parts.Viewport
      className={cn(
        "size-full min-h-0 min-w-0 scroll-fade-b scrollbar-thin scrollbar-gutter-stable overflow-y-auto overscroll-contain contain-content",
        className
      )}
      {...props}
    />
  )
}

function MessageScrollerContent({
  className,
  ...props
}: Omit<React.ComponentProps<typeof parts.Content>, "className"> & { readonly className?: string }) {
  return <parts.Content className={cn("flex h-max min-h-full flex-col gap-8", className)} {...props} />
}

function MessageScrollerItem({
  className,
  ...props
}: Omit<React.ComponentProps<typeof parts.Item>, "className"> & { readonly className?: string }) {
  return (
    <parts.Item
      className={cn("min-w-0 shrink-0 [contain-intrinsic-size:auto_10rem] [content-visibility:auto]", className)}
      {...props}
    />
  )
}

// Drawn with our `Button`; only the end is a destination now.
function MessageScrollerButton({
  className,
  children,
  render,
  variant = "secondary",
  size = "icon-sm",
  ...props
}: Omit<React.ComponentProps<typeof parts.Button>, "className"> & {
  readonly className?: string
  readonly variant?: React.ComponentProps<typeof Button>["variant"]
  readonly size?: React.ComponentProps<typeof Button>["size"]
}) {
  return (
    <parts.Button
      className={cn(
        "absolute inset-s-1/2 bottom-4 -translate-x-1/2 border-border bg-background text-foreground transition-[translate,scale,opacity] duration-200 not-data-active:pointer-events-none not-data-active:translate-y-full not-data-active:scale-95 not-data-active:opacity-0 not-data-active:duration-400 not-data-active:ease-[cubic-bezier(0.7,0,0.84,0)] hover:bg-muted hover:text-foreground data-active:translate-y-0 data-active:scale-100 data-active:opacity-100 data-active:ease-[cubic-bezier(0.23,1,0.32,1)] rtl:translate-x-1/2",
        className
      )}
      render={render ?? <Button variant={variant} size={size} />}
      {...props}
    >
      {children ?? (
        <>
          <ArrowDownIcon />
          <span className="sr-only">Scroll to end</span>
        </>
      )}
    </parts.Button>
  )
}

export {
  /**
   * Read a conversation that follows new messages at its end until the reader scrolls up.
   *
   * @category constructors
   */
  MessageScroller,
  /**
   * Scroll the visible window over the message history.
   *
   * @category constructors
   */
  MessageScrollerViewport,
  /**
   * Lay out the message sequence inside its scrolling viewport.
   *
   * @category constructors
   */
  MessageScrollerContent,
  /**
   * Read one message in the conversation.
   *
   * @category constructors
   */
  MessageScrollerItem,
  /**
   * Jump back to the end of the conversation when it is out of view.
   *
   * @category constructors
   */
  MessageScrollerButton
}
