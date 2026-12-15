import {
  TabsList as TabsListPart,
  TabsPanel as TabsPanelPart,
  Tabs as TabsPart,
  TabsTab as TabsTabPart
} from "@ui-sdk/react/tabs"
import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { kitChoices } from "@inventory/ui/KitChoices.data"

// ui-sdk's Tabs: the value is `string | null` (`null` selects nothing), `activation` replaces `activationMode`, and
// every part writes its own `data-slot` and `data-orientation`; the selected tab and its panel carry `data-selected`.

function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: Omit<React.ComponentProps<typeof TabsPart>, "className"> & { readonly className?: string }) {
  return (
    <TabsPart
      orientation={orientation}
      className={cn("group/tabs flex gap-2 data-[orientation=horizontal]:flex-col", className)}
      {...props}
    />
  )
}

const tabsListVariants = cva(
  "group/tabs-list inline-flex w-fit items-center justify-center rounded-lg p-[3px] text-muted-foreground group-data-[orientation=horizontal]/tabs:h-9 group-data-[orientation=vertical]/tabs:h-fit group-data-[orientation=vertical]/tabs:flex-col data-[variant=line]:rounded-none",
  {
    variants: {
      variant: kitChoices.tabsListVariant.bind({
        default: "bg-muted",
        line: "gap-1 bg-transparent"
      })
    },
    defaultVariants: {
      variant: kitChoices.tabsListVariant.initial
    }
  }
)

function TabsList({
  className,
  variant = "default",
  ...props
}: Omit<React.ComponentProps<typeof TabsListPart>, "className"> &
  VariantProps<typeof tabsListVariants> & { readonly className?: string }) {
  return <TabsListPart data-variant={variant} className={cn(tabsListVariants({ variant }), className)} {...props} />
}

function TabsTab({
  className,
  ...props
}: Omit<React.ComponentProps<typeof TabsTabPart>, "className"> & { readonly className?: string }) {
  return (
    <TabsTabPart
      className={cn(
        "relative inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-2 py-1 text-sm font-medium whitespace-nowrap text-foreground/60 transition-all group-data-[orientation=vertical]/tabs:w-full group-data-[orientation=vertical]/tabs:justify-start hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50 group-data-[variant=default]/tabs-list:data-selected:shadow-sm group-data-[variant=line]/tabs-list:data-selected:shadow-none dark:text-muted-foreground dark:hover:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        "group-data-[variant=line]/tabs-list:bg-transparent group-data-[variant=line]/tabs-list:data-selected:bg-transparent dark:group-data-[variant=line]/tabs-list:data-selected:border-transparent dark:group-data-[variant=line]/tabs-list:data-selected:bg-transparent",
        "data-selected:bg-background data-selected:text-foreground dark:data-selected:border-input dark:data-selected:bg-input/30 dark:data-selected:text-foreground",
        "after:absolute after:bg-foreground after:opacity-0 after:transition-opacity group-data-[orientation=horizontal]/tabs:after:inset-x-0 group-data-[orientation=horizontal]/tabs:after:bottom-[-5px] group-data-[orientation=horizontal]/tabs:after:h-0.5 group-data-[orientation=vertical]/tabs:after:inset-y-0 group-data-[orientation=vertical]/tabs:after:-right-1 group-data-[orientation=vertical]/tabs:after:w-0.5 group-data-[variant=line]/tabs-list:data-selected:after:opacity-100",
        className
      )}
      {...props}
    />
  )
}

function TabsPanel({
  className,
  ...props
}: Omit<React.ComponentProps<typeof TabsPanelPart>, "className"> & { readonly className?: string }) {
  return <TabsPanelPart className={cn("flex-1 outline-none", className)} {...props} />
}

export {
  /**
   * Switch between panels while keeping their triggers and selected value in one group.
   *
   * @category constructors
   */
  Tabs,
  /**
   * Find the available panels in a row or column of tab triggers.
   *
   * @category constructors
   */
  TabsList,
  /**
   * Select the panel with the matching value using the keyboard or pointer.
   *
   * @category constructors
   */
  TabsTab,
  /**
   * Read the panel associated with the selected tab.
   *
   * @category constructors
   */
  TabsPanel,
  /**
   * Choose the CSS classes for the tab strip’s visual variant.
   *
   * @category converting
   */
  tabsListVariants
}
