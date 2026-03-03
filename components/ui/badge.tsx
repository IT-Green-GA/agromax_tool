import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
    "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors",
    {
        variants: {
            variant: {
                default: "bg-surface-green text-foreground",
                draft: "bg-status-draft-bg text-status-draft",
                published: "bg-status-published-bg text-status-published",
                archived: "bg-status-archived-bg text-status-archived",
                guia_practica: "bg-[#dcfce7] text-[#166534] dark:bg-[rgba(34,197,94,0.15)] dark:text-[#4ade80]",
                articulo_explicativo: "bg-[#dbeafe] text-[#1e40af] dark:bg-[rgba(59,130,246,0.15)] dark:text-[#60a5fa]",
                comparativa: "bg-[#fef3c7] text-[#92400e] dark:bg-[rgba(245,158,11,0.15)] dark:text-[#fbbf24]",
                tips_consejos: "bg-[#fef9c3] text-[#854d0e] dark:bg-[rgba(234,179,8,0.15)] dark:text-[#facc15]",
                errores_comunes: "bg-[#fee2e2] text-[#991b1b] dark:bg-[rgba(239,68,68,0.15)] dark:text-[#f87171]",
                caso_practico: "bg-[#e0e7ff] text-[#3730a3] dark:bg-[rgba(99,102,241,0.15)] dark:text-[#818cf8]",
                framework_metodo: "bg-[#f3e8ff] text-[#6b21a8] dark:bg-[rgba(168,85,247,0.15)] dark:text-[#a78bfa]",
                checklist_practico: "bg-[#ccfbf1] text-[#115e59] dark:bg-[rgba(20,184,166,0.15)] dark:text-[#2dd4bf]",
                mitos_realidad: "bg-[#ffe4e6] text-[#9f1239] dark:bg-[rgba(244,63,94,0.15)] dark:text-[#fb7185]",
                tendencias_innovacion: "bg-[#cffafe] text-[#155e75] dark:bg-[rgba(6,182,212,0.15)] dark:text-[#22d3ee]",
            },
        },
        defaultVariants: {
            variant: "default",
        },
    }
);

export interface BadgeProps
    extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
    ({ className, variant, ...props }, ref) => (
        <span
            ref={ref}
            className={cn(badgeVariants({ variant, className }))}
            {...props}
        />
    )
);
Badge.displayName = "Badge";

export { Badge, badgeVariants };
