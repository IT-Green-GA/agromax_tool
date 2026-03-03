"use client";

import { motion } from "framer-motion";
import { Clock, Zap, CheckCircle2, TrendingUp, FileEdit } from "lucide-react";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { blogTypeLabels } from "./blog-types";
import type { BlogType } from "./blog-types";
import type { BlogProposal } from "./blogs-client";

interface ProposalCardProps {
    proposal: BlogProposal;
    index: number;
    onSelect: (proposal: BlogProposal) => void;
    isGenerating: boolean; // true cuando CUALQUIER propuesta está siendo generada
}

const blogTypeMap: Record<string, { label: string; variant: string }> = Object.fromEntries(
    Object.entries(blogTypeLabels).map(([key, val]) => [
        key,
        { label: `${val.emoji} ${val.label}`, variant: key }
    ])
);

export function ProposalCard({ proposal, index, onSelect, isGenerating }: ProposalCardProps) {

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1, duration: 0.3 }}
        >
            <Card className="hover:border-primary/50 hover:shadow-md transition-all h-full flex flex-col">
                <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-base font-semibold line-clamp-2 flex-1">
                            {proposal.title}
                        </CardTitle>
                        <Badge variant={(blogTypeMap[proposal.blogType]?.variant ?? "guia_practica") as any}>
                            {blogTypeMap[proposal.blogType]?.label ?? "📋 Guía práctica"}
                        </Badge>
                    </div>

                    {/* Hook - subtítulo amarillista */}
                    {proposal.hook && (
                        <p className="text-sm font-medium text-hook mt-1.5 flex items-start gap-1.5">
                            <Zap className="h-4 w-4 shrink-0 mt-0.5" />
                            <span className="italic">{proposal.hook}</span>
                        </p>
                    )}
                </CardHeader>

                <CardContent className="flex flex-col gap-3 flex-1">
                    {/* Summary */}
                    <p className="text-sm text-foreground-muted line-clamp-3">
                        {proposal.summary}
                    </p>

                    {/* Key Points */}
                    {proposal.keyPoints.length > 0 && (
                        <div className="space-y-1.5">
                            <p className="text-xs font-semibold text-foreground uppercase tracking-wide">
                                Puntos clave
                            </p>
                            <ul className="space-y-1">
                                {proposal.keyPoints.map((point, i) => (
                                    <li key={i} className="flex items-start gap-1.5 text-xs text-foreground-muted">
                                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-primary" />
                                        <span>{point}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* Relevance */}
                    {proposal.relevance && (
                        <div className="flex items-start gap-1.5 text-xs bg-surface-green/50 rounded-lg p-2.5">
                            <TrendingUp className="h-3.5 w-3.5 shrink-0 mt-0.5 text-primary" />
                            <span className="text-foreground-muted">
                                <span className="font-semibold text-foreground">¿Por qué es relevante?</span>{" "}
                                {proposal.relevance}
                            </span>
                        </div>
                    )}

                    {/* Spacer to push metadata to bottom */}
                    <div className="flex-1" />

                    {/* Metadata row */}
                    <div className="flex items-center gap-4 text-xs text-foreground-muted pt-2 border-t border-border">
                        <span className="flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {proposal.estimatedReadTime}
                        </span>
                    </div>

                    {/* Tags */}
                    <div className="flex flex-wrap gap-1.5">
                        {proposal.tags.map((tag) => (
                            <span
                                key={tag}
                                className="bg-surface-green text-foreground text-xs px-2 py-0.5 rounded-full"
                            >
                                {tag}
                            </span>
                        ))}
                    </div>

                    {/* Select Button */}
                    <Button
                        variant="neon"
                        size="sm"
                        className="w-full mt-3"
                        onClick={() => onSelect(proposal)}
                        disabled={isGenerating}
                        animated={false}
                    >
                        <FileEdit className="h-4 w-4" />
                        Usar esta idea
                    </Button>
                </CardContent>
            </Card>
        </motion.div>
    );
}
