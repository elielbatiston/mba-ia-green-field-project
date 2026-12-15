import type { ComponentProps } from "react";

export function TextField({ className = "", ...props }: ComponentProps<"input">) {
  return (
    <input
      className={`h-9 w-full min-w-[200px] rounded-1 border border-border bg-input-background py-1.5 pr-2 pl-4 text-body-lg text-foreground placeholder:text-foreground focus-visible:shadow-focus-ring focus-visible:outline-none ${className}`}
      {...props}
    />
  );
}
