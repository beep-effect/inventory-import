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
import { navigationParts } from "@inventory/ui/NavigationParts.data"

// ui-sdk's Tabs: the value is `string | null` (`null` selects nothing), `activation` replaces `activationMode`, and
// every part writes its own `data-slot` and `data-orientation`; the selected tab and its panel carry `data-selected`.

function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: Omit<React.ComponentProps<typeof TabsPart>, "className"> & { readonly className?: string }) {
  return <TabsPart orientation={orientation} className={cn(navigationParts.Tabs.className, className)} {...props} />
}

const tabsListVariants = cva(navigationParts.TabsListSurface.className, {
  variants: {
    variant: kitChoices.tabsListVariant.bind({
      default: "bg-muted",
      line: "gap-1 bg-transparent"
    })
  },
  defaultVariants: {
    variant: kitChoices.tabsListVariant.initial
  }
})

function TabsList({
  className,
  variant = kitChoices.tabsListVariant.initial,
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
        navigationParts.TabsTab.className,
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
  return <TabsPanelPart className={cn(navigationParts.TabsPanel.className, className)} {...props} />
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
