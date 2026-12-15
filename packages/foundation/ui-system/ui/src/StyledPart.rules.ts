/**
 * React bindings for a part that adds one theme treatment to a host.
 *
 * @packageDocumentation
 */

import { cn } from "cn"
import * as React from "react"

import type { ComponentDescription } from "@beep/kit-description/ComponentDescription"

type Part = { readonly description: ComponentDescription; readonly className: string }

type Attributes = {
  readonly "data-slot"?: string
  readonly "data-sidebar"?: string
  readonly role?: React.AriaRole
}

type PropsOf<Host extends React.ElementType> = Host extends string
  ? React.ComponentProps<Host>
  : Omit<React.ComponentProps<Host>, "className"> & { readonly className?: string }

/**
 * Bind a styled primitive or HTML slot once, preserving the host's props and ref.
 *
 * **Details**
 *
 * The host owns its behaviour and children. A caller's utilities win over the shared treatment.
 * The slot attributes stay here in React, outside the description.
 *
 * @category constructors
 */
export const styledPart =
  <Host extends React.ElementType>(host: Host) =>
  (part: Part & { readonly attributes?: Attributes }) => {
    const render = (props: PropsOf<Host>) => {
      const { className, ...rest } = props
      return React.createElement(host, { ...part.attributes, className: cn(part.className, className), ...rest })
    }
    render.displayName = part.description.name
    return render
  }
