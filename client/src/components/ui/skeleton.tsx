import { cn } from "./utils";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("bg-edge-subtle/70 animate-pulse rounded-[8px]", className)}
      {...props}
    />
  );
}

export { Skeleton };
