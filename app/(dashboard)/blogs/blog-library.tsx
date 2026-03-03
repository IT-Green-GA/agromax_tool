"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { BookOpen, Loader2, RefreshCw, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchBlogs } from "./actions";
import type { BlogSummary } from "./actions";
import { BlogCard } from "./blog-card";
import { BlogDetailView } from "./blog-detail-view";

export function BlogLibrary() {
    const [blogs, setBlogs] = useState<BlogSummary[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedBlogId, setSelectedBlogId] = useState<string | null>(null);

    const loadBlogs = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            const result = await fetchBlogs();
            if (!result.success) {
                setError(result.error);
                return;
            }
            setBlogs(result.blogs);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Error desconocido al cargar blogs");
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadBlogs();
    }, [loadBlogs]);

    const handleSelectBlog = (blogId: string) => {
        setSelectedBlogId(blogId);
    };

    const handleBack = () => {
        setSelectedBlogId(null);
        // Refresh list in case status changed
        loadBlogs();
    };

    // Detail view
    if (selectedBlogId) {
        return (
            <BlogDetailView
                blogId={selectedBlogId}
                onBack={handleBack}
            />
        );
    }

    // Loading state
    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-24">
                <Loader2 className="h-10 w-10 animate-spin text-primary" />
            </div>
        );
    }

    // Error state
    if (error) {
        return (
            <div className="flex flex-col items-center justify-center py-24 gap-4">
                <AlertCircle className="h-10 w-10 text-destructive" />
                <p className="text-destructive text-sm">{error}</p>
                <Button variant="outline" onClick={loadBlogs}>
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Reintentar
                </Button>
            </div>
        );
    }

    // Empty state
    if (blogs.length === 0) {
        return (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-col items-center justify-center py-24 text-foreground-muted gap-4"
            >
                <BookOpen className="h-12 w-12 opacity-50" />
                <p className="text-lg font-medium">No hay blogs guardados</p>
                <p className="text-sm">Genera y guarda tu primer blog en la pestaña &quot;Generar&quot;</p>
            </motion.div>
        );
    }

    // Blog grid
    return (
        <div className="flex flex-col gap-4 pt-4">
            <div className="flex items-center justify-between">
                <p className="text-sm text-foreground-muted">
                    {blogs.length} {blogs.length === 1 ? "blog" : "blogs"} guardados
                </p>
                <Button variant="ghost" size="sm" onClick={loadBlogs}>
                    <RefreshCw className="h-4 w-4 mr-1.5" />
                    Actualizar
                </Button>
            </div>
            <motion.div
                initial="hidden"
                animate="visible"
                variants={{
                    hidden: {},
                    visible: { transition: { staggerChildren: 0.05 } },
                }}
                className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
            >
                {blogs.map((blog, index) => (
                    <BlogCard
                        key={blog.id}
                        blog={blog}
                        index={index}
                        onClick={handleSelectBlog}
                    />
                ))}
            </motion.div>
        </div>
    );
}
