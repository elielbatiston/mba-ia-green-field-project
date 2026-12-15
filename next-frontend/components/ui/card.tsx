import * as React from "react"
import { cn } from "@/lib/utils"

// Figma: FC-Tube › Card (node 143:1249)
// Base: shadcn `card`. Figma only defines the container (no header, title or
// footer parts), so the shadcn sub-components are not kept.
function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "min-w-70 overflow-clip rounded-2 border border-border bg-card text-card-foreground",
        className
      )}
      {...props}
    />
  )
}

export { Card }
