import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, invalid = false, ...props }, ref) => {
    return (
      <input
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(
          "vertex-field flex h-10 w-full rounded-[var(--radius-control)] px-3.5 text-sm text-fg",
          "placeholder:text-fg-muted/85",
          invalid && "border-danger focus-visible:border-danger",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...props}
      />
    );
  },
);

Input.displayName = "Input";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, invalid = false, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(
          "vertex-field flex min-h-[92px] w-full rounded-[var(--radius-control)] px-3.5 py-2.5 text-sm leading-relaxed text-fg",
          "placeholder:text-fg-muted/85",
          invalid && "border-danger focus-visible:border-danger",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...props}
      />
    );
  },
);

Textarea.displayName = "Textarea";

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, invalid = false, ...props }, ref) => {
    return (
      <div className="relative inline-flex w-full items-center">
        <select
          ref={ref}
          aria-invalid={invalid || undefined}
          className={cn(
            "vertex-field h-10 w-full appearance-none rounded-[var(--radius-control)] pr-9 pl-3.5 text-sm text-fg",
            "cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
            invalid && "border-danger focus-visible:border-danger",
            className,
          )}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-2.5 h-4 w-4 text-fg-muted"
          aria-hidden="true"
        />
      </div>
    );
  },
);

Select.displayName = "Select";
