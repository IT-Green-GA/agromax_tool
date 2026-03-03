"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Save, Eye, Edit3, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
// @ts-ignore
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { GeneratedBlog } from "./actions";
import { saveBlogAndTopic } from "./actions";
import type { BlogProposal } from "./blogs-client";

interface BlogEditorProps {
    blog: GeneratedBlog;
    proposal: BlogProposal;
    topic: string;
    onBack: () => void;
}

export function BlogEditor({ blog, proposal, topic, onBack }: BlogEditorProps) {
    const [title, setTitle] = useState(blog.title);
    const [description, setDescription] = useState(blog.description);
    const [hook, setHook] = useState(blog.hook);
    const [content, setContent] = useState(blog.content);
    const [isPreview, setIsPreview] = useState(false);
    const [isPublishing, setIsPublishing] = useState(false);

    const handlePublish = async () => {
        if (!title.trim() || !content.trim()) {
            toast.error("Campos requeridos", {
                description: "El título y el contenido son obligatorios.",
            });
            return;
        }

        setIsPublishing(true);
        try {
            const result = await saveBlogAndTopic(
                {
                    title: title.trim(),
                    description: description.trim(),
                    hook: hook.trim(),
                    content: content,
                    blogType: proposal.blogType,
                },
                {
                    title: proposal.title,
                    hook: proposal.hook,
                    summary: proposal.summary,
                    tags: proposal.tags,
                },
                topic
            );

            if (!result.success) {
                toast.error("Error al guardar", {
                    description: result.error,
                });
                return;
            }

            toast.success("Blog guardado exitosamente", {
                description: `El blog "${title}" se guardó como borrador. ID: ${result.blogId}`,
            });
        } catch (err) {
            toast.error("Error al guardar", {
                description: err instanceof Error ? err.message : "Error desconocido",
            });
        } finally {
            setIsPublishing(false);
        }
    };

    return (
        <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex flex-col gap-6 p-6"
        >
            {/* Header bar */}
            <div className="flex justify-between items-center">
                <Button variant="ghost" onClick={onBack}>
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Volver a propuestas
                </Button>
                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        onClick={() => setIsPreview(!isPreview)}
                    >
                        {isPreview ? (
                            <>
                                <Edit3 className="h-4 w-4 mr-2" />
                                Editar
                            </>
                        ) : (
                            <>
                                <Eye className="h-4 w-4 mr-2" />
                                Vista previa
                            </>
                        )}
                    </Button>
                    <Button
                        variant="neon"
                        onClick={handlePublish}
                        disabled={isPublishing}
                    >
                        {isPublishing ? (
                            <>
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                Guardando...
                            </>
                        ) : (
                            <>
                                <Save className="h-4 w-4 mr-2" />
                                Guardar borrador
                            </>
                        )}
                    </Button>
                </div>
            </div>

            {/* Editor form */}
            <Card className="max-w-4xl mx-auto w-full px-2 sm:px-0">
                <CardHeader>
                    <CardTitle>Editor de Blog</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-6">
                    {/* Título */}
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="blog-title">Título</Label>
                        <Input
                            id="blog-title"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="text-lg sm:text-xl font-bold"
                        />
                    </div>

                    {/* Gancho */}
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="blog-hook">Gancho</Label>
                        <Input
                            id="blog-hook"
                            value={hook}
                            onChange={(e) => setHook(e.target.value)}
                            placeholder="Subtítulo que enganche al lector..."
                            className="text-hook"
                        />
                    </div>

                    {/* Descripción */}
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="blog-description">Descripción</Label>
                        <Textarea
                            id="blog-description"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            rows={2}
                            placeholder="Meta-descripción para SEO..."
                        />
                    </div>

                    {/* Contenido */}
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="blog-content">Contenido</Label>
                        {!isPreview ? (
                            <Textarea
                                id="blog-content"
                                value={content}
                                onChange={(e) => setContent(e.target.value)}
                                rows={20}
                                className="font-mono text-sm"
                            />
                        ) : (
                            <div className="min-h-[400px] border border-border rounded-md p-4 bg-background">
                                <div className="max-w-none">
                                    <ReactMarkdown
                                        remarkPlugins={[remarkGfm]}
                                        components={{
                                            h1: ({ children }) => <h1 className="text-2xl font-bold text-foreground mt-8 mb-3 first:mt-0">{children}</h1>,
                                            h2: ({ children }) => <h2 className="text-xl font-bold text-foreground mt-7 mb-3">{children}</h2>,
                                            h3: ({ children }) => <h3 className="text-lg font-semibold text-foreground mt-6 mb-2">{children}</h3>,
                                            h4: ({ children }) => <h4 className="text-base font-semibold text-foreground mt-5 mb-2">{children}</h4>,
                                            p: ({ children }) => <p className="text-foreground mb-4 leading-relaxed">{children}</p>,
                                            ul: ({ children }) => <ul className="list-disc pl-6 mb-4 space-y-1.5 text-foreground">{children}</ul>,
                                            ol: ({ children }) => <ol className="list-decimal pl-6 mb-4 space-y-1.5 text-foreground">{children}</ol>,
                                            li: ({ children }) => <li className="pl-1 leading-relaxed">{children}</li>,
                                            strong: ({ children }) => <span className="font-semibold text-foreground">{children}</span>,
                                            em: ({ children }) => <em className="italic">{children}</em>,
                                            blockquote: ({ children }) => (
                                                <blockquote className="border-l-4 border-primary pl-4 py-2 my-4 bg-surface-green rounded-r-lg">
                                                    {children}
                                                </blockquote>
                                            ),
                                            a: ({ href, children }) => (
                                                <a href={href} className="text-primary underline hover:text-primary-hover transition-colors" target="_blank" rel="noopener noreferrer">{children}</a>
                                            ),
                                            hr: () => <hr className="my-6 border-border" />,
                                            code: ({ children, className }) => {
                                                const isBlock = className?.includes("language-");
                                                return isBlock ? (
                                                    <code className={`block bg-background-secondary rounded-lg p-4 my-4 text-sm font-mono text-foreground overflow-x-auto ${className ?? ""}`}>{children}</code>
                                                ) : (
                                                    <code className="bg-background-secondary text-foreground px-1.5 py-0.5 rounded text-sm font-mono">{children}</code>
                                                );
                                            },
                                            pre: ({ children }) => <pre className="my-4">{children}</pre>,
                                            table: ({ children }) => (
                                                <div className="overflow-x-auto my-4">
                                                    <table className="w-full border-collapse">{children}</table>
                                                </div>
                                            ),
                                            thead: ({ children }) => <thead className="bg-surface-green">{children}</thead>,
                                            th: ({ children }) => <th className="border border-border px-3 py-2 text-left font-semibold text-foreground text-sm">{children}</th>,
                                            td: ({ children }) => <td className="border border-border px-3 py-2 text-foreground text-sm">{children}</td>,
                                        }}
                                    >
                                        {content}
                                    </ReactMarkdown>
                                </div>
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>
        </motion.div>
    );
}
