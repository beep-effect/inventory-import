/**
 * Shares series labels, icons and theme colors between a responsive chart, its tooltip and its legend. Each
 * chart scopes its color variables to its own container.
 *
 * @packageDocumentation
 */

"use client"

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { cn } from "cn"
import * as React from "react"
import type { TooltipValueType } from "recharts"
import * as RechartsPrimitive from "recharts"

// Format: { THEME_NAME: CSS_SELECTOR }
const THEMES = { light: "", dark: ".dark" } as const

const INITIAL_DIMENSION = { width: 320, height: 200 } as const
type TooltipNameType = number | string

/**
 * Maps series keys to their display labels, icons and fixed or theme-specific colors.
 *
 * @category models
 */
export type ChartConfig = Record<
  string,
  {
    label?: React.ReactNode
    icon?: React.ComponentType
  } & ({ color?: string; theme?: never } | { color?: never; theme: Record<keyof typeof THEMES, string> })
>

type ChartContextProps = {
  config: ChartConfig
}

const ChartContext = React.createContext<ChartContextProps | null>(null)

function useChart() {
  // The tooltip and legend read the config their chart was drawn with, as faceted.tsx and sortable.tsx do; an atom
  // would need it written during the draw or after it, in an effect.
  // oxlint-disable-next-line no-restricted-properties
  const context = React.useContext(ChartContext)

  if (context === null) {
    throw new Error("useChart must be used within a <ChartContainer />")
  }

  return context
}

function ChartContainer({
  id,
  className,
  children,
  config,
  initialDimension = INITIAL_DIMENSION,
  ...props
}: React.ComponentProps<"div"> & {
  config: ChartConfig
  children: React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>["children"]
  initialDimension?: {
    width: number
    height: number
  }
}) {
  const uniqueId = React.useId()
  const chartId = `chart-${id ?? pipe(uniqueId, Str.replace(/:/g, ""))}`

  return (
    <ChartContext.Provider value={{ config }}>
      <div
        data-slot="chart"
        data-chart={chartId}
        className={cn(
          "flex aspect-video justify-center text-xs [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/50 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-hidden [&_.recharts-polar-grid_[stroke='#ccc']]:stroke-border [&_.recharts-radial-bar-background-sector]:fill-muted [&_.recharts-rectangle.recharts-tooltip-cursor]:fill-muted [&_.recharts-reference-line_[stroke='#ccc']]:stroke-border [&_.recharts-sector]:outline-hidden [&_.recharts-sector[stroke='#fff']]:stroke-transparent [&_.recharts-surface]:outline-hidden",
          className
        )}
        {...props}
      >
        <ChartStyle id={chartId} config={config} />
        <RechartsPrimitive.ResponsiveContainer initialDimension={initialDimension}>
          {children}
        </RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  )
}

const ChartStyle = ({ id, config }: { id: string; config: ChartConfig }) => {
  const colorConfig = A.filter(
    R.toEntries(config),
    ([, config]) =>
      (config.theme !== undefined && config.theme !== null) ||
      (typeof config.color === "string" && Str.isNonEmpty(config.color))
  )

  if (A.isReadonlyArrayEmpty(colorConfig)) {
    return null
  }

  return (
    <style
      dangerouslySetInnerHTML={{
        __html: A.join(
          A.map(
            R.toEntries(THEMES),
            ([theme, prefix]) => `
${prefix} [data-chart=${id}] {
${A.join(
  // A colour that is not there gives an empty line, as the `null` upstream's native `join` drew as "".
  A.map(colorConfig, ([key, itemConfig]) => {
    const color = itemConfig.theme?.[theme as keyof typeof itemConfig.theme] ?? itemConfig.color
    return color !== undefined && Str.isNonEmpty(color) ? `  --color-${key}: ${color};` : ""
  }),
  "\n"
)}
}
`
          ),
          "\n"
        )
      }}
    />
  )
}

const ChartTooltip = RechartsPrimitive.Tooltip

function ChartTooltipContent({
  active,
  payload,
  className,
  indicator = "dot",
  hideLabel = false,
  hideIndicator = false,
  label,
  labelFormatter,
  labelClassName,
  formatter,
  color,
  nameKey,
  labelKey
}: React.ComponentProps<typeof RechartsPrimitive.Tooltip> &
  React.ComponentProps<"div"> & {
    hideLabel?: boolean
    hideIndicator?: boolean
    indicator?: "line" | "dot" | "dashed"
    nameKey?: string
    labelKey?: string
  } & Omit<RechartsPrimitive.DefaultTooltipContentProps<TooltipValueType, TooltipNameType>, "accessibilityLayer">) {
  const { config } = useChart()

  // A plain value (local change): it was a memo, and the tooltip draws it once per draw either way.
  const tooltipLabel = (() => {
    if (hideLabel || payload == null || A.isReadonlyArrayEmpty(payload)) {
      return null
    }

    const [item] = payload
    const key = `${labelKey ?? item?.dataKey ?? item?.name ?? "value"}`
    const itemConfig = getPayloadConfigFromPayload(config, item, key)
    const value =
      (labelKey === undefined || Str.isEmpty(labelKey)) && typeof label === "string"
        ? (config[label]?.label ?? label)
        : itemConfig?.label

    if (labelFormatter !== undefined) {
      return <div className={cn("font-medium", labelClassName)}>{labelFormatter(value, payload)}</div>
    }

    if (!P.isTruthy(value)) {
      return null
    }

    return <div className={cn("font-medium", labelClassName)}>{value}</div>
  })()

  if (active !== true || payload == null || A.isReadonlyArrayEmpty(payload)) {
    return null
  }

  const nestLabel = payload.length === 1 && indicator !== "dot"

  return (
    <div
      className={cn(
        "grid min-w-[8rem] items-start gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl",
        className
      )}
    >
      {!nestLabel ? tooltipLabel : null}
      <div className="grid gap-1.5">
        {A.map(
          A.filter(payload, (item) => item.type !== "none"),
          (item, index) => {
            const key = `${nameKey ?? item.name ?? item.dataKey ?? "value"}`
            const itemConfig = getPayloadConfigFromPayload(config, item, key)
            const indicatorColor = color ?? item.payload?.fill ?? item.color

            return (
              <div
                key={index}
                className={cn(
                  "flex w-full flex-wrap items-stretch gap-2 [&>svg]:h-2.5 [&>svg]:w-2.5 [&>svg]:text-muted-foreground",
                  indicator === "dot" && "items-center"
                )}
              >
                {formatter !== undefined &&
                item?.value !== undefined &&
                item.name !== undefined &&
                !(typeof item.name === "string" && Str.isEmpty(item.name)) &&
                item.name !== 0 &&
                !Number.isNaN(item.name) ? (
                  formatter(item.value, item.name, item, index, item.payload)
                ) : (
                  <>
                    {itemConfig?.icon !== undefined ? (
                      <itemConfig.icon />
                    ) : (
                      !hideIndicator && (
                        <div
                          className={cn("shrink-0 rounded-[2px] border-(--color-border) bg-(--color-bg)", {
                            "h-2.5 w-2.5": indicator === "dot",
                            "w-1": indicator === "line",
                            "w-0 border-[1.5px] border-dashed bg-transparent": indicator === "dashed",
                            "my-0.5": nestLabel && indicator === "dashed"
                          })}
                          style={
                            {
                              "--color-bg": indicatorColor,
                              "--color-border": indicatorColor
                            } as React.CSSProperties
                          }
                        />
                      )
                    )}
                    <div
                      className={cn(
                        "flex flex-1 justify-between leading-none",
                        nestLabel ? "items-end" : "items-center"
                      )}
                    >
                      <div className="grid gap-1.5">
                        {nestLabel ? tooltipLabel : null}
                        <span className="text-muted-foreground">{itemConfig?.label ?? item.name}</span>
                      </div>
                      {item.value != null && (
                        <span className="font-mono font-medium text-foreground tabular-nums">
                          {typeof item.value === "number" ? item.value.toLocaleString() : String(item.value)}
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>
            )
          }
        )}
      </div>
    </div>
  )
}

const ChartLegend = RechartsPrimitive.Legend

function ChartLegendContent({
  className,
  hideIcon = false,
  payload,
  position = "bottom",
  nameKey
}: React.ComponentProps<"div"> & {
  hideIcon?: boolean
  nameKey?: string
} & Omit<RechartsPrimitive.DefaultLegendContentProps, "align" | "verticalAlign"> &
  Pick<React.ComponentProps<typeof RechartsPrimitive.Legend>, "position">) {
  const { config } = useChart()

  if (payload == null || A.isReadonlyArrayEmpty(payload)) {
    return null
  }

  return (
    <div className={cn("flex items-center justify-center gap-4", position === "top" ? "pb-3" : "pt-3", className)}>
      {A.map(
        A.filter(payload, (item) => item.type !== "none"),
        (item, index) => {
          const key = `${nameKey ?? item.dataKey ?? "value"}`
          const itemConfig = getPayloadConfigFromPayload(config, item, key)

          return (
            <div
              key={index}
              className={cn("flex items-center gap-1.5 [&>svg]:h-3 [&>svg]:w-3 [&>svg]:text-muted-foreground")}
            >
              {itemConfig?.icon !== undefined && !hideIcon ? (
                <itemConfig.icon />
              ) : (
                <div
                  className="h-2 w-2 shrink-0 rounded-[2px]"
                  style={{
                    backgroundColor: item.color
                  }}
                />
              )}
              {itemConfig?.label}
            </div>
          )
        }
      )}
    </div>
  )
}

// Use the first string found at `payload[key]` or `payload.payload[key]` as the config key, in that order. Use `key` if neither is a string or if the selected key is absent from the config.
const getPayloadConfigFromPayload: {
  (payload: unknown, key: string): (config: ChartConfig) => ChartConfig[string] | undefined
  (config: ChartConfig, payload: unknown, key: string): ChartConfig[string] | undefined
} = dual(3, (config: ChartConfig, payload: unknown, key: string): ChartConfig[string] | undefined => {
  if (typeof payload !== "object" || payload === null) {
    return undefined
  }

  const payloadPayload =
    "payload" in payload && typeof payload.payload === "object" && payload.payload !== null
      ? payload.payload
      : undefined

  let configLabelKey: string = key

  if (key in payload && typeof payload[key as keyof typeof payload] === "string") {
    configLabelKey = payload[key as keyof typeof payload] as string
  } else if (
    payloadPayload !== undefined &&
    key in payloadPayload &&
    typeof payloadPayload[key as keyof typeof payloadPayload] === "string"
  ) {
    configLabelKey = payloadPayload[key as keyof typeof payloadPayload] as string
  }

  return configLabelKey in config ? config[configLabelKey] : config[key]
})

export {
  /**
   * View a responsive chart whose series share the container’s labels and colors.
   *
   * @category constructors
   */
  ChartContainer,
  /**
   * Inspect the values associated with an active point in the chart.
   *
   * @category constructors
   */
  ChartTooltip,
  /**
   * Read series labels, indicators and values for the active point.
   *
   * @category constructors
   */
  ChartTooltipContent,
  /**
   * Identify the data series represented in the chart.
   *
   * @category constructors
   */
  ChartLegend,
  /**
   * Match a series to its legend entry by the configured label and marker.
   *
   * @category constructors
   */
  ChartLegendContent,
  /**
   * Apply the configured series colors to one chart across its supported themes.
   *
   * @category constructors
   */
  ChartStyle
}
