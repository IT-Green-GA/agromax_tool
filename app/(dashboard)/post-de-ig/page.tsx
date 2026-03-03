"use client";

import { useState } from "react";
import { Zap, Sparkles, Loader2, Copy, Bug, Lightbulb, TrendingUp, Target, Check, Wand2, Camera, History, BookOpen, FileText } from "lucide-react";
import { toast } from "sonner";
import type { Slide, SlideSubdialog, SourceInfo } from "@/lib/agents/agromax-slides";
import { saveSelectedIdea } from "@/app/actions/save-idea";
import { useIGPostStore } from "@/lib/stores/ig-post-store";


interface Idea {
    title: string;
    caption_idea: string;
}

const SUGGESTED_TOPICS = [
    'Suplementacion mineral',
    'Manejo de praderas',
    'Engorda de toretes',
    'Nutricion en sequia',
    'Destete precoz',
    'Sanidad bovina',
];

function getSubdialogStyle(type: string): string {
    switch (type) {
        case 'stat': return 'bg-blue-500/10 border border-blue-500/20 rounded-lg p-2 text-blue-300';
        case 'warning': return 'bg-red-500/10 border border-red-500/20 rounded-lg p-2 text-red-300';
        case 'tip': return 'bg-green-500/10 border border-green-500/20 rounded-lg p-2 text-green-300';
        case 'highlight': return 'bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-2 text-yellow-300';
        case 'comparison': return 'bg-purple-500/10 border border-purple-500/20 rounded-lg p-2 text-purple-300';
        case 'callout': return 'bg-primary/10 border border-primary/20 rounded-lg p-2 text-primary';
        case 'note': return 'bg-white/5 border border-white/10 rounded-lg p-2 text-foreground/70';
        case 'microtext': return 'text-xs text-muted-foreground/60 italic';
        default: return 'bg-white/5 border border-white/10 rounded-lg p-2 text-foreground/70';
    }
}

interface HistoryItem {
    id: string;
    titulo: string;
    contenido: string;
    post_type?: string;
    created_at: string;
}

export default function PostIGPage() {
    const {
        prompt, setPrompt,
        loading, setLoading,
        ideas, setIdeas,
        rawLog, setRawLog,
        showDebug, setShowDebug,
        selectedIdea, setSelectedIdea,
        slides, setSlides,
        slidesMeta, setSlidesMeta,
        loadingSlides, setLoadingSlides,
        numIdeas, setNumIdeas,
        postType, setPostType,
        activeTab, setActiveTab,
        history, setHistory,
        loadingHistory, setLoadingHistory,
        ideaRegistered, setIdeaRegistered,
        useTranscription, setUseTranscription,
        availableLessons, setAvailableLessons,
        selectedLessonId, setSelectedLessonId,
        selectedTranscription, setSelectedTranscription,
        loadingLessons, setLoadingLessons,
    } = useIGPostStore();

    const [narrativeType, setNarrativeType] = useState<string>('');

    const fetchHistory = async () => {
        setLoadingHistory(true);
        try {
            const response = await fetch("/api/ideas-history");
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || "Error al cargar historial");
            }
            setHistory(data.ideas || []);
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Error al cargar historial");
        } finally {
            setLoadingHistory(false);
        }
    };

    const handleTabChange = (tab: 'generador' | 'historial') => {
        setActiveTab(tab);
        if (tab === 'historial') {
            fetchHistory();
        }
    };

    const fetchAvailableLessons = async () => {
        setLoadingLessons(true);
        try {
            const response = await fetch("/api/course-transcriptions");
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || "Error al cargar lecciones");
            }
            setAvailableLessons(data.lessons || []);
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Error al cargar lecciones");
        } finally {
            setLoadingLessons(false);
        }
    };

    const fetchTranscription = async (lessonId: string) => {
        try {
            const response = await fetch(`/api/course-transcriptions?id=${lessonId}`);
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || "Error al cargar transcripción");
            }
            setSelectedTranscription(data.lesson?.transcription || null);
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Error al cargar transcripción");
        }
    };

    const handleToggleTranscription = (active: boolean) => {
        setUseTranscription(active);
        if (active) {
            fetchAvailableLessons();
        } else {
            setSelectedLessonId(null);
            setSelectedTranscription(null);
            setAvailableLessons([]);
        }
    };

    const handleSelectLesson = (lessonId: string) => {
        setSelectedLessonId(lessonId);
        fetchTranscription(lessonId);
    };

    const handleGenerate = async () => {
        if (!prompt.trim() && !(useTranscription && selectedTranscription)) {
            toast.error("Por favor ingresa un tema o selecciona una transcripcion.");
            return;
        }

        const effectivePrompt = prompt.trim() || (useTranscription && selectedTranscription ? 'Genera ideas basandote en la transcripcion proporcionada' : '');

        setLoading(true);
        setIdeas([]);
        setRawLog(null);
        setSelectedIdea(null);
        setSlides(null);
        setSlidesMeta(null);
        setIdeaRegistered(false);

        try {
            const response = await fetch("/api/generate-ideas", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: useTranscription && selectedTranscription
                    ? JSON.stringify({ prompt: effectivePrompt, num_ideas: numIdeas, transcription_context: selectedTranscription })
                    : JSON.stringify({ prompt: effectivePrompt, num_ideas: numIdeas }),
            });

            const data = await response.json();
            setRawLog(data);

            if (!response.ok) {
                throw new Error(data.error || "Error al generar ideas");
            }

            if (data.ideas && Array.isArray(data.ideas)) {
                setIdeas(data.ideas);
                toast.success("¡Ideas generadas con éxito!");
            } else {
                toast.error("El formato de respuesta no fue el esperado.");
            }

        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Error al generar ideas");
        } finally {
            setLoading(false);
        }
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        toast.success("Copiado al portapapeles");
    };

    const handleCardClick = (index: number) => {
        setSelectedIdea(selectedIdea === index ? null : index);
    };

    const handleGenerateSlides = async () => {
        if (selectedIdea === null) return;
        const idea = ideas[selectedIdea];
        setLoadingSlides(true);
        setSlides(null);
        setSlidesMeta(null);
        setIdeaRegistered(false);
        try {
            const response = await fetch("/api/generate-slides", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    idea_title: idea.title,
                    idea_caption: idea.caption_idea,
                    post_type: postType,
                    narrative_type: narrativeType || undefined,
                    transcription_context: useTranscription && selectedTranscription ? selectedTranscription : undefined,
                }),
            });

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || "Error al generar diapositivas");
            }
            setSlides(data.slides);
            setSlidesMeta({
                post_title: data.post_title ?? idea.title,
                post_description: data.post_description ?? '',
                hashtags: data.hashtags,
                call_to_action: data.call_to_action,
                sources: data.sources ?? [],
            });
            toast.success("¡Diapositivas generadas con éxito!");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Error al generar diapositivas");
        } finally {
            setLoadingSlides(false);
        }
    };

    const handleRegisterIdea = async () => {
        if (selectedIdea === null || !slides) return;
        const idea = ideas[selectedIdea];
        try {
            const result = await saveSelectedIdea(
                idea.title,
                idea.caption_idea,
                postType,
                JSON.stringify(slides)
            );
            if (result.success) {
                toast.success("¡Idea registrada en el historial!");
                setIdeaRegistered(true);
            } else {
                toast.error(result.error || "Error al registrar la idea");
            }
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Error al registrar la idea");
        }
    };

    const copyAllSlides = () => {
        if (!slides || !slidesMeta) return;
        const lines: string[] = [];
        if (slidesMeta.post_title) lines.push(`📌 ${slidesMeta.post_title}\n`);
        if (slidesMeta.post_description) lines.push(`${slidesMeta.post_description}\n`);
        slides.forEach((slide) => {
            lines.push(`--- Slide ${slide.slide_number} (${slide.role}) ---`);
            lines.push(`Headline: ${slide.headline}`);
            lines.push(`Texto: ${slide.body_text}`);
            if (slide.extra_text && slide.extra_text !== 'NA') lines.push('Extra: ' + slide.extra_text);
            lines.push(`Visual: ${slide.visual_suggestion}`);
            lines.push(`Diseño: ${slide.design_notes}`);
            if (slide.subdialogs && slide.subdialogs !== 'NA' && Array.isArray(slide.subdialogs)) {
                slide.subdialogs.forEach((sub) => {
                    lines.push('[' + sub.type.toUpperCase() + '] ' + (sub.title !== 'NA' ? sub.title + ': ' : '') + (sub.body !== 'NA' ? sub.body : ''));
                });
            }
            if (slide.layout_type) {
                lines.push('Layout: ' + slide.layout_type);
            }
            lines.push("");
        });
        if (slidesMeta.hashtags?.length) {
            lines.push("Hashtags: " + slidesMeta.hashtags.join(" "));
        }
        if (slidesMeta.call_to_action) {
            lines.push(`\nCTA: ${slidesMeta.call_to_action}`);
        }
        navigator.clipboard.writeText(lines.join("\n"));
        toast.success("Contenido copiado al portapapeles");
    };

    return (
        <div className="flex flex-col h-full bg-background text-foreground animate-in fade-in duration-500 overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between p-8 border-b border-border/40 shrink-0">
                <div className="space-y-1">
                    <h1 className="text-3xl font-bold tracking-tight text-primary flex items-center gap-3">
                        <Zap className="h-8 w-8 text-neon-blue" />
                        Generador de Posts de IG
                    </h1>
                    <p className="text-muted-foreground">
                        Introduce un tema y la IA generará ideas estratégicas para tus publicaciones.
                    </p>
                </div>
                <button
                    onClick={() => setShowDebug(!showDebug)}
                    title="Toggle debug log"
                    className={`p-2 rounded-lg transition-all hover:bg-white/10 ${process.env.NODE_ENV !== "development" ? "opacity-50" : ""
                        } ${showDebug ? "text-primary bg-primary/10" : "text-muted-foreground"}`}
                >
                    <Bug className="h-5 w-5" />
                </button>
            </div>

            {/* Navbar Tabs */}
            <div className="border-b border-border/40 shrink-0">
                <div className="flex px-8">
                    <button
                        onClick={() => handleTabChange('generador')}
                        className={`flex items-center gap-2 px-4 py-3 text-sm font-medium transition-all border-b-2 -mb-px ${activeTab === 'generador'
                            ? 'border-primary text-primary'
                            : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border'
                            }`}
                    >
                        <Sparkles className="h-4 w-4" />
                        Generador
                    </button>
                    <button
                        onClick={() => handleTabChange('historial')}
                        className={`flex items-center gap-2 px-4 py-3 text-sm font-medium transition-all border-b-2 -mb-px ${activeTab === 'historial'
                            ? 'border-primary text-primary'
                            : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border'
                            }`}
                    >
                        <History className="h-4 w-4" />
                        Historial
                    </button>
                </div>
            </div>

            <div className="flex-1 p-8 space-y-8 max-w-7xl mx-auto w-full">

                {/* Historial Tab */}
                {activeTab === 'historial' && (
                    <div className="space-y-4 animate-in fade-in duration-300">
                        <div className="flex items-center gap-2 text-muted-foreground text-sm">
                            <BookOpen className="h-4 w-4" />
                            <span>Ideas registradas en el historial</span>
                        </div>

                        {loadingHistory ? (
                            <div className="flex items-center justify-center py-16">
                                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                            </div>
                        ) : history.length === 0 ? (
                            <div className="text-center py-16 text-muted-foreground/50 select-none space-y-4">
                                <History className="h-12 w-12 mx-auto opacity-20" />
                                <p className="text-muted-foreground/60">No hay ideas registradas aún.</p>
                                <p className="text-sm text-muted-foreground/40">Genera ideas y regístralas para verlas aquí.</p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {history.map((item) => (
                                    <div
                                        key={item.id}
                                        className="glass rounded-xl p-5 border border-white/10 space-y-2"
                                    >
                                        <div className="flex items-start justify-between gap-4">
                                            <h3 className="text-base font-semibold text-foreground/90">{item.titulo}</h3>
                                            <div className="flex items-center gap-2 shrink-0">
                                                {item.post_type && (
                                                    <span className={`text-xs font-bold px-2 py-0.5 rounded uppercase tracking-wider ${item.post_type === 'carrusel'
                                                        ? 'bg-blue-500/20 text-blue-400'
                                                        : 'bg-green-500/20 text-green-400'
                                                        }`}>
                                                        {item.post_type}
                                                    </span>
                                                )}
                                                <span className="text-xs text-muted-foreground">
                                                    {new Date(item.created_at).toLocaleDateString('es-MX', {
                                                        year: 'numeric',
                                                        month: 'short',
                                                        day: 'numeric',
                                                    })}
                                                </span>
                                            </div>
                                        </div>
                                        <p className="text-sm text-foreground/60 line-clamp-3">{item.contenido}</p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* Generador Tab */}
                {activeTab === 'generador' && (
                    <>
                        {/* Input Section */}
                        <div className="glass p-6 rounded-2xl space-y-4 border border-white/10 shadow-lg relative overflow-hidden group">
                            <div className="absolute inset-0 bg-gradient-to-r from-neon-blue/5 to-primary/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

                            <div className="relative z-10 space-y-4">
                                <label htmlFor="prompt" className="text-sm font-medium text-foreground/80 ml-1">
                                    ¿Sobre qué quieres hablar hoy?
                                </label>

                                {/* Suggested topic chips */}
                                <div className="flex flex-wrap gap-2">
                                    {SUGGESTED_TOPICS.map((topic) => (
                                        <button
                                            key={topic}
                                            type="button"
                                            onClick={() => setPrompt(topic)}
                                            className="rounded-full bg-surface-green px-3 py-1 text-sm text-foreground/80 hover:bg-surface-green/80 hover:text-foreground transition-all border border-white/10 hover:border-white/20"
                                        >
                                            {topic}
                                        </button>
                                    ))}
                                </div>

                                <div className="flex flex-col md:flex-row gap-4">
                                    <div className="flex-1 flex flex-col gap-1">
                                        <textarea
                                            id="prompt"
                                            value={prompt}
                                            onChange={(e) => setPrompt(e.target.value)}
                                            placeholder="Ej: Importancia de la suplementación mineral en época de sequía..."
                                            className="w-full min-h-[80px] rounded-xl border border-input bg-background/50 px-4 py-3 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 resize-y transition-all hover:bg-background/80"
                                        />
                                        <p className="text-xs text-muted-foreground text-right pr-1">
                                            {prompt.length}/500 caracteres
                                        </p>
                                    </div>
                                    <button
                                        onClick={handleGenerate}
                                        disabled={loading || (!prompt.trim() && !(useTranscription && selectedTranscription))}
                                        className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg shadow-primary/20 h-auto px-8 py-4 md:py-0 rounded-xl font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed flex flex-row md:flex-col items-center justify-center gap-2 w-full md:min-w-[140px] md:w-auto"
                                    >
                                        {loading ? (
                                            <>
                                                <Loader2 className="h-6 w-6 animate-spin" />
                                                <span>Generando...</span>
                                            </>
                                        ) : (
                                            <>
                                                <Sparkles className="h-6 w-6" />
                                                <span>Generar</span>
                                            </>
                                        )}
                                    </button>
                                </div>

                                {/* Configuration Controls */}
                                <div className="flex flex-wrap gap-4 pt-2">
                                    {/* Num Ideas Selector */}
                                    <div className="flex flex-col gap-1.5">
                                        <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Número de ideas</span>
                                        <div className="flex gap-1">
                                            {([3, 5, 7] as const).map((n) => (
                                                <button
                                                    key={n}
                                                    type="button"
                                                    onClick={() => setNumIdeas(n)}
                                                    className={`px-3 py-1.5 rounded-full text-sm font-medium transition-all border ${numIdeas === n
                                                        ? 'bg-primary text-primary-foreground border-primary shadow-sm shadow-primary/20'
                                                        : 'bg-background/40 text-muted-foreground border-white/10 hover:border-white/20 hover:text-foreground'
                                                        }`}
                                                >
                                                    {n}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                     {/* Post Type Selector */}
                                     <div className="flex flex-col gap-1.5">
                                         <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Tipo de post</span>
                                         <div className="flex gap-1">
                                             <button
                                                 type="button"
                                                 onClick={() => setPostType('carrusel')}
                                                 className={`px-3 py-1.5 rounded-full text-sm font-medium transition-all border ${postType === 'carrusel'
                                                     ? 'bg-primary text-primary-foreground border-primary shadow-sm shadow-primary/20'
                                                     : 'bg-background/40 text-muted-foreground border-white/10 hover:border-white/20 hover:text-foreground'
                                                     }`}
                                             >
                                                 Carrusel
                                             </button>
                                             <button
                                                 type="button"
                                                 onClick={() => setPostType('imagen')}
                                                 className={`px-3 py-1.5 rounded-full text-sm font-medium transition-all border ${postType === 'imagen'
                                                     ? 'bg-primary text-primary-foreground border-primary shadow-sm shadow-primary/20'
                                                     : 'bg-background/40 text-muted-foreground border-white/10 hover:border-white/20 hover:text-foreground'
                                                     }`}
                                             >
                                                 Imagen+Desc.
                                             </button>
                                         </div>
                                     </div>

                                     {/* Transcription Toggle */}
                                     <div className="flex flex-col gap-2 w-full">
                                         <div className="flex items-center gap-3">
                                             <div
                                                 onClick={() => handleToggleTranscription(!useTranscription)}
                                                 className={`relative w-10 h-5 rounded-full cursor-pointer transition-colors duration-200 ${useTranscription ? 'bg-primary' : 'bg-background/40 border border-white/20'}`}
                                             >
                                                 <div className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${useTranscription ? 'translate-x-5' : 'translate-x-0'}`} />
                                             </div>
                                             <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Usar transcripción de curso</span>
                                         </div>

                                         {useTranscription && (
                                             <div className="space-y-2 animate-in fade-in duration-200">
                                                 {loadingLessons ? (
                                                     <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                                                         <Loader2 className="h-4 w-4 animate-spin" />
                                                         <span>Cargando lecciones...</span>
                                                     </div>
                                                 ) : availableLessons.length === 0 ? (
                                                     <p className="text-sm text-muted-foreground/60 py-2">No hay transcripciones disponibles</p>
                                                 ) : (
                                                     <div className="max-h-48 overflow-y-auto space-y-1 rounded-xl border border-white/10 bg-background/30 p-2">
                                                         {availableLessons.map((lesson) => (
                                                             <div
                                                                 key={lesson.id}
                                                                 onClick={() => handleSelectLesson(lesson.id)}
                                                                 className={`cursor-pointer rounded-lg p-3 transition-all border ${selectedLessonId === lesson.id
                                                                     ? 'border-primary ring-1 ring-primary bg-primary/10'
                                                                     : 'border-transparent hover:border-white/20 hover:bg-white/5'
                                                                 }`}
                                                             >
                                                                 <p className="text-sm font-medium text-foreground/90">{lesson.title}</p>
                                                                 <p className="text-xs text-muted-foreground/70 mt-0.5">{lesson.module_title} · {lesson.course_title}</p>
                                                                 <p className="text-xs text-muted-foreground/50 mt-0.5">{lesson.transcription_length.toLocaleString()} chars</p>
                                                             </div>
                                                         ))}
                                                     </div>
                                                 )}

                                                 {selectedTranscription && (
                                                     <div className="rounded-xl border border-white/10 bg-background/30 p-3">
                                                         <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Vista previa de transcripción</p>
                                                         <p className="text-xs text-foreground/60 leading-relaxed">
                                                             {selectedTranscription.substring(0, 200)}...
                                                         </p>
                                                     </div>
                                                 )}
                                             </div>
                                         )}
                                     </div>

                                     {/* Narrative Type Selector */}
                                     <div className="flex flex-col gap-1.5">
                                         <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Narrativa</span>
                                         <div className="flex flex-wrap gap-1">
                                             {([
                                                 { value: '', label: 'Auto' },
                                                 { value: 'sabias_que', label: 'Sabias que' },
                                                 { value: 'error_comun', label: 'Error comun' },
                                                 { value: 'mito_vs_realidad', label: 'Mito vs Realidad' },
                                                 { value: 'alerta', label: 'Alerta' },
                                                 { value: 'guia', label: 'Guia' },
                                                  { value: 'interactivo', label: 'Quiz interactivo' },
                                             ] as const).map(({ value, label }) => (
                                                 <button
                                                     key={value}
                                                     type="button"
                                                     onClick={() => setNarrativeType(value)}
                                                     className={`px-3 py-1.5 rounded-full text-sm font-medium transition-all border ${narrativeType === value
                                                         ? 'bg-primary text-primary-foreground border-primary shadow-sm shadow-primary/20'
                                                         : 'bg-background/40 text-muted-foreground border-white/10 hover:border-white/20 hover:text-foreground'
                                                         }`}
                                                 >
                                                     {label}
                                                 </button>
                                             ))}
                                         </div>
                                     </div>
                                 </div>
                            </div>
                        </div>

                        {/* Results Section */}
                        {ideas.length > 0 && (
                            <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-700">
                                {/* Results header */}
                                <div className="flex items-center gap-2 text-muted-foreground text-sm">
                                    <Sparkles className="h-4 w-4" />
                                    <span>Se generaron {ideas.length} ideas — haz click en una para desarrollarla</span>
                                </div>

                                {/* Ideas grid */}
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {ideas.map((idea, index) => {
                                        const isSelected = selectedIdea === index;
                                        return (
                                            <div
                                                key={index}
                                                onClick={() => handleCardClick(index)}
                                                className={[
                                                    "glass rounded-xl p-6 flex flex-col gap-4 transition-all duration-300 cursor-pointer group relative",
                                                    "hover:border-neon-blue/50 hover:shadow-[0_0_20px_rgba(0,0,0,0.1)] hover:-translate-y-1",
                                                    isSelected
                                                        ? "ring-2 ring-primary border-primary shadow-lg scale-[1.02]"
                                                        : "",
                                                ].join(" ")}
                                                style={{ animationDelay: `${index * 100}ms` }}
                                            >
                                                {/* Speech bubble popover - appears above card when selected */}
                                                {isSelected && (
                                                    <div className="absolute -top-14 left-1/2 -translate-x-1/2 z-30 animate-in fade-in zoom-in-95 duration-200">
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleGenerateSlides();
                                                            }}
                                                            disabled={loadingSlides}
                                                            className="bg-primary hover:bg-primary/90 text-primary-foreground font-medium px-4 py-2 rounded-xl flex items-center gap-2 shadow-lg shadow-primary/30 whitespace-nowrap transition-all disabled:opacity-70 disabled:cursor-wait"
                                                        >
                                                            {loadingSlides ? (
                                                                <>
                                                                    <Loader2 className="h-4 w-4 animate-spin" />
                                                                    Generando...
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Wand2 className="h-4 w-4" />
                                                                    Desarrollar diapositivas
                                                                </>
                                                            )}
                                                        </button>
                                                        {/* Triangle arrow pointing down */}
                                                        <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-t-[8px] border-t-primary" />
                                                    </div>
                                                )}

                                                {/* Checkmark top-left when selected */}
                                                {isSelected && (
                                                    <div className="absolute top-3 left-3 z-10">
                                                        <div className="bg-primary rounded-full p-0.5">
                                                            <Check className="h-3.5 w-3.5 text-primary-foreground" />
                                                        </div>
                                                    </div>
                                                )}

                                                <div className="space-y-2 mt-2">
                                                    <h3 className="text-lg font-bold leading-tight text-foreground/90 group-hover:text-neon-blue transition-colors">
                                                        {idea.title}
                                                    </h3>
                                                </div>

                                                <div className="space-y-3 flex-1">
                                                    <div className="space-y-1">
                                                        <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Copy Idea</p>
                                                        <p className="text-sm text-foreground/70 line-clamp-4 group-hover:line-clamp-none transition-all">
                                                            {idea.caption_idea}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="pt-4 border-t border-white/10 flex justify-end">
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            copyToClipboard(`${idea.title}\n\n${idea.caption_idea}`);
                                                        }}
                                                        className="text-xs flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors p-2 rounded-lg hover:bg-white/5"
                                                    >
                                                        <Copy className="h-3.5 w-3.5" />
                                                        Copiar
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Slides Section */}
                                {slides && slidesMeta && (
                                    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-700">
                                        {/* Slides header */}
                                        <div className="flex items-center justify-between">
                                            <h2 className="text-xl font-bold text-foreground/90 flex items-center gap-2">
                                                <Sparkles className="h-5 w-5 text-primary" />
                                                {slidesMeta.post_title}
                                            </h2>
                                            <button
                                                onClick={copyAllSlides}
                                                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors px-3 py-2 rounded-lg hover:bg-white/5 border border-white/10"
                                            >
                                                <Copy className="h-4 w-4" />
                                                Copiar todo
                                            </button>
                                        </div>

                                        {/* Post description */}
                                        {slidesMeta.post_description && (
                                            <div className="glass rounded-xl p-4 border border-white/10 bg-background/30">
                                                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Descripción del post</p>
                                                <p className="text-sm text-foreground/80 leading-relaxed">{slidesMeta.post_description}</p>
                                            </div>
                                        )}

                                        {/* Horizontal scrollable slide cards */}
                                        <div className="flex gap-4 overflow-x-auto pb-4 snap-x snap-mandatory">
                                            {slides.map((slide) => (
                                                <div
                                                    key={slide.slide_number}
                                                    className="w-[300px] shrink-0 snap-center glass rounded-xl p-5 flex flex-col gap-3 border border-white/10"
                                                >
                                                    {/* Badge row */}
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="text-xs font-bold bg-primary/20 text-primary px-2 py-0.5 rounded-full">
                                                            Slide {slide.slide_number}
                                                        </span>
                                                        <span className="text-xs text-muted-foreground bg-white/5 px-2 py-0.5 rounded-full border border-white/10">
                                                            {slide.role}
                                                        </span>
                                                        {slide.layout_type && (
                                                            <span className="text-xs text-muted-foreground bg-neon-blue/10 text-neon-blue px-2 py-0.5 rounded-full border border-neon-blue/20">
                                                                {slide.layout_type}
                                                            </span>
                                                        )}
                                                    </div>

                                                    {/* Headline */}
                                                    <p className="text-lg font-bold leading-tight text-foreground/90">
                                                        {slide.headline}
                                                    </p>

                                                    {/* Body text */}
                                                    <p className="text-sm text-foreground/70 flex-1">
                                                        {slide.body_text}
                                                    </p>

                                                    {/* Extra text */}
                                                    {slide.extra_text && slide.extra_text !== 'NA' && (
                                                        <p className="text-xs text-muted-foreground/70 mt-1 italic border-l-2 border-white/10 pl-2">
                                                            {slide.extra_text}
                                                        </p>
                                                    )}

                                                    {/* Subdialogs */}
                                                    {slide.subdialogs && slide.subdialogs !== 'NA' && Array.isArray(slide.subdialogs) && slide.subdialogs.length > 0 && (
                                                        <div className="space-y-2">
                                                            {slide.subdialogs.map((sub: SlideSubdialog, idx: number) => (
                                                                <div key={idx} className={getSubdialogStyle(sub.type)}>
                                                                    {sub.title && sub.title !== 'NA' && (
                                                                        <p className="text-xs font-bold uppercase tracking-wider">{sub.title}</p>
                                                                    )}
                                                                    {sub.body && sub.body !== 'NA' && (
                                                                        <p className="text-sm">{sub.body}</p>
                                                                    )}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}

                                                    {/* Visual suggestion */}
                                                    <div className="flex items-start gap-2 text-sm text-muted-foreground italic bg-background/40 rounded-lg p-3 border border-white/5">
                                                        <Camera className="h-4 w-4 shrink-0 mt-0.5 text-primary/60" />
                                                        <span>{slide.visual_suggestion}</span>
                                                    </div>

                                                    {/* Design notes */}
                                                    <div className="text-xs text-muted-foreground/70 bg-background/30 rounded-lg p-2 border border-white/5">
                                                        {slide.design_notes}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>

                                        {/* Sources / Fuentes citadas */}
                                        {slidesMeta.sources && slidesMeta.sources.length > 0 && (
                                            <div className="glass rounded-xl p-4 border border-white/10 bg-background/30">
                                                <div className="flex items-center gap-2 mb-3">
                                                    <FileText className="h-4 w-4 text-primary/70" />
                                                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                                        Fuentes consultadas ({slidesMeta.sources.length})
                                                    </p>
                                                </div>
                                                <div className="space-y-2">
                                                    {slidesMeta.sources.map((source: SourceInfo, idx: number) => (
                                                        <div
                                                            key={source.file_id || idx}
                                                            className="flex items-center justify-between gap-3 text-sm bg-background/40 rounded-lg px-3 py-2 border border-white/5"
                                                        >
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                <span className="text-xs font-mono bg-primary/10 text-primary px-1.5 py-0.5 rounded shrink-0">
                                                                    {idx + 1}
                                                                </span>
                                                                <span className="text-foreground/80 truncate" title={source.filename}>
                                                                    {source.filename}
                                                                </span>
                                                            </div>
                                                            {source.score !== undefined && (
                                                                <span className="text-xs text-muted-foreground bg-white/5 px-2 py-0.5 rounded-full border border-white/10 shrink-0">
                                                                    {(source.score * 100).toFixed(0)}% relevancia
                                                                </span>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {/* Register Idea Button */}
                                        <div className="flex items-center gap-4">
                                            {ideaRegistered ? (
                                                <div className="flex items-center gap-2 text-sm text-green-400 bg-green-500/10 border border-green-500/20 rounded-xl px-4 py-2">
                                                    <Check className="h-4 w-4" />
                                                    Idea registrada en el historial
                                                </div>
                                            ) : (
                                                <button
                                                    onClick={handleRegisterIdea}
                                                    className="flex items-center gap-2 text-sm font-medium bg-surface-green hover:bg-surface-green/80 text-foreground/90 border border-white/10 hover:border-white/20 rounded-xl px-4 py-2 transition-all"
                                                >
                                                    <BookOpen className="h-4 w-4" />
                                                    Registrar idea
                                                </button>
                                            )}
                                        </div>

                                        {/* Hashtags */}
                                        {slidesMeta.hashtags?.length > 0 && (
                                            <div className="flex flex-wrap gap-2">
                                                {slidesMeta.hashtags.map((tag) => (
                                                    <span
                                                        key={tag}
                                                        className="text-xs px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20"
                                                    >
                                                        {tag}
                                                    </span>
                                                ))}
                                            </div>
                                        )}

                                        {/* Call to action */}
                                        {slidesMeta.call_to_action && (
                                            <div className="glass rounded-xl p-4 border border-primary/20 bg-primary/5">
                                                <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-1">Call to Action</p>
                                                <p className="text-sm text-foreground/80">{slidesMeta.call_to_action}</p>
                                            </div>
                                        )}
                                    </div>
                                )}

                            </div>
                        )}

                        {/* Log Section */}
                        {showDebug && rawLog && (
                            <div className="glass p-6 rounded-2xl space-y-4 border border-white/10 shadow-lg">
                                <h3 className="text-lg font-bold flex items-center gap-2">
                                    <span className="text-xs font-mono bg-primary/20 text-primary px-2 py-1 rounded">DEBUG LOG</span>
                                    Respuesta bruta del Agente
                                </h3>
                                <div className="bg-background/50 rounded-xl p-4 overflow-auto max-h-[300px] border border-white/5">
                                    <pre className="text-xs font-mono text-muted-foreground whitespace-pre-wrap break-all">
                                        {JSON.stringify(rawLog, null, 2)}
                                    </pre>
                                </div>
                            </div>
                        )}

                        {/* Empty State / Initial Instructions */}
                        {!loading && ideas.length === 0 && !rawLog && (
                            <div className="text-center py-16 text-muted-foreground/50 select-none space-y-6">
                                <Sparkles className="h-12 w-12 mx-auto mb-4 opacity-20" />
                                <p className="text-muted-foreground/60">Tus ideas aparecerán aquí.</p>
                                <div className="flex flex-col sm:flex-row gap-4 justify-center items-center max-w-2xl mx-auto">
                                    <div className="flex items-center gap-3 glass rounded-xl px-5 py-3 border border-white/10 text-sm text-muted-foreground/50 pointer-events-none">
                                        <Lightbulb className="h-4 w-4 shrink-0 opacity-60" />
                                        <span>Ideas para carruseles educativos</span>
                                    </div>
                                    <div className="flex items-center gap-3 glass rounded-xl px-5 py-3 border border-white/10 text-sm text-muted-foreground/50 pointer-events-none">
                                        <TrendingUp className="h-4 w-4 shrink-0 opacity-60" />
                                        <span>Contenido de tendencia en ganadería</span>
                                    </div>
                                    <div className="flex items-center gap-3 glass rounded-xl px-5 py-3 border border-white/10 text-sm text-muted-foreground/50 pointer-events-none">
                                        <Target className="h-4 w-4 shrink-0 opacity-60" />
                                        <span>Posts para generar interacción</span>
                                    </div>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
