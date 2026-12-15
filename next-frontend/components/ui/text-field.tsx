import * as React from "react"
import { cn } from "@/lib/utils"

// Figma: FC-Tube › TextField (node 82:5304)
// Base: shadcn `input`. Figma states map to CSS variants:
// - default / hover: same look (border + input background)
// - focus: Figma drops the border; the focus ring is kept for keyboard users
// - error: `aria-invalid` → destructive border
// - disabled: faded text, only a 38% bottom indicator line, 4% card background
function TextField({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="text-field"
      className={cn(
        "h-9 w-full min-w-50 rounded-1 border border-border bg-input-background py-1.5 pr-2 pl-4 text-body-lg text-foreground transition-colors outline-none placeholder:text-foreground",
        "focus-visible:border-transparent focus-visible:shadow-focus-ring",
        "aria-invalid:border-destructive",
        "disabled:cursor-not-allowed disabled:rounded-b-none disabled:border-transparent disabled:border-b-input/38 disabled:bg-card/4 disabled:text-foreground/38 disabled:placeholder:text-foreground/38",
        className
      )}
      {...props}
    />
  )
}

export { TextField }
