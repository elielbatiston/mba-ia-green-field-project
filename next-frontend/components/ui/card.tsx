import type { ComponentProps } from "react";

export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return (
    <div
      className={`min-w-[280px] rounded-2 border border-border bg-card text-card-foreground ${className}`}
      {...props}
    />
  );
}
