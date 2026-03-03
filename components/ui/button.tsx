"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

const buttonVariants = cva(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
    {
        variants: {
            variant: {
                default:
                    "bg-background-secondary text-foreground border border-border hover:border-border-hover hover:bg-sidebar-hover",
                primary:
                    "bg-primary text-primary-foreground font-semibold hover:bg-primary-hover shadow-sm",
                secondary:
                    "bg-secondary text-secondary-foreground hover:bg-secondary/80",
                outline:
                    "border border-border bg-transparent hover:bg-background-secondary hover:border-border-hover",
                ghost:
                    "hover:bg-background-secondary hover:text-foreground",
                destructive:
                    "bg-destructive text-destructive-foreground hover:bg-destructive/90",
                link:
                    "text-primary underline-offset-4 hover:underline",
                // Legacy aliases (keep for backward compatibility)
                neon:
                    "bg-primary text-primary-foreground font-semibold hover:bg-primary-hover shadow-sm",
                neonPurple:
                    "bg-secondary text-secondary-foreground font-semibold hover:bg-secondary/80",
            },
            size: {
                default: "h-10 px-4 py-2",
                sm: "h-9 rounded-md px-3 text-xs",
                lg: "h-11 rounded-md px-8 text-base",
                icon: "h-10 w-10",
            },
        },
        defaultVariants: {
            variant: "default",
            size: "default",
        },
    }
);

export interface ButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
    asChild?: boolean;
    animated?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant, size, animated = true, children, ...props }, ref) => {
        const buttonClassName = cn(buttonVariants({ variant, size, className }));

        if (animated) {
            return (
                <motion.button
                    ref={ref}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className={buttonClassName}
                    {...(props as React.ComponentProps<typeof motion.button>)}
                >
                    {children}
                </motion.button>
            );
        }

        return (
            <button className={buttonClassName} ref={ref} {...props}>
                {children}
            </button>
        );
    }
);
Button.displayName = "Button";

export { Button, buttonVariants };
