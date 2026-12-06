import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "subtle";
type ButtonSize = "sm" | "md" | "lg" | "icon";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  asChild?: boolean;
  loading?: boolean;
  success?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary: "vertex-btn-primary",
  secondary: "vertex-btn-secondary",
  subtle:
    "bg-surface-muted/80 text-fg border border-transparent hover:bg-surface-muted hover:border-border-subtle active:scale-[0.985]",
  ghost:
    "bg-transparent text-fg-secondary border border-transparent hover:bg-surface-muted/85 hover:text-fg active:scale-[0.985]",
  danger: "vertex-btn-danger",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-[13px] rounded-[var(--radius-control)]",
  md: "h-9.5 px-4 text-sm rounded-[var(--radius-control)]",
  lg: "h-11 px-5 text-sm rounded-[var(--radius-control)]",
  icon: "h-9 w-9 min-h-[36px] min-w-[36px] p-0 rounded-[var(--radius-control)]",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "secondary",
      size = "md",
      asChild = false,
      loading = false,
      success = false,
      disabled,
      type = "button",
      children,
      ...props
    },
    ref,
  ) => {
    const Comp = asChild ? Slot : "button";
    const isDisabled = disabled || loading;

    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        disabled={asChild ? undefined : isDisabled}
        aria-busy={loading || undefined}
        data-state={loading ? "loading" : success ? "success" : "idle"}
        className={cn(
          "inline-flex select-none items-center justify-center gap-2 font-medium tracking-[-0.006em]",
          "transition-[background-color,border-color,color,box-shadow,transform,filter,opacity] duration-[var(--duration-quick)] ease-[var(--ease-smooth-out)]",
          "disabled:pointer-events-none disabled:opacity-48 disabled:shadow-none",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
          variantClasses[variant],
          sizeClasses[size],
          className,
        )}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
            ) : success ? (
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : null}
            {children}
          </>
        )}
      </Comp>
    );
  },
);

Button.displayName = "Button";
