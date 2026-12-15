/**
 * The choices a renderer offers independently, with the default of each first.
 *
 * @packageDocumentation
 */

import { kitChoice } from "./KitPart.rules.ts"

/**
 * The kit's selectable appearances, sizes, orientations and interaction treatments.
 *
 * @category constants
 */
export const kitChoices = {
  collapsible: kitChoice("Collapsible")(["Closed", "Open"]),
  dataGridDataCell: kitChoice("DataGridDataCell")([
    "text",
    "long-text",
    "url",
    "date",
    "number",
    "boolean",
    "select",
    "multi-select",
    "file"
  ]),
  listTableCell: kitChoice("ListTableCell")(["Plain", "Number", "Name", "Sentence"]),
  pageTheme: kitChoice("PageTheme")(["Light", "Dark"]),
  switchSize: kitChoice("SwitchSize")(["default", "sm"]),
  alertVariant: kitChoice("AlertVariant")(["default", "destructive"]),
  attachmentMediaVariant: kitChoice("AttachmentMediaVariant")(["icon", "image"]),
  attachmentOrientation: kitChoice("AttachmentOrientation")(["horizontal", "vertical"]),
  attachmentSize: kitChoice("AttachmentSize")(["default", "sm", "xs"]),
  badgeSize: kitChoice("BadgeSize")(["default", "count"]),
  badgeVariant: kitChoice("BadgeVariant")(["default", "secondary", "destructive", "outline", "ghost", "link"]),
  bubbleReactionsAlign: kitChoice("BubbleReactionsAlign")(["end", "start"]),
  bubbleReactionsSide: kitChoice("BubbleReactionsSide")(["bottom", "top"]),
  bubbleVariant: kitChoice("BubbleVariant")([
    "default",
    "secondary",
    "muted",
    "tinted",
    "outline",
    "ghost",
    "destructive"
  ]),
  buttonGroupOrientation: kitChoice("ButtonGroupOrientation")(["horizontal", "vertical"]),
  buttonLook: kitChoice("ButtonLook")(["default", "placeholder", "field", "handle"]),
  buttonSize: kitChoice("ButtonSize")([
    "default",
    "xs",
    "sm",
    "lg",
    "icon",
    "icon-xs",
    "icon-sm",
    "icon-lg",
    "touch",
    "icon-touch",
    "row"
  ]),
  buttonVariant: kitChoice("ButtonVariant")([
    "default",
    "destructive",
    "outline",
    "secondary",
    "ghost",
    "link",
    "quiet",
    "hint",
    "attention"
  ]),
  commandGroupSize: kitChoice("CommandGroupSize")(["default", "roomy"]),
  commandVariant: kitChoice("CommandVariant")(["default", "bare"]),
  emptyMediaVariant: kitChoice("EmptyMediaVariant")(["default", "icon"]),
  fieldOrientation: kitChoice("FieldOrientation")(["vertical", "horizontal", "responsive"]),
  hoverCardTriggerVariant: kitChoice("HoverCardTriggerVariant")(["default", "text"]),
  inputGroupAddonAlign: kitChoice("InputGroupAddonAlign")(["inline-start", "inline-end", "block-start", "block-end"]),
  inputGroupButtonSize: kitChoice("InputGroupButtonSize")(["xs", "sm", "icon-xs", "icon-sm"]),
  inputGroupInputVariant: kitChoice("InputGroupInputVariant")(["default", "figures"]),
  inputGroupVariant: kitChoice("InputGroupVariant")(["default", "cell"]),
  itemMediaVariant: kitChoice("ItemMediaVariant")(["default", "icon", "image"]),
  itemSize: kitChoice("ItemSize")(["default", "sm"]),
  itemVariant: kitChoice("ItemVariant")(["default", "outline", "muted"]),
  markerVariant: kitChoice("MarkerVariant")(["default", "separator", "border"]),
  menuCheckboxItemIcons: kitChoice("MenuCheckboxItemIcons")(["default", "muted"]),
  menuTriggerVariant: kitChoice("MenuTriggerVariant")(["default", "heading", "total"]),
  popoverContentSize: kitChoice("PopoverContentSize")(["default", "flush", "tight", "tight-stack", "stack", "menu"]),
  popoverContentVariant: kitChoice("PopoverContentVariant")(["default", "cell", "note", "alert"]),
  selectCasing: kitChoice("SelectCasing")(["default", "lower"]),
  sidebarMenuButtonSize: kitChoice("SidebarMenuButtonSize")(["default", "sm", "lg"]),
  sidebarMenuButtonVariant: kitChoice("SidebarMenuButtonVariant")(["default", "outline"]),
  sortableContentLayout: kitChoice("SortableContentLayout")(["default", "list", "filterGrid"]),
  sortableItemLayout: kitChoice("SortableItemLayout")(["default", "row", "filterRow"]),
  tableCellFocus: kitChoice("TableCellFocus")(["default", "grid"]),
  tableCellPlace: kitChoice("TableCellPlace")(["default", "held"]),
  tableCellSize: kitChoice("TableCellSize")(["default", "menu", "spacer", "group"]),
  tableCellTone: kitChoice("TableCellTone")(["default", "refused", "group"]),
  tableFooterVariant: kitChoice("TableFooterVariant")(["default", "held"]),
  tableHeaderVariant: kitChoice("TableHeaderVariant")(["default", "held"]),
  tableHeadFocus: kitChoice("TableHeadFocus")(["default", "grid"]),
  tableHeadPlace: kitChoice("TableHeadPlace")(["default", "held"]),
  tableHeadSize: kitChoice("TableHeadSize")(["default", "menu", "sub"]),
  tableRowVariant: kitChoice("TableRowVariant")(["default", "still", "spacer"]),
  tabsListVariant: kitChoice("TabsListVariant")(["default", "line"]),
  toggleSize: kitChoice("ToggleSize")(["default", "sm", "lg"]),
  toggleVariant: kitChoice("ToggleVariant")(["default", "outline"])
} as const
