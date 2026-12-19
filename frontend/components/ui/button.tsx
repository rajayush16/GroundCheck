import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-md px-3 text-[13px] font-medium transition-colors duration-150 disabled:cursor-not-allowed pointer-coarse:min-h-11",
  {
    variants: {
      variant: {
        primary: "bg-ink text-surface enabled:hover:bg-action-hover disabled:bg-action-disabled",
        outline: "border border-line bg-surface text-ink enabled:hover:bg-hover",
        ghost: "text-secondary enabled:hover:bg-hover enabled:hover:text-ink disabled:text-muted",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

export function Button({ className, variant, type = "button", ...props }:
  ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return <button type={type} className={cn(buttonVariants({ variant }), className)} {...props} />;
}
