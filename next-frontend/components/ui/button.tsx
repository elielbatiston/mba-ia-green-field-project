import type { ComponentProps } from "react";

export function Button({
  className = "",
  type = "button",
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      type={type}
      className={`inline-flex min-w-20 cursor-pointer items-center justify-center gap-2 rounded-4 bg-primary px-6 py-2 text-label-lg text-primary-foreground hover:opacity-90 focus-visible:shadow-focus-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}
