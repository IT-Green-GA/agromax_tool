"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import Image from "next/image";
import { LogOut, FileText, PenTool, ClipboardCheck, Instagram } from "lucide-react";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/theme";

const menuItems = [
    {
        name: "Contenido",
        href: "/content",
        icon: FileText,
    },
    {
        name: "Blogs",
        href: "/blogs",
        icon: PenTool,
    },
    {
        name: "Quizzes",
        href: "/quizzes",
        icon: ClipboardCheck,
    },
    {
        name: "Post de IG",
        href: "/post-de-ig",
        icon: Instagram,
    },
];

interface SidebarProps {
    userEmail?: string;
}

export function Sidebar({ userEmail }: SidebarProps) {
    const pathname = usePathname();
    const router = useRouter();

    const handleLogout = async () => {
        const supabase = createClient();
        await supabase.auth.signOut();
        router.push("/login");
        router.refresh();
    };

    return (
        <aside
            className="fixed left-0 top-0 z-40 h-screen w-20 hover:w-64 flex flex-col transition-[width] duration-[1500ms] ease-[cubic-bezier(0.25,0.1,0.25,1)] group overflow-hidden border-r border-sidebar-border"
            style={{
                backgroundColor: "var(--sidebar-glass-bg)",
                backdropFilter: "blur(12px)",
                WebkitBackdropFilter: "blur(12px)", // Safari support
                boxShadow: "0 4px 30px rgba(0, 0, 0, 0.1)",
                transitionDuration: "1500ms", // Inline style to force duration
                transitionTimingFunction: "cubic-bezier(0.25,0.1,0.25,1)"
            }}
        >
            {/* Header: Logo & User Info */}
            <div className="h-24 flex items-center justify-center shrink-0 relative border-b border-sidebar-border/50">
                {/* 
                    Centering Logic: 
                    The container is flex-col to stack Logo + Email.
                    Width transitions, but content remains centered relative to the container width.
                 */}

                {/* Icon (Collapsed State) */}
                <div className="absolute inset-0 flex items-center justify-center opacity-100 group-hover:opacity-0 transition-opacity duration-[1500ms] pointer-events-none group-hover:pointer-events-auto">
                    <div className="relative w-10 h-10">
                        <Image
                            src="/img/agro_max_logo.png"
                            alt="Agro Max Icon"
                            fill
                            className="object-contain object-center"
                            priority
                        />
                    </div>
                </div>

                {/* Full Content (Expanded State) */}
                <div className="absolute inset-0 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-[2500ms] delay-75">
                    {/* Logo Area */}
                    <div className="relative w-40 h-10 mb-1">
                        <Image
                            src="/img/agro_max_logo.png"
                            alt="Agro Max Logo"
                            fill
                            className="object-contain object-center"
                            priority
                        />
                    </div>

                    {/* User Email - Subtle & Hierarchical */}
                    <div className="max-w-[180px] px-2">
                        <p
                            className="text-[13px] text-muted-foreground/80 font-medium text-center truncate select-none"
                            title={userEmail}
                        >
                            {userEmail || "Usuario"}
                        </p>
                    </div>
                </div>
            </div>

            {/* Navigation */}
            <nav className="flex-1 py-6 px-2 space-y-2 overflow-y-auto overflow-x-hidden">
                {menuItems.map((item) => {
                    const isActive = pathname === item.href;
                    const Icon = item.icon;

                    return (
                        <Link key={item.href} href={item.href} className="block group/item">
                            <div
                                className={cn(
                                    "flex items-center h-12 rounded-xl transition-all duration-[1500ms] relative overflow-hidden",
                                    isActive
                                        ? "bg-sidebar-active/40 shadow-sm border border-sidebar-border/50"
                                        : "hover:bg-sidebar-hover/40 hover:border hover:border-sidebar-border/30 border border-transparent"
                                )}
                            >
                                {/* Active Indicator (Glow Pill) - Refined */}
                                {isActive && (
                                    <motion.div
                                        layoutId="activeIndicator"
                                        className="absolute left-0 w-1 h-5 bg-neon-blue rounded-r-full ml-0.5 shadow-[0_0_10px_var(--neon-blue)]"
                                    />
                                )}

                                {/* Icon Container: Strictly fixed width (w-16 = 64px, parent w-20 = 80px minus padding) 
                                    actually parent is w-20 (80px), px-2 -> 64px content area in collapsed.
                                    Let's use absolute positioning or consistent flex basis for the icon 
                                    to ensure it sits EXACTLY in the center of the collapsed sidebar (40px center).
                                */}
                                <div className="min-w-[calc(theme(spacing.16))] w-16 flex items-center justify-center shrink-0 z-10">
                                    <Icon
                                        size={22}
                                        className={cn(
                                            "transition-colors duration-[1500ms]",
                                            isActive
                                                ? "text-neon-blue drop-shadow-[0_0_5px_rgba(46,125,50,0.4)]"
                                                : "text-muted-foreground group-hover/item:text-foreground"
                                        )}
                                    />
                                </div>

                                {/* Label: Fades in/out */}
                                <span className={cn(
                                    "font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-[1500ms] delay-100 transform translate-x-2 group-hover:translate-x-0 transition-transform",
                                    isActive ? "text-foreground font-semibold" : "text-muted-foreground group-hover/item:text-foreground"
                                )}>
                                    {item.name}
                                </span>
                            </div>
                        </Link>
                    );
                })}
            </nav>

            {/* Footer Actions */}
            <div className="p-3 border-t border-sidebar-border/50 space-y-2 shrink-0 bg-sidebar-glass-bg/30 backdrop-blur-md">

                {/* Theme Toggle */}
                <div className="flex items-center h-12 rounded-xl hover:bg-sidebar-hover/40 transition-colors overflow-hidden cursor-pointer group/theme relative border border-transparent hover:border-sidebar-border/30">
                    <div className="min-w-[calc(theme(spacing.16))] w-16 flex items-center justify-center shrink-0">
                        <ThemeToggle />
                    </div>
                    <span className="text-sm font-medium text-muted-foreground group-hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity duration-300 whitespace-nowrap">
                        Cambiar Tema
                    </span>
                </div>

                {/* Logout */}
                <button
                    onClick={handleLogout}
                    className="w-full flex items-center h-12 rounded-xl hover:bg-red-500/10 hover:text-red-500 transition-all overflow-hidden group/logout text-muted-foreground border border-transparent hover:border-red-500/20"
                    title="Cerrar Sesión"
                >
                    <div className="min-w-[calc(theme(spacing.16))] w-16 flex items-center justify-center shrink-0">
                        <LogOut className="h-5 w-5" />
                    </div>
                    <span className="text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity duration-300 whitespace-nowrap">
                        Cerrar Sesión
                    </span>
                </button>
            </div>
        </aside>
    );
}
