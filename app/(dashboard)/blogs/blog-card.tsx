"use client";

import { motion } from "framer-motion";
import { Clock, Tag, FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { blogTypeLabels } from "./blog-types";
import type { BlogType } from "./blog-types";
import type { BlogSummary } from "./actions";

interface BlogCardProps {
    blog: BlogSummary;
    index: number;
    onClick: (blogId: string) => void;
}

const statusMap: Record<string, { label: string; variant: "draft" | "published" | "archived" }> = {
    draft: { label: "Borrador", variant: "draft" },
    published: { label: "Publicado", variant: "published" },
    archived: { label: "Archivado", variant: "archived" },
};

export function BlogCard({ blog, index, onClick }: BlogCardProps) {
    const formattedDate = new Date(blog.created_at).toLocaleDateString("es-MX", {
        year: "numeric",
        month: "short",
        day: "numeric",
    });

    const blogType = blog.blog_type as BlogType | null;
    const typeInfo = blogType ? blogTypeLabels[blogType] : null;

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
        >
            <Card
                className="cursor-pointer hover:border-primary/50 hover:shadow-md transition-all duration-200 h-full flex flex-col"
                onClick={() => onClick(blog.id)}
            >
                <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-base line-clamp-2 flex-1">
                            {blog.title}
                        </CardTitle>
                        <Badge variant={statusMap[blog.status]?.variant ?? "draft"}>
                            {statusMap[blog.status]?.label ?? "Borrador"}
                        </Badge>
                    </div>
                    {/* Blog type badge */}
                    {typeInfo && (
                        <Badge variant={(blogType ?? "default") as any} className="mt-2 w-fit">
                            {typeInfo.emoji} {typeInfo.label}
                        </Badge>
                    )}
                </CardHeader>
                <CardContent className="flex flex-col gap-3 flex-1">
                    {/* Hook */}
                    {blog.hook && (
                        <p className="text-sm text-hook italic line-clamp-2">
                            {blog.hook}
                        </p>
                    )}

                    {/* Description */}
                    <p className="text-sm text-foreground-muted line-clamp-3 flex-1">
                        {blog.description || "Sin descripción"}
                    </p>

                    {/* Footer: topic + date */}
                    <div className="flex items-center justify-between text-xs text-foreground-muted pt-2 border-t border-border">
                        <div className="flex items-center gap-1">
                            <Tag className="h-3 w-3" />
                            <span className="truncate max-w-[120px]">{blog.topic}</span>
                        </div>
                        <div className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            <span>{formattedDate}</span>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </motion.div>
    );
}
