"use client"

import * as React from "react"
import { Label as LabelPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"

// Figma: FC-Tube › FormLabel (node 2164:244)
// Base: shadcn `label` (Radix Label). Figma property `Required` → `required`,
// which shows the asterisk bound to the `destructive` token.
function FormLabel({
  className,
  required = false,
  children,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root> & {
  required?: boolean
}) {
  return (
    <LabelPrimitive.Root
      data-slot="form-label"
      data-required={required}
      className={cn(
        "flex items-center gap-0.5 text-body-md whitespace-nowrap text-foreground select-none",
        className
      )}
      {...props}
    >
      {children}
      {required && (
        <span aria-hidden="true" className="text-destructive">
          *
        </span>
      )}
    </LabelPrimitive.Root>
  )
}

export { FormLabel }
