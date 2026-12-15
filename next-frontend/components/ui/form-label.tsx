import type { ComponentProps } from "react";

export function FormLabel({ className = "", ...props }: ComponentProps<"label">) {
  return (
    <label
      className={`text-body-md text-foreground ${className}`}
      {...props}
    />
  );
}
