import * as React from "react";

import { cn } from "./utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex min-h-[44px] w-full min-w-0 rounded-[8px] border border-buna bg-surface px-3 py-2 text-[16px] text-buna placeholder:text-buna-muted transition-colors outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-[13px] file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        "focus-visible:outline-2 focus-visible:outline-taxi-blue-ink focus-visible:outline-offset-2",
        "aria-invalid:border-chili",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
