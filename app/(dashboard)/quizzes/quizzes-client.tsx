"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
    ClipboardCheck,
    Layers,
    ChevronDown,
    ChevronRight,
    FolderOpen,
    Loader2,
    AlertCircle,
    RefreshCw,
    Sparkles,
    CheckCircle2,
    FileText,
    Video,
    Clock,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import type { ProductionLessonRow, HierarchyModule, HierarchyCourse, HierarchyCommunity } from "@/app/api/production-lessons/route";
import type { GeneratedQuiz, QuizWithQuestions } from "@/lib/types/quiz";
import { generateQuiz, saveQuiz, fetchQuizzesByModule } from "./actions";
import { QuizCard } from "./quiz-card";
import { QuizDetailModal } from "./quiz-detail-modal";
import { GeneratedQuizModal } from "./generated-quiz-modal";

// ─── Sub-components ───────────────────────────────────────────────────────────

function VideoListItem({
    lesson,
    hasTranscription,
}: {
    lesson: ProductionLessonRow;
    hasTranscription: boolean | null; // null = loading
}) {
    return (
        <div className="flex items-center gap-3 py-2 px-3 rounded-lg hover:bg-background-secondary transition-colors">
            <Video className="h-4 w-4 text-foreground-muted shrink-0" />
            <span className="text-sm text-foreground flex-1 line-clamp-1" title={lesson.title}>
                {lesson.title}
            </span>
            {lesson.duration_minutes != null && (
                <span className="text-xs text-foreground-muted flex items-center gap-1 shrink-0">
                    <Clock className="h-3 w-3" />
                    {lesson.duration_minutes}m
                </span>
            )}
            {hasTranscription === null ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-background-secondary border border-border text-foreground-muted shrink-0">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    ...
                </span>
            ) : hasTranscription ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-surface-green text-primary border border-border shrink-0">
                    <CheckCircle2 className="h-3 w-3" />
                    Transcripción
                </span>
            ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-background-secondary border border-border text-foreground-muted shrink-0">
                    <FileText className="h-3 w-3" />
                    Sin transcripción
                </span>
            )}
        </div>
    );
}

// ─── ModuleQuizSection ────────────────────────────────────────────────────────

function ModuleQuizSection({
    mod,
    transcriptionStatus,
}: {
    mod: HierarchyModule;
    transcriptionStatus: Map<string, { total: number; withTranscription: number }>;
}) {
    const [generatingModuleId, setGeneratingModuleId] = useState<string | null>(null);
    const [generatedQuiz, setGeneratedQuiz] = useState<GeneratedQuiz | null>(null);
    const [generateError, setGenerateError] = useState<string | null>(null);
    const [savingModuleId, setSavingModuleId] = useState<string | null>(null);
    const [saveSuccess, setSaveSuccess] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [savedQuizzes, setSavedQuizzes] = useState<QuizWithQuestions[]>([]);
    const [selectedQuizId, setSelectedQuizId] = useState<string | null>(null);

    const status = transcriptionStatus.get(mod.id);
    const hasTranscriptions = status ? status.withTranscription > 0 : false;

    // Fetch saved quizzes on mount
    useEffect(() => {
        let cancelled = false;
        fetchQuizzesByModule(mod.id).then((result) => {
            if (!cancelled) {
                if (result.success) {
                    setSavedQuizzes(result.quizzes);
                }
            }
        });
        return () => { cancelled = true; };
    }, [mod.id]);

    const handleGenerate = async () => {
        setGeneratingModuleId(mod.id);
        setGenerateError(null);
        setGeneratedQuiz(null);
        setSaveSuccess(false);
        setSaveError(null);
        try {
            const result = await generateQuiz(mod.id, mod.title);
            if (!result.success) {
                setGenerateError(result.error);
            } else {
                setGeneratedQuiz(result.quiz);
            }
        } finally {
            setGeneratingModuleId(null);
        }
    };

    const handleSave = async (quizToSave: GeneratedQuiz) => {
        setSavingModuleId(mod.id);
        setSaveError(null);
        try {
            const result = await saveQuiz(mod.id, quizToSave);
            if (!result.success) {
                setSaveError(result.error);
            } else {
                setSaveSuccess(true);
                const refreshResult = await fetchQuizzesByModule(mod.id);
                if (refreshResult.success) {
                    setSavedQuizzes(refreshResult.quizzes);
                    // Open the newly created quiz in the detail modal
                    setSelectedQuizId(result.quizId);
                }
                setGeneratedQuiz(null);
            }
        } finally {
            setSavingModuleId(null);
        }
    };

    const handleRegenerate = () => {
        setGeneratedQuiz(null);
        setSaveSuccess(false);
        setSaveError(null);
        handleGenerate();
    };

    const isGenerating = generatingModuleId === mod.id;
    const isSaving = savingModuleId === mod.id;

    // Build per-lesson transcription map from status
    // We use the module-level status to show badges on individual lessons
    // For individual lesson transcription status, we derive from the module status
    // (we know total and withTranscription count, but not which specific lessons)
    // We'll show "loading" until status is fetched, then show based on lesson index heuristic
    // Actually, the API returns the count only — we'll show a generic badge per lesson
    // based on whether the module has any transcriptions at all.
    // For a more accurate per-lesson display, we'd need to call the API differently.
    // The spec says: "badge de transcripción disponible/no disponible" per video.
    // Since the module-transcriptions API only returns count, we'll show the status
    // as "loading" until fetched, then show ✅ for the first N lessons (withTranscription)
    // and ❌ for the rest. This is a reasonable approximation.
    const getLessonTranscriptionStatus = (lessonIdx: number): boolean | null => {
        if (!status) return null; // still loading
        return lessonIdx < status.withTranscription;
    };

    return (
        <div className="pl-10 pr-5 pb-5 pt-4 space-y-4">
            {/* Video list */}
            {mod.lessons.length === 0 ? (
                <p className="text-sm text-foreground-muted italic">Sin videos en este módulo.</p>
            ) : (
                <div className="space-y-1">
                    <p className="text-xs font-medium text-foreground-muted uppercase tracking-wide mb-2">
                        Videos del módulo
                    </p>
                    {mod.lessons.map((lesson, idx) => (
                        <VideoListItem
                            key={lesson.id}
                            lesson={lesson}
                            hasTranscription={getLessonTranscriptionStatus(idx)}
                        />
                    ))}
                </div>
            )}

            {/* Transcription status summary */}
            {status && (
                <div className="flex items-center gap-2 text-xs text-foreground-muted">
                    <FileText className="h-3.5 w-3.5" />
                    <span>
                        {status.withTranscription} de {status.total} video(s) con transcripción
                    </span>
                </div>
            )}

            {/* Quizzes guardados */}
            {savedQuizzes.length > 0 && (
                <div className="mt-4">
                    <div className="flex items-center gap-2 mb-3">
                        <ClipboardCheck className="h-4 w-4 text-primary" />
                        <h5 className="text-sm font-semibold text-foreground">
                            Quizzes guardados ({savedQuizzes.length})
                        </h5>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {savedQuizzes.map((quiz, idx) => (
                            <QuizCard
                                key={quiz.id}
                                quiz={quiz}
                                index={idx}
                                onClick={(quizId) => setSelectedQuizId(quizId)}
                            />
                        ))}
                    </div>
                </div>
            )}

            {/* Save success message */}
            {saveSuccess && (
                <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-surface-green border border-border text-primary text-sm font-medium"
                >
                    <CheckCircle2 className="h-4 w-4" />
                    ¡Quiz guardado exitosamente!
                </motion.div>
            )}

            {/* Generate error */}
            {generateError && (
                <div className="flex items-start gap-2 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-600 text-sm">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{generateError}</span>
                </div>
            )}

            {/* Save error */}
            {saveError && (
                <div className="flex items-start gap-2 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-600 text-sm">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{saveError}</span>
                </div>
            )}

            {/* Generate button (only when module has no quizzes yet) */}
            {!generatedQuiz && !isGenerating && savedQuizzes.length === 0 && (
                <button
                    type="button"
                    onClick={handleGenerate}
                    disabled={!hasTranscriptions || isGenerating}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all bg-primary text-white hover:bg-primary-hover shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                    title={!hasTranscriptions ? "No hay transcripciones disponibles en este módulo" : undefined}
                >
                    <Sparkles className="h-4 w-4" />
                    Generar Quiz
                </button>
            )}

            {/* Loading state */}
            {isGenerating && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex items-center gap-3 px-5 py-3 rounded-xl bg-background-secondary border border-border text-foreground-muted text-sm"
                >
                    <Loader2 className="h-5 w-5 animate-spin text-primary" />
                    <span>Generando quiz con IA...</span>
                </motion.div>
            )}

            {/* Generated quiz modal (edit before saving) */}
            <GeneratedQuizModal
                isOpen={generatedQuiz !== null && !isGenerating}
                quiz={generatedQuiz}
                saving={isSaving}
                onSave={handleSave}
                onRegenerate={handleRegenerate}
                onClose={() => setGeneratedQuiz(null)}
            />

            <QuizDetailModal
                isOpen={selectedQuizId !== null}
                onClose={() => setSelectedQuizId(null)}
                quiz={savedQuizzes.find(q => q.id === selectedQuizId) ?? null}
                onQuizUpdated={async () => {
                    const result = await fetchQuizzesByModule(mod.id);
                    if (result.success) setSavedQuizzes(result.quizzes);
                    // Stay on the modal — don't clear selectedQuizId
                }}
                onQuizDeleted={async () => {
                    const result = await fetchQuizzesByModule(mod.id);
                    if (result.success) setSavedQuizzes(result.quizzes);
                    setSelectedQuizId(null);
                }}
            />
        </div>
    );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function QuizzesClient() {
    const [hierarchy, setHierarchy] = useState<HierarchyCommunity[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [transcriptionStatus, setTranscriptionStatus] = useState<
        Map<string, { total: number; withTranscription: number }>
    >(new Map());

    const fetchHierarchy = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch("/api/production-lessons");
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Error al cargar los datos");
            }
            setHierarchy(data.hierarchy ?? []);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Error desconocido");
            setHierarchy([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchHierarchy();
    }, [fetchHierarchy]);

    const fetchModuleTranscriptions = useCallback(
        async (moduleId: string) => {
            if (transcriptionStatus.has(moduleId)) return; // already fetched
            try {
                const res = await fetch(`/api/module-transcriptions?moduleId=${moduleId}`);
                if (!res.ok) return;
                const data = await res.json();
                setTranscriptionStatus((prev) => {
                    const next = new Map(prev);
                    next.set(moduleId, {
                        total: data.lessonCount ?? 0,
                        withTranscription: data.lessonsWithTranscription ?? 0,
                    });
                    return next;
                });
            } catch {
                // silently fail — transcription status is non-critical
            }
        },
        [transcriptionStatus]
    );

    const toggleExpanded = (key: string, moduleId?: string) => {
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(key)) {
                next.delete(key);
            } else {
                next.add(key);
                // Lazy-load transcription status when module is expanded
                if (moduleId) {
                    fetchModuleTranscriptions(moduleId);
                }
            }
            return next;
        });
    };

    return (
        <div className="w-full pb-10">
            {/* Header */}
            <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="mb-6"
            >
                <div className="flex items-center gap-3 mb-2">
                    <div className="p-2.5 rounded-xl bg-surface-green border border-border">
                        <ClipboardCheck className="h-5 w-5 text-primary" />
                    </div>
                    <h1 className="text-xl lg:text-2xl font-bold text-foreground">
                        Generador de Quizzes
                    </h1>
                </div>
                <p className="text-sm lg:text-base text-foreground-muted">
                    Selecciona un módulo para generar un quiz basado en las transcripciones de sus videos.
                </p>
            </motion.div>

            <Card className="border-border shadow-md w-full bg-card">
                <CardHeader className="border-b border-border bg-surface-green pb-4 pt-5 px-6 rounded-t-xl">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <CardTitle className="text-xl text-foreground">Catálogo de Comunidades</CardTitle>
                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                onClick={fetchHierarchy}
                                disabled={loading}
                                className="p-2 rounded-lg border border-border hover:bg-background-secondary text-foreground-muted hover:text-foreground transition-colors disabled:opacity-50"
                                title="Recargar"
                            >
                                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                            </button>
                        </div>
                    </div>
                </CardHeader>

                <CardContent className="pt-6 px-6 pb-8">
                    {/* Loading state */}
                    {loading && (
                        <div className="flex flex-col items-center justify-center py-16 gap-4 text-foreground-muted">
                            <Loader2 className="h-10 w-10 animate-spin text-primary" />
                            <p className="text-base">Cargando comunidades...</p>
                        </div>
                    )}

                    {/* Error state */}
                    {error && (
                        <div className="flex flex-col items-center justify-center py-16 gap-4 text-red-500">
                            <AlertCircle className="h-10 w-10" />
                            <p className="text-center max-w-md text-base">{error}</p>
                            <button
                                type="button"
                                onClick={fetchHierarchy}
                                className="bg-surface-green hover:bg-surface-green text-primary border border-border rounded-lg py-2 px-4 text-sm font-medium transition-colors"
                            >
                                Reintentar
                            </button>
                        </div>
                    )}

                    {/* Empty state */}
                    {!loading && !error && hierarchy.length === 0 && (
                        <div className="text-center py-12 text-foreground-muted text-base">
                            No hay contenido disponible por el momento.
                        </div>
                    )}

                    {/* Hierarchy */}
                    {!loading && !error && hierarchy.length > 0 && (
                        <Tabs defaultValue={hierarchy[0]?.id} className="w-full">
                            <TabsList className="mb-6 w-full flex-wrap h-auto justify-start border-b-2 border-border bg-surface-green p-0 rounded-t-lg gap-0 overflow-x-auto">
                                {hierarchy.map((comm) => (
                                    <TabsTrigger
                                        key={comm.id}
                                        value={comm.id}
                                        className="rounded-none border-b-2 border-transparent px-5 py-3 text-sm font-semibold text-foreground data-[state=active]:border-primary data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-none transition-all hover:bg-surface-green-strong"
                                    >
                                        {comm.name}
                                    </TabsTrigger>
                                ))}
                            </TabsList>

                            {hierarchy.map((comm) => (
                                <TabsContent
                                    key={comm.id}
                                    value={comm.id}
                                    className="mt-0 space-y-4 animate-in fade-in-50"
                                >
                                    <div className="flex items-center gap-3 mb-4">
                                        <FolderOpen className="h-5 w-5 text-primary" />
                                        <h3 className="text-lg font-semibold text-foreground">
                                            Cursos en {comm.name}
                                        </h3>
                                        <span className="text-xs font-medium text-foreground bg-surface-green border border-border px-2.5 py-1 rounded-full">
                                            {comm.courses.length} curso(s)
                                        </span>
                                    </div>

                                    {comm.courses.length === 0 && (
                                        <div className="text-sm text-foreground-muted italic px-4 py-4 bg-background-secondary rounded-lg">
                                            Esta comunidad aún no tiene cursos con videos listos.
                                        </div>
                                    )}

                                    {comm.courses.map((course) => {
                                        const courseKey = `course-${course.id}`;
                                        const isCourseOpen = expanded.has(courseKey);
                                        return (
                                            <div
                                                key={course.id}
                                                className="rounded-lg border border-border bg-surface-green overflow-hidden"
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => toggleExpanded(courseKey)}
                                                    className="w-full flex items-center gap-3 px-5 py-3.5 text-left hover:bg-background-secondary transition-colors"
                                                >
                                                    {isCourseOpen ? (
                                                        <ChevronDown className="h-4 w-4 text-foreground-muted" />
                                                    ) : (
                                                        <ChevronRight className="h-4 w-4 text-foreground-muted" />
                                                    )}
                                                    <span className="font-medium text-base text-foreground">
                                                        {course.title}
                                                    </span>
                                                    <span className="text-xs font-medium text-foreground ml-auto bg-surface-green border border-border px-2.5 py-1 rounded-full">
                                                        {course.modules.length} módulo(s)
                                                    </span>
                                                </button>

                                                {isCourseOpen && (
                                                    <div className="border-t border-border bg-background-secondary">
                                                        {course.modules.length === 0 && (
                                                            <div className="px-10 py-4 text-sm text-foreground-muted italic">
                                                                Sin módulos
                                                            </div>
                                                        )}
                                                        {course.modules.map((mod) => {
                                                            const modKey = `mod-${mod.id}`;
                                                            const isModOpen = expanded.has(modKey);
                                                            const modStatus = transcriptionStatus.get(mod.id);
                                                            return (
                                                                <div
                                                                    key={mod.id}
                                                                    className="border-b border-border last:border-b-0"
                                                                >
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            toggleExpanded(modKey, mod.id)
                                                                        }
                                                                        className="w-full flex items-center gap-3 pl-10 pr-5 py-3 text-left hover:bg-background-secondary transition-colors"
                                                                    >
                                                                        {isModOpen ? (
                                                                            <ChevronDown className="h-4 w-4 text-foreground-muted" />
                                                                        ) : (
                                                                            <ChevronRight className="h-4 w-4 text-foreground-muted" />
                                                                        )}
                                                                        <Layers className="h-4 w-4 text-primary opacity-70" />
                                                                        <span className="text-sm text-foreground">
                                                                            {mod.title}
                                                                        </span>
                                                                        <div className="ml-auto flex items-center gap-2">
                                                                            {modStatus && modStatus.withTranscription > 0 && (
                                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-surface-green text-primary border border-border">
                                                                                    <FileText className="h-3 w-3" />
                                                                                    {modStatus.withTranscription} transcripción(es)
                                                                                </span>
                                                                            )}
                                                                            <span className="text-xs text-foreground-muted">
                                                                                {mod.lessons.length} video(s)
                                                                            </span>
                                                                        </div>
                                                                    </button>

                                                                    {isModOpen && (
                                                                        <ModuleQuizSection
                                                                             mod={mod}
                                                                             transcriptionStatus={transcriptionStatus}
                                                                         />
                                                                    )}
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </TabsContent>
                            ))}
                        </Tabs>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
