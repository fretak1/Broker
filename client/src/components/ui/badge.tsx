import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "./utils";

const badgeVariants = cva(
  "inline-flex min-h-[28px] items-center justify-center rounded-full border px-2.5 py-0.5 text-[13px] font-semibold w-fit whitespace-nowrap shrink-0 [&>svg]:size-3.5 gap-1.5 [&>svg]:pointer-events-none focus-visible:outline-2 focus-visible:outline-taxi-blue-ink focus-visible:outline-offset-2 transition-colors overflow-hidden",
  {
    variants: {
      variant: {
        default: "border-buna bg-buna text-white",
        secondary: "border-taxi-blue bg-taxi-blue text-white",
        trusted: "border-eucalyptus bg-eucalyptus text-white",
        warning: "border-chili bg-chili text-white",
        outline: "border-buna bg-surface text-buna",
        subtle: "border-edge-subtle bg-chalk text-buna",
      },
    },
    defaultVariants: {
      variant: "outline",
    },
  },
);

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "span";

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
