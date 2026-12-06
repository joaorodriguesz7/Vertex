import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "@/lib/cn";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg" | "icon";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  asChild?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-action text-action-fg border border-transparent hover:opacity-92 active:opacity-85",
  secondary:
    "bg-surface text-fg border border-border-control hover:bg-surface-muted active:opacity-90",
  ghost: "bg-transparent text-fg-secondary border border-transparent hover:bg-surface-muted hover:text-fg",
  danger:
    "bg-danger text-action-fg border border-transparent hover:opacity-92 active:opacity-85",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-[13px] rounded-[var(--radius-control)]",
  md: "h-10 px-4 text-sm rounded-[var(--radius-control)]",
  lg: "h-11 px-5 text-sm rounded-[var(--radius-control)]",
  icon: "h-10 w-10 min-h-[40px] min-w-[40px] p-0 rounded-[var(--radius-control)]",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "secondary", size = "md", asChild = false, type = "button", ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        className={cn(
          "inline-flex items-center justify-center gap-2 font-medium transition-[background-color,border-color,color,opacity,transform] duration-[var(--duration-quick)] ease-[var(--ease-smooth-out)] active:scale-[0.985]",
          "disabled:pointer-events-none disabled:opacity-50",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
          variantClasses[variant],
          sizeClasses[size],
          className,
        )}
        {...props}
      />
    );
  },
);

Button.displayName = "Button";
