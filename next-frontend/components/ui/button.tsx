import * as React from "react"
import Image from "next/image"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

// Figma: FC-Tube › Button (node 101:126)
const buttonVariants = cva(
  "group/button inline-flex min-w-20 shrink-0 cursor-pointer items-center justify-center border border-transparent bg-clip-padding whitespace-nowrap transition-all outline-none select-none hover:opacity-90 active:opacity-80 focus-visible:ring-3 focus-visible:ring-red-700/50 disabled:pointer-events-none disabled:bg-muted disabled:text-muted-foreground/38 disabled:opacity-50 data-[loading=true]:pointer-events-none data-[loading=true]:opacity-70 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        outline: "border-foreground text-foreground disabled:border-border",
        secondary: "border-border bg-secondary text-foreground",
        ghost: "text-foreground",
        destructive: "bg-destructive text-destructive-foreground",
        link: "text-link",
      },
      size: {
        sm: "h-9 gap-2 rounded-3 px-4 text-label-md active:rounded-2 [&_svg:not([class*='size-'])]:size-5",
        md: "h-10 gap-2 rounded-4 px-6 text-label-lg active:rounded-3 [&_svg:not([class*='size-'])]:size-6",
        lg: "h-11 gap-3 rounded-full px-12 text-label-xl active:rounded-4 [&_svg:not([class*='size-'])]:size-8",
      },
    },
    compoundVariants: [{ variant: "outline", size: "lg", className: "border-2" }],
    defaultVariants: {
      variant: "default",
      size: "sm",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "sm",
  asChild = false,
  loading = false,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    loading?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      data-loading={loading}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && (
            <Image
              src="/icons/spinner.svg"
              alt=""
              width={24}
              height={24}
              className="size-6 shrink-0 animate-spin"
            />
          )}
          {children}
        </>
      )}
    </Comp>
  )
}

export { Button, buttonVariants }
