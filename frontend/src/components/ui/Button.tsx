import React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5865F2]/60 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-[#5865F2] text-white hover:bg-[#4956E3] shadow-sm",
        cyan: "bg-[#27D7C5] text-[#101116] font-semibold hover:bg-[#20BFB0] shadow-sm",
        secondary:
          "border border-[#2A2F40] bg-[#202431] text-[#F5F6FA] hover:border-[#3A4158] hover:bg-[#252A3A]",
        ghost: "text-[#969BAA] hover:bg-[#202431] hover:text-[#F5F6FA]",
        danger:
          "border border-[#EC5A9D]/40 bg-[#EC5A9D]/15 text-[#EC5A9D] hover:bg-[#EC5A9D]/25",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-9 px-4",
        lg: "h-10 px-5",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading, children, disabled, ...props }, ref) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  ),
);
Button.displayName = "Button";
