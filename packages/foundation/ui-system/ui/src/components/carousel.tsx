/**
 * Connects the carousel viewport, slides and navigation buttons to one Embla instance. The buttons follow its
 * current scroll position and disable when there is no previous or next slide.
 *
 * @packageDocumentation
 */

"use client"

import { useAtomValue } from "@effect/atom-react"
import * as Atom from "effect/reactivity/Atom"

import { cn } from "cn"
import type { UseEmblaCarouselType } from "embla-carousel-react"
import useEmblaCarousel from "embla-carousel-react"
import { ArrowLeft, ArrowRight } from "lucide-react"
import * as React from "react"

import { Button } from "@inventory/ui/components/button"

type CarouselApi = UseEmblaCarouselType[1]
type UseCarouselParameters = Parameters<typeof useEmblaCarousel>
type CarouselOptions = UseCarouselParameters[0]
type CarouselPlugin = UseCarouselParameters[1]
type EmblaPluginType = NonNullable<CarouselPlugin>[number]

type CarouselProps = {
  opts?: CarouselOptions
  plugins?: CarouselPlugin
  orientation?: "horizontal" | "vertical"
  setApi?: (api: CarouselApi) => void
}

type CarouselContextProps = {
  carouselRef: ReturnType<typeof useEmblaCarousel>[0]
  api: ReturnType<typeof useEmblaCarousel>[1]
  scrollPrev: () => void
  scrollNext: () => void
  canScrollPrev: boolean
  canScrollNext: boolean
} & CarouselProps

const CarouselContext = React.createContext<CarouselContextProps | null>(null)

function useCarousel() {
  // The parts read the carousel's Embla ref and API from the draw, as faceted.tsx and sortable.tsx do; an atom would
  // need them written during the draw or after it, in an effect.
  // oxlint-disable-next-line no-restricted-properties
  const context = React.useContext(CarouselContext)

  if (context === null) {
    throw new Error("useCarousel must be used within a <Carousel />")
  }

  return context
}

/** Whether one carousel can scroll back and on, made for each carousel (its `useId`). */
const carouselEdges = Atom.family((_instance: string) =>
  Atom.make<{ readonly canScrollPrev: boolean; readonly canScrollNext: boolean }>({
    canScrollPrev: false,
    canScrollNext: false
  })
)

/** One carousel on screen: the `setApi` it was last drawn with, and the plugin that follows its Embla API. */
interface CarouselInstance {
  readonly setApi: React.RefObject<((api: CarouselApi) => void) | undefined>
  readonly follow: EmblaPluginType
}

/**
 * One carousel's instance, made for each carousel (its `useId`), outliving a second with nobody reading it so the one
 * read in the draw is the one mounted. Its plugin is how the carousel follows Embla without an effect: Embla calls
 * `init` when it makes its API (and again on a new one) and `destroy` when it lets it go, where upstream's two effects
 * handed the API to `setApi` and listened for "select" and "reInit".
 */
const carouselInstance = Atom.family((instance: string) =>
  Atom.readable((get): CarouselInstance => {
    const registry = get.registry
    const setApi: React.RefObject<((api: CarouselApi) => void) | undefined> = { current: undefined }
    let following: NonNullable<CarouselApi> | undefined
    const onSelect = (api: NonNullable<CarouselApi>) => {
      registry.set(carouselEdges(instance), { canScrollPrev: api.canScrollPrev(), canScrollNext: api.canScrollNext() })
    }
    const follow: EmblaPluginType = {
      name: "carouselEdges",
      options: {},
      init: (api) => {
        following = api
        setApi.current?.(api)
        onSelect(api)
        api.on("reInit", onSelect)
        api.on("select", onSelect)
      },
      destroy: () => {
        following?.off("reInit", onSelect)
        following?.off("select", onSelect)
        following = undefined
      }
    }
    return { setApi, follow }
  }).pipe(Atom.setIdleTTL("1 second"))
)

function Carousel({
  orientation = "horizontal",
  opts,
  setApi,
  plugins,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & CarouselProps) {
  const id = React.useId()
  const carousel = useAtomValue(carouselInstance(id))
  const [carouselRef, api] = useEmblaCarousel(
    {
      ...opts,
      axis: orientation === "horizontal" ? "x" : "y"
    },
    [...(plugins ?? []), carousel.follow]
  )
  const { canScrollPrev, canScrollNext } = useAtomValue(carouselEdges(id))
  carousel.setApi.current = setApi

  const scrollPrev = () => {
    api?.scrollPrev()
  }

  const scrollNext = () => {
    api?.scrollNext()
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault()
      scrollPrev()
    } else if (event.key === "ArrowRight") {
      event.preventDefault()
      scrollNext()
    }
  }

  return (
    <CarouselContext.Provider
      value={{
        carouselRef,
        api: api,
        opts,
        orientation: orientation || (opts?.axis === "y" ? "vertical" : "horizontal"),
        scrollPrev,
        scrollNext,
        canScrollPrev,
        canScrollNext
      }}
    >
      <div
        onKeyDownCapture={handleKeyDown}
        className={cn("relative", className)}
        role="region"
        aria-roledescription="carousel"
        data-slot="carousel"
        {...props}
      >
        {children}
      </div>
    </CarouselContext.Provider>
  )
}

function CarouselContent({ className, ...props }: React.ComponentProps<"div">) {
  const { carouselRef, orientation } = useCarousel()

  return (
    <div ref={carouselRef} className="overflow-hidden" data-slot="carousel-content">
      <div className={cn("flex", orientation === "horizontal" ? "-ml-4" : "-mt-4 flex-col", className)} {...props} />
    </div>
  )
}

function CarouselItem({ className, ...props }: React.ComponentProps<"div">) {
  const { orientation } = useCarousel()

  return (
    <div
      role="group"
      aria-roledescription="slide"
      data-slot="carousel-item"
      className={cn("min-w-0 shrink-0 grow-0 basis-full", orientation === "horizontal" ? "pl-4" : "pt-4", className)}
      {...props}
    />
  )
}

function CarouselPrevious({
  className,
  variant = "outline",
  size = "icon",
  ...props
}: React.ComponentProps<typeof Button>) {
  const { orientation, scrollPrev, canScrollPrev } = useCarousel()

  return (
    <Button
      data-slot="carousel-previous"
      variant={variant}
      size={size}
      className={cn(
        "absolute size-8 rounded-full",
        orientation === "horizontal"
          ? "top-1/2 -left-12 -translate-y-1/2"
          : "-top-12 left-1/2 -translate-x-1/2 rotate-90",
        className
      )}
      disabled={!canScrollPrev}
      onClick={scrollPrev}
      {...props}
    >
      <ArrowLeft />
      <span className="sr-only">Previous slide</span>
    </Button>
  )
}

function CarouselNext({
  className,
  variant = "outline",
  size = "icon",
  ...props
}: React.ComponentProps<typeof Button>) {
  const { orientation, scrollNext, canScrollNext } = useCarousel()

  return (
    <Button
      data-slot="carousel-next"
      variant={variant}
      size={size}
      className={cn(
        "absolute size-8 rounded-full",
        orientation === "horizontal"
          ? "top-1/2 -right-12 -translate-y-1/2"
          : "-bottom-12 left-1/2 -translate-x-1/2 rotate-90",
        className
      )}
      disabled={!canScrollNext}
      onClick={scrollNext}
      {...props}
    >
      <ArrowRight />
      <span className="sr-only">Next slide</span>
    </Button>
  )
}

export {
  /**
   * The Embla instance exposed to a caller that needs to observe or control the carousel.
   *
   * @category models
   */
  type CarouselApi,
  /**
   * Move between slides in a horizontally or vertically arranged collection.
   *
   * @category constructors
   */
  Carousel,
  /**
   * Browse slides inside the carousel’s scrolling viewport.
   *
   * @category constructors
   */
  CarouselContent,
  /**
   * Present one slide within the scrollable collection.
   *
   * @category constructors
   */
  CarouselItem,
  /**
   * Move toward the preceding slide when one is available.
   *
   * @category constructors
   */
  CarouselPrevious,
  /**
   * Move toward the following slide when one is available.
   *
   * @category constructors
   */
  CarouselNext
}
