/**
 * Theme bindings for the kit's feedback parts. The descriptions carry keys and words only.
 *
 * @packageDocumentation
 */

import { decorativePart, kitPart, namedPart } from "@inventory/ui/KitPart.rules"

/**
 * The feedback parts and their treatments in the current theme.
 *
 * @category constants
 */
export const feedbackParts = {
  MarkerSurface: kitPart("MarkerSurface")({
    Base: "group/marker relative flex min-h-4 w-full items-center gap-2 text-left text-sm text-muted-foreground [&_svg:not([class*='size-'])]:size-4 [a]:underline [a]:underline-offset-3 [a]:hover:text-foreground"
  }),
  ItemMediaSurface: kitPart("ItemMediaSurface")({
    Base: "flex shrink-0 items-center justify-center gap-2 group-has-[[data-slot=item-description]]/item:translate-y-0.5 group-has-[[data-slot=item-description]]/item:self-start [&_svg]:pointer-events-none"
  }),
  ItemSurface: kitPart("ItemSurface")({
    Base: "group/item flex flex-wrap items-center rounded-md border border-transparent text-sm transition-colors duration-100 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 [a]:transition-colors [a]:hover:bg-accent/50"
  }),
  EmptyMediaSurface: kitPart("EmptyMediaSurface")({
    Base: "mb-2 flex shrink-0 items-center justify-center [&_svg]:pointer-events-none [&_svg]:shrink-0"
  }),
  BubbleReactionsSurface: kitPart("BubbleReactionsSurface")({
    Base: "absolute z-10 flex w-fit shrink-0 items-center justify-center gap-1 rounded-full bg-muted px-1.5 py-0.5 text-sm ring-3 ring-card has-[button]:p-0"
  }),
  BubbleSurface: kitPart("BubbleSurface")({
    Base: "group/bubble relative flex w-fit max-w-[80%] min-w-0 flex-col gap-1 group-data-[align=end]/message:self-end data-[align=end]:self-end data-[variant=ghost]:max-w-full"
  }),
  AttachmentMediaSurface: kitPart("AttachmentMediaSurface")({
    Base: "relative flex aspect-square w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-foreground group-data-[orientation=vertical]/attachment:w-full group-data-[size=sm]/attachment:w-8 group-data-[size=xs]/attachment:w-7 group-data-[size=xs]/attachment:rounded-md group-data-[status=error]/attachment:bg-destructive/10 group-data-[status=error]/attachment:text-destructive group-data-[orientation=vertical]/attachment:*:data-[slot=spinner]:size-6! [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 group-data-[orientation=vertical]/attachment:[&_svg:not([class*='size-'])]:size-6 group-data-[size=xs]/attachment:[&_svg:not([class*='size-'])]:size-3.5"
  }),
  AttachmentSurface: kitPart("AttachmentSurface")({
    Base: "group/attachment relative flex w-fit max-w-full min-w-0 shrink-0 flex-wrap rounded-xl border bg-card text-card-foreground transition-colors focus-within:ring-1 focus-within:ring-ring/50 has-[>a,>button]:hover:bg-muted/50 data-[status=error]:border-destructive/30 data-[status=idle]:border-dashed"
  }),
  AlertSurface: kitPart("AlertSurface")({
    Base: "relative grid w-full grid-cols-[0_1fr] items-start gap-y-0.5 rounded-lg border px-4 py-3 text-sm has-[>svg]:grid-cols-[calc(var(--spacing)*4)_1fr] has-[>svg]:gap-x-3 [&>svg]:size-4 [&>svg]:translate-y-0.5 [&>svg]:text-current"
  }),
  AlertDescription: kitPart("AlertDescription")({
    Base: "col-start-2 grid justify-items-start gap-1 text-sm text-muted-foreground [&_p]:leading-relaxed"
  }),
  AlertTitle: kitPart("AlertTitle")({ Base: "col-start-2 line-clamp-1 min-h-4 font-medium tracking-tight" }),
  AttachmentActions: kitPart("AttachmentActions")({
    Base: "relative z-20 flex shrink-0 items-center group-data-[orientation=vertical]/attachment:absolute group-data-[orientation=vertical]/attachment:top-3 group-data-[orientation=vertical]/attachment:right-3 group-data-[orientation=vertical]/attachment:gap-1"
  }),
  AttachmentContent: kitPart("AttachmentContent")({
    Base: "max-w-full min-w-0 flex-1 leading-tight group-data-[orientation=vertical]/attachment:px-1"
  }),
  AttachmentDescription: kitPart("AttachmentDescription")({
    Base: "mt-0.5 block min-w-0 truncate text-xs text-muted-foreground group-data-[status=error]/attachment:text-destructive/80"
  }),
  AttachmentGroup: kitPart("AttachmentGroup")({
    Base: "flex min-w-0 scroll-fade-x snap-x snap-mandatory scroll-px-1 scrollbar-none gap-3 overflow-x-auto overscroll-x-contain py-1 *:data-[slot=attachment]:flex-none *:data-[slot=attachment]:snap-start"
  }),
  AttachmentTitle: kitPart("AttachmentTitle")({
    Base: "block max-w-full min-w-0 truncate font-medium group-data-[status=processing]/attachment:shimmer group-data-[status=uploading]/attachment:shimmer"
  }),
  Avatar: kitPart("Avatar")({
    Base: "group/avatar relative flex size-8 shrink-0 overflow-hidden rounded-full select-none data-[size=lg]:size-10 data-[size=sm]:size-6"
  }),
  AvatarBadge: kitPart("AvatarBadge")({
    Base: "absolute right-0 bottom-0 z-10 inline-flex items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-background select-none"
  }),
  AvatarFallback: kitPart("AvatarFallback")({
    Base: "flex size-full items-center justify-center rounded-full bg-muted text-sm text-muted-foreground group-data-[size=sm]/avatar:text-xs"
  }),
  AvatarGroup: kitPart("AvatarGroup")({
    Base: "group/avatar-group flex -space-x-2 *:data-[slot=avatar]:ring-2 *:data-[slot=avatar]:ring-background"
  }),
  AvatarGroupCount: kitPart("AvatarGroupCount")({
    Base: "relative flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm text-muted-foreground ring-2 ring-background group-has-data-[size=lg]/avatar-group:size-10 group-has-data-[size=sm]/avatar-group:size-6 [&>svg]:size-4 group-has-data-[size=lg]/avatar-group:[&>svg]:size-5 group-has-data-[size=sm]/avatar-group:[&>svg]:size-3"
  }),
  AvatarImage: kitPart("AvatarImage")({ Base: "aspect-square size-full" }),
  BubbleGroup: kitPart("BubbleGroup")({ Base: "flex min-w-0 flex-col gap-2" }),
  Empty: kitPart("Empty")({
    Base: "flex min-w-0 flex-1 flex-col items-center justify-center gap-6 rounded-lg border-dashed p-6 text-center text-balance md:p-12"
  }),
  EmptyContent: kitPart("EmptyContent")({
    Base: "flex w-full max-w-sm min-w-0 flex-col items-center gap-4 text-sm text-balance"
  }),
  EmptyDescription: kitPart("EmptyDescription")({
    Base: "text-sm/relaxed text-muted-foreground [&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary"
  }),
  EmptyHeader: kitPart("EmptyHeader")({ Base: "flex max-w-sm flex-col items-center gap-2 text-center" }),
  EmptyTitle: kitPart("EmptyTitle")({ Base: "text-lg font-medium tracking-tight" }),
  ItemActions: kitPart("ItemActions")({ Base: "flex items-center gap-2" }),
  ItemContent: kitPart("ItemContent")({ Base: "flex flex-1 flex-col gap-1 [&+[data-slot=item-content]]:flex-none" }),
  ItemDescription: kitPart("ItemDescription")({
    Base: "line-clamp-2 text-sm leading-normal font-normal text-balance text-muted-foreground"
  }),
  ItemFooter: kitPart("ItemFooter")({ Base: "flex basis-full items-center justify-between gap-2" }),
  ItemGroup: kitPart("ItemGroup")({ Base: "group/item-group flex flex-col" }),
  ItemHeader: kitPart("ItemHeader")({ Base: "flex basis-full items-center justify-between gap-2" }),
  ItemSeparator: kitPart("ItemSeparator")({ Base: "my-0" }),
  ItemTitle: kitPart("ItemTitle")({ Base: "flex w-fit items-center gap-2 text-sm leading-snug font-medium" }),
  MarkerContent: kitPart("MarkerContent")({
    Base: "min-w-0 wrap-break-word group-data-[variant=separator]/marker:flex-none group-data-[variant=separator]/marker:text-center *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground"
  }),
  MarkerIcon: decorativePart("MarkerIcon")({ Base: "size-4 shrink-0 [&_svg:not([class*='size-'])]:size-4" }),
  Message: kitPart("Message")({
    Base: "group/message relative flex w-full min-w-0 gap-2 text-sm data-[align=end]:flex-row-reverse"
  }),
  MessageAvatar: kitPart("MessageAvatar")({
    Base: "flex w-fit min-w-8 shrink-0 items-center justify-center self-end overflow-hidden rounded-full bg-muted group-has-data-[slot=message-footer]/message:-translate-y-8"
  }),
  MessageContent: kitPart("MessageContent")({
    Base: "flex w-full min-w-0 flex-col gap-2.5 wrap-break-word group-data-[align=end]/message:*:data-slot:self-end"
  }),
  MessageFooter: kitPart("MessageFooter")({
    Base: "flex max-w-full min-w-0 items-center px-3 text-xs font-medium text-muted-foreground group-has-data-[variant=ghost]/message:px-0 group-data-[align=end]/message:justify-end"
  }),
  MessageGroup: kitPart("MessageGroup")({ Base: "flex min-w-0 flex-col gap-2" }),
  MessageHeader: kitPart("MessageHeader")({
    Base: "flex max-w-full min-w-0 items-center px-3 text-xs font-medium text-muted-foreground group-has-data-[variant=ghost]/message:px-0"
  }),
  MessageScroller: kitPart("MessageScroller")({
    Base: "group/message-scroller relative flex size-full min-h-0 flex-col overflow-hidden"
  }),
  MessageScrollerButton: kitPart("MessageScrollerButton")({
    Base: "absolute inset-s-1/2 bottom-4 -translate-x-1/2 border-border bg-background text-foreground transition-[translate,scale,opacity] duration-200",
    NotDataActive:
      "not-data-active:pointer-events-none not-data-active:translate-y-full not-data-active:scale-95 not-data-active:opacity-0 not-data-active:duration-400 not-data-active:ease-[cubic-bezier(0.7,0,0.84,0)]",
    Hover: "hover:bg-muted hover:text-foreground",
    Active:
      "data-active:translate-y-0 data-active:scale-100 data-active:opacity-100 data-active:ease-[cubic-bezier(0.23,1,0.32,1)]",
    Rtl: "rtl:translate-x-1/2"
  }),
  MessageScrollerContent: kitPart("MessageScrollerContent")({ Base: "flex h-max min-h-full flex-col gap-8" }),
  MessageScrollerItem: kitPart("MessageScrollerItem")({
    Base: "min-w-0 shrink-0 [contain-intrinsic-size:auto_10rem] [content-visibility:auto]"
  }),
  MessageScrollerViewport: kitPart("MessageScrollerViewport")({
    Base: "size-full min-h-0 min-w-0 scroll-fade-b scrollbar-thin scrollbar-gutter-stable overflow-y-auto overscroll-contain contain-content"
  }),
  Progress: kitPart("Progress")({ Base: "group/progress relative h-2 w-full" }),
  Spinner: namedPart("Spinner")("Loading")({ Base: "size-4 animate-spin" })
} as const
