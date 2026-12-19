import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-md px-3 text-[13px] font-medium transition-colors duration-150 disabled:cursor-not-allowed pointer-coarse:min-h-11",
  {
    variants: {
      variant: {
        primary: "bg-ink text-white enabled:hover:bg-zinc-700 disabled:bg-zinc-600",
        outline: "border border-line bg-surface text-ink enabled:hover:bg-zinc-100",
        ghost: "text-secondary enabled:hover:bg-zinc-100 enabled:hover:text-ink disabled:text-muted",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

export function Button({ className, variant, type = "button", ...props }:
  ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return <button type={type} className={cn(buttonVariants({ variant }), className)} {...props} />;
}
