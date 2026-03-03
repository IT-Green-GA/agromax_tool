"use client";

import { useState } from "react";
import { generateBlogProposals, generateBlogFromProposal } from "./actions";
import type { GeneratedBlog } from "./actions";
import { blogTypeLabels } from "./blog-types";
import type { BlogType } from "./blog-types";
import { motion } from "framer-motion";
import { PenTool, Loader2, Sparkles, Search, BookOpen } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ProposalCard } from "./proposal-card";
import { BlogEditor } from "./blog-editor";
import { BlogLibrary } from "./blog-library";

// Tipo para las propuestas que vendrán del API
export type BlogProposal = {
    id: string;
    title: string;
    hook: string;
    summary: string;
    keyPoints: string[];
    relevance: string;
    estimatedReadTime: string;
    tags: string[];
    blogType: BlogType;
};

export function BlogsClient() {
    const [topic, setTopic] = useState<string>("");
    const [blogType, setBlogType] = useState<BlogType>("guia_practica");
    const [proposals, setProposals] = useState<BlogProposal[]>([]);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [generatedBlog, setGeneratedBlog] = useState<GeneratedBlog | null>(null);
    const [isGeneratingBlog, setIsGeneratingBlog] = useState<boolean>(false);
    const [blogError, setBlogError] = useState<string | null>(null);
    const [selectedProposal, setSelectedProposal] = useState<BlogProposal | null>(null);

    const handleGenerate = async () => {
        if (!topic.trim()) return;
        setIsLoading(true);
        setError(null);
        setProposals([]);
        try {
            const result = await generateBlogProposals(topic.trim(), blogType);
            if (!result.success) {
                setError(result.error);
                return;
            }
            setProposals(result.proposals);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Error desconocido");
        } finally {
            setIsLoading(false);
        }
    };

    const handleSelectProposal = async (proposal: BlogProposal) => {
        setIsGeneratingBlog(true);
        setBlogError(null);
        try {
            const result = await generateBlogFromProposal({
                title: proposal.title,
                hook: proposal.hook,
                summary: proposal.summary,
                keyPoints: proposal.keyPoints,
                relevance: proposal.relevance,
                tags: proposal.tags,
                blogType: proposal.blogType,
            });
            if (!result.success) {
                setBlogError(result.error);
                return;
            }
            setSelectedProposal(proposal);
            setGeneratedBlog(result.blog);
        } catch (err) {
            setBlogError(err instanceof Error ? err.message : "Error desconocido");
        } finally {
            setIsGeneratingBlog(false);
        }
    };

    const handleBackToProposals = () => {
        setGeneratedBlog(null);
        setBlogError(null);
        setSelectedProposal(null);
    };

    if (generatedBlog && selectedProposal) {
        return (
            <BlogEditor
                blog={generatedBlog}
                proposal={selectedProposal}
                topic={topic}
                onBack={handleBackToProposals}
            />
        );
    }

    return (
        <div className="flex flex-col gap-4 sm:gap-6 p-4 sm:p-6">
            {/* Header — FUERA de las tabs */}
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-3"
            >
                <PenTool className="h-8 w-8 text-primary" />
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-foreground">
                        Panel de Blogs
                    </h1>
                    <p className="text-sm text-foreground-muted">
                        Genera y administra tus blogs con IA
                    </p>
                </div>
            </motion.div>

            {/* Tabs */}
            <Tabs defaultValue="generar">
                <TabsList>
                    <TabsTrigger value="generar">
                        <Sparkles className="h-4 w-4 mr-2" />
                        Generar
                    </TabsTrigger>
                    <TabsTrigger value="biblioteca">
                        <BookOpen className="h-4 w-4 mr-2" />
                        Biblioteca
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="generar">
                    {/* Form Card */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Nueva Generación</CardTitle>
                            <CardDescription>
                                Completa los campos para generar propuestas de blog personalizadas
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="flex flex-col gap-4">
                            {/* Topic Input */}
                            <div className="flex flex-col gap-1.5">
                                <Label htmlFor="topic">Tema</Label>
                                <Input
                                    id="topic"
                                    placeholder="Ej: Manejo de pasturas, Inseminación artificial..."
                                    value={topic}
                                    onChange={(e) => setTopic(e.target.value)}
                                />
                            </div>

                            {/* Blog Type Select */}
                            <div className="flex flex-col gap-1.5">
                                <Label htmlFor="blogType">Tipo de Blog</Label>
                                <Select
                                    id="blogType"
                                    value={blogType}
                                    onChange={(e) => setBlogType(e.target.value as BlogType)}
                                >
                                    {Object.entries(blogTypeLabels).map(([key, val]) => (
                                        <option key={key} value={key}>
                                            {val.emoji} {val.label}
                                        </option>
                                    ))}
                                </Select>
                            </div>

                            {/* Generate Button */}
                            <Button
                                variant="neon"
                                disabled={isLoading || !topic.trim()}
                                onClick={handleGenerate}
                                animated={false}
                            >
                                {isLoading ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Generando...
                                    </>
                                ) : (
                                    <>
                                        <Sparkles className="h-4 w-4" />
                                        Generar Propuestas
                                    </>
                                )}
                            </Button>
                        </CardContent>
                    </Card>

                    {/* Results Area */}
                    <div>
                        {/* Loading State */}
                        {isLoading && (
                            <div className="flex items-center justify-center py-16">
                                <Loader2 className="h-10 w-10 animate-spin text-primary" />
                            </div>
                        )}

                        {/* Error State */}
                        {error && (
                            <Card className="border-destructive/50 bg-destructive/5 mt-6">
                                <CardContent className="p-4">
                                    <p className="text-destructive text-sm">{error}</p>
                                </CardContent>
                            </Card>
                        )}

                        {/* Empty State */}
                        {proposals.length === 0 && !isLoading && !error && (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="flex flex-col items-center justify-center py-16 text-foreground-muted"
                            >
                                <Search className="h-12 w-12 mb-4 opacity-50" />
                                <p className="text-lg font-medium">Genera propuestas de blog</p>
                                <p className="text-sm mt-1">Ingresa un tema y selecciona el tipo de blog</p>
                            </motion.div>
                        )}

                        {/* Proposals Grid */}
                        {proposals.length > 0 && (
                            <motion.div
                                initial="hidden"
                                animate="visible"
                                variants={{
                                    hidden: {},
                                    visible: { transition: { staggerChildren: 0.1 } },
                                }}
                                className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4 mt-6"
                            >
                                {proposals.map((proposal, index) => (
                                    <ProposalCard
                                        key={proposal.id}
                                        proposal={proposal}
                                        index={index}
                                        onSelect={handleSelectProposal}
                                        isGenerating={isGeneratingBlog}
                                    />
                                ))}
                            </motion.div>
                        )}
                    </div>

                    {/* Blog generation error */}
                    {blogError && (
                        <Card className="border-destructive/50 bg-destructive/5">
                            <CardContent className="p-4">
                                <p className="text-destructive text-sm">{blogError}</p>
                            </CardContent>
                        </Card>
                    )}

                    {/* Loading overlay when generating blog */}
                    {isGeneratingBlog && (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm"
                        >
                            <div className="flex flex-col items-center gap-4">
                                <Loader2 className="h-12 w-12 animate-spin text-primary" />
                                <p className="text-lg font-medium text-foreground">Generando blog...</p>
                                <p className="text-sm text-foreground-muted">Esto puede tomar unos segundos</p>
                            </div>
                        </motion.div>
                    )}
                </TabsContent>

                <TabsContent value="biblioteca">
                    <BlogLibrary />
                </TabsContent>
            </Tabs>
        </div>
    );
}
