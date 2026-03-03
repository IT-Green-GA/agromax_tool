"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { motion } from "framer-motion";
import {
    Film,
    Loader2,
    AlertCircle,
    RefreshCw,
    CheckCircle2,
    Clock,
    Layers,
    ChevronDown,
    ChevronRight,
    FolderOpen,
    Play,
    ImageOff,
    Info,
    FileText,
    Calendar,
    Hash,
    Video,
    X,
    Mic,
    Sparkles,
    BookOpen,
    RotateCcw,
    Code,
    Download,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { VideoPlayerModal } from "@/components/video-player-modal";
import { MuxUploadCard } from "@/components/mux-upload-card";
import { DownloadButton } from "@/components/download-button";
import { Modal } from "@/components/ui/modal";
import type { ProductionLessonRow } from "@/app/api/production-lessons/route";

type HierarchyModule = { id: string; title: string; order?: number; lessons: ProductionLessonRow[] };
type HierarchyCourse = { id: string; title: string; modules: HierarchyModule[] };
type HierarchyCommunity = { id: string; name: string; courses: HierarchyCourse[] };

// Componente para thumbnail con fallback a signed URL
function VideoThumbnail({
    playbackId,
    title,
    onPlay,
}: {
    playbackId: string | null;
    title: string;
    onPlay: () => void;
}) {
    const [imgSrc, setImgSrc] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    useEffect(() => {
        if (!playbackId) {
            setLoading(false);
            setError(true);
            return;
        }
        setLoading(true);
        setError(false);
        // Siempre pedimos token firmado primero
        fetch("/api/mux-token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ playbackId, type: "thumbnail" }),
        })
            .then((r) => r.json())
            .then((data) => {
                if (data.url) {
                    setImgSrc(data.url + "&width=320&height=180&fit_mode=smartcrop");
                } else {
                    // Video público legacy: usar URL sin token como fallback
                    setImgSrc(
                        `https://image.mux.com/${playbackId}/thumbnail.jpg?width=320&height=180&fit_mode=smartcrop`
                    );
                }
            })
            .catch(() => {
                // Fallback a URL pública si el fetch falla
                setImgSrc(
                    `https://image.mux.com/${playbackId}/thumbnail.jpg?width=320&height=180&fit_mode=smartcrop`
                );
            });
    }, [playbackId]);

    return (
        <div
            className="relative aspect-video bg-black/30 rounded-lg overflow-hidden group cursor-pointer"
            onClick={onPlay}
        >
            {loading && !error && (
                <div className="absolute inset-0 flex items-center justify-center">
                    <Loader2 className="h-6 w-6 animate-spin text-foreground-muted" />
                </div>
            )}
            {error && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-foreground-muted">
                    <ImageOff className="h-8 w-8 opacity-50" />
                    <span className="text-xs">Sin preview</span>
                </div>
            )}
            {imgSrc && !error && (
                <img
                    src={imgSrc}
                    alt={title}
                    className="w-full h-full object-cover"
                    onLoad={() => setLoading(false)}
                    onError={() => {
                        setError(true);
                        setLoading(false);
                    }}
                />
            )}
            {/* Play overlay */}
            <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center shadow-lg">
                    <Play className="h-5 w-5 text-black ml-0.5" fill="currentColor" />
                </div>
            </div>
        </div>
    );
}

// Tarjeta de video compacta
function VideoCard({
    lesson,
    onPlay,
    onShowInfo,
}: {
    lesson: ProductionLessonRow;
    onPlay: (lesson: ProductionLessonRow) => void;
    onShowInfo: (lesson: ProductionLessonRow) => void;
}) {
    const status = lesson.mux_asset_status ?? "—";
    const isReady = status === "ready";

    const handleInfoClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        onShowInfo(lesson);
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border border-border bg-card overflow-hidden hover:border-primary hover:shadow-md transition-all duration-300 group"
        >
            <VideoThumbnail
                playbackId={lesson.mux_playback_id}
                title={lesson.title}
                onPlay={() => onPlay(lesson)}
            />
            <div className="p-3.5">
                <h4 className="font-medium text-sm text-foreground line-clamp-2 mb-1.5" title={lesson.title}>
                    {lesson.title}
                </h4>
                {lesson.description && (
                    <p className="text-xs text-foreground-muted line-clamp-2 mb-2" title={lesson.description}>
                        {lesson.description}
                    </p>
                )}
                <div className="flex flex-col gap-2.5 mt-3">
                    {/* Subido en Agromax + Info en la misma sección */}
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${isReady ? "bg-surface-green text-primary border border-border" : "bg-amber-100 text-amber-800 border border-amber-400"
                                    }`}
                                >
                                    {isReady ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Layers className="h-3.5 w-3.5" />}
                                    {isReady ? "Subido en Agromax" : status}
                                </span>
                                {/* Semáforo de transcripción */}
                                <span
                                    title={lesson.processing_status === "green" ? "Transcripción disponible" : "Sin transcripción"}
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold ${
                                        lesson.processing_status === "green"
                                            ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                                            : "bg-red-500/20 text-red-400 border border-red-500/30"
                                    }`}
                                >
                                    <span className={`h-1.5 w-1.5 rounded-full ${
                                        lesson.processing_status === "green" ? "bg-emerald-400" : "bg-red-400"
                                    }`} />
                                    {lesson.processing_status === "green" ? "T" : "!T"}
                                </span>
                                {lesson.duration_minutes != null && (
                                    <span className="text-xs text-foreground-muted flex items-center gap-1.5">
                                        <Clock className="h-3.5 w-3.5" />
                                        {lesson.duration_minutes}m
                                    </span>
                                )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                {lesson.mux_asset_id && (
                                    <div className="h-9 w-9 flex items-center justify-center">
                                        <DownloadButton
                                            muxAssetId={lesson.mux_asset_id}
                                            minimal
                                            className="hover:bg-background-secondary hover:text-neon-blue rounded-md"
                                        />
                                    </div>
                                )}
                                <button
                                    onClick={handleInfoClick}
                                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all bg-primary text-white border border-primary hover:bg-primary-hover shadow-sm"
                                >
                                    <Info className="h-4 w-4" />
                                    Info
                                </button>
                            </div>
                        </div>
                </div>
            </div>
        </motion.div>
    );
}

// Modal de información del video
function VideoInfoModal({
    isOpen,
    onClose,
    lesson,
    onTranscriptionComplete,
}: {
    isOpen: boolean;
    onClose: () => void;
    lesson: ProductionLessonRow | null;
    onTranscriptionComplete?: () => void;
}) {
    const [activeTab, setActiveTab] = useState<"info" | "transcription">("info");
    const [transcription, setTranscription] = useState<string | null>(null);
    const [loadingTranscription, setLoadingTranscription] = useState(false);
    const [isTranscribing, setIsTranscribing] = useState(false);
    const [transcribeError, setTranscribeError] = useState<string | null>(null);
    const [hasNoTranscription, setHasNoTranscription] = useState(false);
    // Estado para progreso de transcripción en tiempo real
    const [transcribeProgress, setTranscribeProgress] = useState(0);
    const [transcribeStatus, setTranscribeStatus] = useState("");
    const [liveSegments, setLiveSegments] = useState<Array<{ text: string; start: number; end: number }>>([]);

    // Fetch transcription when tab changes to transcription
    useEffect(() => {
        if (activeTab === "transcription" && lesson && transcription === null) {
            fetchTranscription();
        }
    }, [activeTab, lesson]);

    // Reset state when modal closes
    useEffect(() => {
        if (!isOpen) {
            setActiveTab("info");
            setTranscription(null);
            setHasNoTranscription(false);
            setTranscribeError(null);
            setTranscribeProgress(0);
            setTranscribeStatus("");
            setLiveSegments([]);
        }
    }, [isOpen]);

    const fetchTranscription = async () => {
        if (!lesson) return;
        setLoadingTranscription(true);
        setTranscribeError(null);
        try {
            const res = await fetch(`/api/video-processing-result?videoId=${lesson.id}`);
            if (res.ok) {
                const data = await res.json();
                if (data.transcription && data.transcription.length > 0) {
                    setTranscription(data.transcription);
                    setHasNoTranscription(false);
                } else {
                    setTranscription(null);
                    setHasNoTranscription(true);
                }
            } else {
                setTranscription(null);
                setHasNoTranscription(true);
            }
        } catch (error) {
            console.error("Error fetching transcription:", error);
            setTranscribeError("Error al cargar la transcripción.");
        } finally {
            setLoadingTranscription(false);
        }
    };

    const handleTranscribe = async () => {
        if (!lesson) return;
        setIsTranscribing(true);
        setTranscribeError(null);
        setTranscribeProgress(0);
        setTranscribeStatus("Iniciando...");
        setLiveSegments([]);

        try {
            // Usar endpoint de streaming para progreso en tiempo real
            const response = await fetch("/api/transcribe-stream", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ videoId: lesson.id, table: "course_lessons" }),
            });

            if (!response.body) {
                throw new Error("No se pudo conectar con el servicio");
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let finalTranscription = "";
            // Acumular texto de segmentos como fallback
            const segmentTexts: string[] = [];

            while (true) {
                const { value, done } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value);
                const lines = chunk.split("\n").filter(line => line.startsWith("data: "));

                for (const line of lines) {
                    try {
                        const jsonStr = line.replace("data: ", "").trim();
                        if (!jsonStr) continue;

                        const event = JSON.parse(jsonStr);

                        switch (event.type) {
                            case "status":
                                setTranscribeStatus(event.message || "Procesando...");
                                if (event.progress !== undefined) {
                                    setTranscribeProgress(event.progress);
                                }
                                break;
                            case "segment":
                                // Agregar segmento transcrito en tiempo real
                                if (event.text) {
                                    segmentTexts.push(event.text);
                                }
                                setLiveSegments(prev => [...prev, {
                                    text: event.text,
                                    start: event.start,
                                    end: event.end
                                }]);
                                if (event.progress !== undefined) {
                                    setTranscribeProgress(event.progress);
                                }
                                setTranscribeStatus(`Transcribiendo... ${event.progress}%`);
                                break;
                            case "complete":
                                setTranscribeProgress(100);
                                setTranscribeStatus("Finalizando...");
                                break;
                            case "done":
                            case "finished":
                                finalTranscription = event.transcription || "";
                                setTranscribeProgress(100);
                                setTranscribeStatus("Completado");
                                break;
                            case "error":
                                throw new Error(event.message || "Error en transcripción");
                            case "warning":
                                console.warn("Transcription warning:", event.message);
                                break;
                        }
                    } catch (parseErr) {
                        // Ignorar errores de parsing de líneas individuales
                        if (parseErr instanceof Error && parseErr.message !== "Error en transcripción") {
                            continue;
                        }
                        throw parseErr;
                    }
                }
            }

            // Si no recibimos transcripción final, usar los segmentos acumulados
            if (!finalTranscription && segmentTexts.length > 0) {
                finalTranscription = segmentTexts.join(" ");
                console.log("[Transcribe] Using accumulated segments as transcription");
            }

            if (!finalTranscription || finalTranscription.length === 0) {
                throw new Error("La transcripción está vacía. El video puede no tener audio.");
            }

            // Actualizar el estado local
            setTranscription(finalTranscription);
            setHasNoTranscription(false);
            setLiveSegments([]);

            // Notificar al padre para refrescar la lista
            onTranscriptionComplete?.();

        } catch (err) {
            console.error("Error transcribing video:", err);
            setTranscribeError(err instanceof Error ? err.message : "Error al transcribir el video");
        } finally {
            setIsTranscribing(false);
            setTranscribeProgress(0);
            setTranscribeStatus("");
        }
    };

    if (!lesson) return null;

    const formatDate = (dateString: string) => {
        return new Date(dateString).toLocaleDateString("es-ES", {
            year: "numeric",
            month: "long",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Información del Video" className="max-w-4xl">
            <div className="max-h-[80vh] overflow-hidden flex flex-col">
                {/* Tabs */}
                <div className="border-b border-border mb-6">
                    <div className="flex gap-1">
                        <button
                            onClick={() => setActiveTab("info")}
                            className={`px-6 py-3 text-sm font-medium transition-all rounded-t-lg ${
                                activeTab === "info"
                                    ? "bg-surface-green text-primary border-b-2 border-primary"
                                    : "text-foreground-muted hover:text-foreground hover:bg-background-secondary"
                            }`}
                        >
                            <span className="flex items-center gap-2">
                                <Video className="h-4 w-4" />
                                Información General
                            </span>
                        </button>
                        <button
                            onClick={() => setActiveTab("transcription")}
                            className={`px-6 py-3 text-sm font-medium transition-all rounded-t-lg ${
                                activeTab === "transcription"
                                    ? "bg-surface-green text-primary border-b-2 border-primary"
                                    : "text-foreground-muted hover:text-foreground hover:bg-background-secondary"
                            }`}
                        >
                            <span className="flex items-center gap-2">
                                <FileText className="h-4 w-4" />
                                Transcripción
                            </span>
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto custom-scrollbar pr-2">
                    {activeTab === "info" && (
                        <div className="space-y-6">
                            {/* Title Section */}
                            <div className="bg-background-secondary rounded-xl p-5 border border-border">
                                <h3 className="text-lg font-semibold text-foreground mb-2">{lesson.title}</h3>
                                {lesson.description && (
                                    <p className="text-sm text-foreground-muted leading-relaxed">{lesson.description}</p>
                                )}
                            </div>

                            {/* Metadata Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {/* ID */}
                                <div className="bg-background-secondary rounded-lg p-4 border border-border">
                                    <div className="flex items-center gap-2 text-foreground-muted mb-2">
                                        <Hash className="h-4 w-4" />
                                        <span className="text-xs font-medium uppercase tracking-wide">ID del Video</span>
                                    </div>
                                    <p className="text-sm font-mono text-foreground break-all">{lesson.id}</p>
                                </div>

                                {/* Module ID */}
                                <div className="bg-background-secondary rounded-lg p-4 border border-border">
                                    <div className="flex items-center gap-2 text-foreground-muted mb-2">
                                        <Layers className="h-4 w-4" />
                                        <span className="text-xs font-medium uppercase tracking-wide">ID del Módulo</span>
                                    </div>
                                    <p className="text-sm font-mono text-foreground break-all">{lesson.module_id}</p>
                                </div>

                                {/* Duration */}
                                <div className="bg-background-secondary rounded-lg p-4 border border-border">
                                    <div className="flex items-center gap-2 text-foreground-muted mb-2">
                                        <Clock className="h-4 w-4" />
                                        <span className="text-xs font-medium uppercase tracking-wide">Duración</span>
                                    </div>
                                    <p className="text-sm text-foreground">
                                        {lesson.duration_minutes ? `${lesson.duration_minutes} minutos` : "No especificada"}
                                    </p>
                                </div>

                                {/* Created At */}
                                <div className="bg-background-secondary rounded-lg p-4 border border-border">
                                    <div className="flex items-center gap-2 text-foreground-muted mb-2">
                                        <Calendar className="h-4 w-4" />
                                        <span className="text-xs font-medium uppercase tracking-wide">Fecha de Creación</span>
                                    </div>
                                    <p className="text-sm text-foreground">{formatDate(lesson.created_at)}</p>
                                </div>

                                {/* Lesson Type */}
                                <div className="bg-background-secondary rounded-lg p-4 border border-border">
                                    <div className="flex items-center gap-2 text-foreground-muted mb-2">
                                        <Video className="h-4 w-4" />
                                        <span className="text-xs font-medium uppercase tracking-wide">Tipo de Lección</span>
                                    </div>
                                    <p className="text-sm text-foreground capitalize">{lesson.lesson_type}</p>
                                </div>

                                {/* Order */}
                                <div className="bg-background-secondary rounded-lg p-4 border border-border">
                                    <div className="flex items-center gap-2 text-foreground-muted mb-2">
                                        <Hash className="h-4 w-4" />
                                        <span className="text-xs font-medium uppercase tracking-wide">Orden</span>
                                    </div>
                                    <p className="text-sm text-foreground">{lesson.order}</p>
                                </div>
                            </div>

                            {/* Mux Information */}
                            <div className="bg-background-secondary rounded-xl p-5 border border-border">
                                <h4 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
                                    <Film className="h-4 w-4 text-neon-blue" />
                                    Información de Mux
                                </h4>
                                <div className="space-y-3">
                                    <div>
                                        <span className="text-xs text-foreground-muted block mb-1">Asset ID</span>
                                        <p className="text-sm font-mono text-foreground bg-background-secondary px-3 py-2 rounded-lg break-all">
                                            {lesson.mux_asset_id || "N/A"}
                                        </p>
                                    </div>
                                    <div>
                                        <span className="text-xs text-foreground-muted block mb-1">Playback ID</span>
                                        <p className="text-sm font-mono text-foreground bg-background-secondary px-3 py-2 rounded-lg break-all">
                                            {lesson.mux_playback_id || "N/A"}
                                        </p>
                                    </div>
                                    <div>
                                        <span className="text-xs text-foreground-muted block mb-1">Estado del Asset</span>
                                        <span
                                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium ${
                                                lesson.mux_asset_status === "ready"
                                                    ? "bg-surface-green text-primary border border-border"
                                                    : "bg-amber-100 text-amber-800 border border-amber-400"
                                            }`}
                                        >
                                            {lesson.mux_asset_status === "ready" ? (
                                                <CheckCircle2 className="h-3.5 w-3.5" />
                                            ) : (
                                                <Loader2 className="h-3.5 w-3.5" />
                                            )}
                                            {lesson.mux_asset_status || "Desconocido"}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Course Context */}
                            {lesson.course_modules && (
                                <div className="bg-background-secondary rounded-xl p-5 border border-border">
                                    <h4 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
                                        <FolderOpen className="h-4 w-4 text-neon-blue" />
                                        Contexto del Curso
                                    </h4>
                                    <div className="space-y-2 text-sm">
                                        <div className="flex items-center gap-2">
                                            <span className="text-foreground-muted">Comunidad:</span>
                                            <span className="text-foreground font-medium">
                                                {lesson.course_modules.courses?.communities?.name || "N/A"}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-foreground-muted">Curso:</span>
                                            <span className="text-foreground font-medium">
                                                {lesson.course_modules.courses?.title || "N/A"}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-foreground-muted">Módulo:</span>
                                            <span className="text-foreground font-medium">{lesson.course_modules.title}</span>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === "transcription" && (
                        <div className="space-y-4">
                            {loadingTranscription ? (
                                <div className="flex flex-col items-center justify-center py-16 gap-4">
                                    <Loader2 className="h-8 w-8 animate-spin text-neon-blue" />
                                    <p className="text-sm text-foreground-muted">Cargando transcripción...</p>
                                </div>
                            ) : isTranscribing ? (
                                <div className="flex flex-col gap-6 py-8">
                                    {/* Header con estado */}
                                    <div className="flex flex-col items-center gap-4">
                                        <div className="relative">
                                            <Loader2 className="h-12 w-12 animate-spin text-neon-blue" />
                                            <Mic className="h-5 w-5 text-neon-blue absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
                                        </div>
                                        <div className="text-center">
                                            <p className="text-base font-medium text-foreground mb-1">
                                                {transcribeStatus || "Transcribiendo video..."}
                                            </p>
                                            <p className="text-xs text-foreground-muted">
                                                No cierres esta ventana.
                                            </p>
                                        </div>
                                    </div>

                                    {/* Barra de progreso */}
                                    <div className="w-full max-w-md mx-auto">
                                        <div className="flex justify-between text-xs text-foreground-muted mb-2">
                                            <span>Progreso</span>
                                            <span>{transcribeProgress}%</span>
                                        </div>
                                        <div className="h-2 bg-border rounded-full overflow-hidden">
                                            <div 
                                                className="h-full bg-neon-blue transition-all duration-300 ease-out"
                                                style={{ width: `${transcribeProgress}%` }}
                                            />
                                        </div>
                                    </div>

                                    {/* Segmentos en tiempo real */}
                                    {liveSegments.length > 0 && (
                                        <div className="bg-background-secondary rounded-xl p-4 max-h-[300px] overflow-y-auto custom-scrollbar">
                                            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-border">
                                                <FileText className="h-4 w-4 text-neon-blue" />
                                                <span className="text-xs font-medium text-foreground-muted">
                                                    Transcripción en tiempo real
                                                </span>
                                            </div>
                                            <div className="space-y-2">
                                                {liveSegments.slice(-15).map((seg, idx) => (
                                                    <div key={idx} className="flex gap-3 text-sm">
                                                        <span className="text-xs text-primary font-mono shrink-0 pt-0.5">
                                                            {Math.floor(seg.start / 60)}:{String(Math.floor(seg.start % 60)).padStart(2, '0')}
                                                        </span>
                                                        <span className="text-foreground">{seg.text}</span>
                                                    </div>
                                                ))}
                                            </div>
                                            {liveSegments.length > 15 && (
                                                <p className="text-xs text-foreground-muted mt-3 text-center">
                                                    Mostrando últimos 15 segmentos de {liveSegments.length} total
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ) : hasNoTranscription ? (
                                <div className="bg-background-secondary rounded-xl p-8 border border-border">
                                    <div className="flex flex-col items-center justify-center text-center gap-6">
                                        <div className="p-4 rounded-full bg-amber-100 border border-amber-400">
                                            <FileText className="h-10 w-10 text-amber-500" />
                                        </div>
                                        <div>
                                            <h4 className="text-lg font-semibold text-foreground mb-2">
                                                No hay transcripción disponible
                                            </h4>
                                            <p className="text-sm text-foreground-muted max-w-md">
                                                Este video aún no ha sido transcrito. Puedes generar la transcripción 
                                                automáticamente usando inteligencia artificial.
                                            </p>
                                        </div>

                                        {transcribeError && (
                                            <div className="w-full bg-red-100 border border-red-300 rounded-lg p-4">
                                                <div className="flex items-start gap-3">
                                                    <AlertCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
                                                    <div>
                                                        <p className="text-sm font-medium text-red-400">Error al transcribir</p>
                                                        <p className="text-xs text-red-700 mt-1">{transcribeError}</p>
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        <button
                                            onClick={handleTranscribe}
                                            disabled={isTranscribing}
                                            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-medium bg-primary text-white hover:bg-primary-hover transition-all shadow-lg disabled:opacity-50"
                                        >
                                            <Sparkles className="h-5 w-5" />
                                            Transcribir Video con IA
                                        </button>

                                        <p className="text-xs text-foreground-muted">
                                            La transcripción se guardará automáticamente y estará disponible para este video.
                                        </p>
                                    </div>
                                </div>
                            ) : transcription ? (
                                <div className="bg-background-secondary rounded-xl p-5 border border-border">
                                    <div className="flex items-center justify-between mb-4">
                                        <div className="flex items-center gap-2">
                                            <FileText className="h-5 w-5 text-neon-blue" />
                                            <h4 className="text-sm font-semibold text-foreground">Transcripción del Video</h4>
                                        </div>
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-surface-green text-primary border border-border">
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                            Completada
                                        </span>
                                    </div>
                                    <div className="bg-background-secondary rounded-lg p-4 max-h-[400px] overflow-y-auto custom-scrollbar">
                                        <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap font-mono">
                                            {transcription}
                                        </p>
                                    </div>
                                </div>
                            ) : transcribeError ? (
                                <div className="bg-background-secondary rounded-xl p-8 border border-border">
                                    <div className="flex flex-col items-center justify-center text-center gap-4">
                                        <AlertCircle className="h-10 w-10 text-red-500" />
                                        <p className="text-sm text-red-400">{transcribeError}</p>
                                        <button
                                            onClick={fetchTranscription}
                                            className="text-sm text-neon-blue hover:underline"
                                        >
                                            Reintentar
                                        </button>
                                    </div>
                                </div>
                            ) : null}
                        </div>
                    )}
                </div>
            </div>
        </Modal>
    );
}

// Renderizador simple de markdown inline
function renderMarkdown(text: string): React.ReactNode[] {
    const lines = text.split("\n");
    const result: React.ReactNode[] = [];

    const renderInline = (line: string, key: string): React.ReactNode => {
        // Procesar negritas **texto**
        const parts = line.split(/(\*\*[^*]+\*\*)/g);
        return (
            <span key={key}>
                {parts.map((part, i) => {
                    if (part.startsWith("**") && part.endsWith("**")) {
                        return <strong key={i}>{part.slice(2, -2)}</strong>;
                    }
                    return part;
                })}
            </span>
        );
    };

    lines.forEach((line, idx) => {
        if (line.startsWith("## ")) {
            result.push(
                <h2 key={idx} className="text-lg font-bold text-foreground mt-6 mb-3">
                    {line.slice(3)}
                </h2>
            );
        } else if (line.startsWith("# ")) {
            result.push(
                <h1 key={idx} className="text-xl font-bold text-foreground mt-6 mb-3">
                    {line.slice(2)}
                </h1>
            );
        } else if (line.startsWith("- ") || line.startsWith("* ")) {
            result.push(
                <li key={idx} className="ml-4 list-disc text-sm text-foreground leading-relaxed">
                    {renderInline(line.slice(2), `li-${idx}`)}
                </li>
            );
        } else if (line.trim() === "") {
            result.push(<br key={idx} />);
        } else {
            result.push(
                <p key={idx} className="text-sm text-foreground leading-relaxed">
                    {renderInline(line, `p-${idx}`)}
                </p>
            );
        }
    });

    return result;
}

// Modal de Ficha Técnica del módulo
function TechnicalSheetModal({
    isOpen,
    onClose,
    moduleId,
    moduleTitle,
    courseTitle,
}: {
    isOpen: boolean;
    onClose: () => void;
    moduleId: string | null;
    moduleTitle: string;
    courseTitle: string;
}) {
    const [sheet, setSheet] = useState<string | null>(null);
    const [stats, setStats] = useState<{
        totalLessons: number;
        transcribedLessons: number;
        totalDuration: number;
    } | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Nuevos estados de cache/generación
    const [cached, setCached] = useState(false);
    const [isNew, setIsNew] = useState(false);
    const [isUpdate, setIsUpdate] = useState(false);
    const [newLessonsCount, setNewLessonsCount] = useState(0);
    // Estados de vista PDF/Markdown
    const [viewMode, setViewMode] = useState<'pdf' | 'markdown'>('pdf');
    const [pdfUrl, setPdfUrl] = useState<string | null>(null);

    // Fetch ficha técnica cuando se abre el modal
    useEffect(() => {
        if (isOpen && moduleId) {
            fetchSheet();
        }
    }, [isOpen, moduleId]);

    // Reset state cuando se cierra
    useEffect(() => {
        if (!isOpen) {
            setSheet(null);
            setStats(null);
            setLoading(false);
            setError(null);
            setCached(false);
            setIsNew(false);
            setIsUpdate(false);
            setNewLessonsCount(0);
            setViewMode('pdf');
            setPdfUrl(null);
        }
    }, [isOpen]);

    const fetchSheet = async (forceRegenerate = false) => {
        if (!moduleId) return;
        setLoading(true);
        setError(null);
        setSheet(null);
        setStats(null);
        setCached(false);
        setIsNew(false);
        setIsUpdate(false);
        setNewLessonsCount(0);
        try {
            const res = await fetch("/api/module-technical-sheet", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ moduleId, ...(forceRegenerate ? { forceRegenerate: true } : {}) }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Error al generar la ficha técnica");
            }
            setSheet(data.sheet ?? null);
            setStats(data.stats ?? null);
            setCached(data.cached ?? false);
            setIsNew(data.isNew ?? false);
            setIsUpdate(data.isUpdate ?? false);
            setNewLessonsCount(data.newLessonsCount ?? 0);
            setPdfUrl(data.pdfUrl ?? null);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Error desconocido");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Ficha Técnica: ${moduleTitle}`} className="max-w-4xl">
            <div className="max-h-[80vh] overflow-hidden flex flex-col">
                {/* Subtítulo del curso */}
                <p className="text-xs text-foreground-muted mb-4">{courseTitle}</p>

                {/* Contenido */}
                <div className="flex-1 overflow-y-auto custom-scrollbar pr-2">
                    {loading && (
                        <div className="flex flex-col items-center justify-center py-16 gap-4">
                            <div className="relative">
                                <Loader2 className="h-12 w-12 animate-spin text-neon-blue" />
                                <BookOpen className="h-5 w-5 text-neon-blue absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
                            </div>
                            <p className="text-sm text-foreground-muted">Generando ficha técnica con IA...</p>
                        </div>
                    )}

                    {error && (
                        <div className="flex flex-col items-center justify-center py-12 gap-4">
                            <AlertCircle className="h-10 w-10 text-red-500" />
                            <p className="text-sm text-red-400 text-center">{error}</p>
                            <button
                                onClick={() => fetchSheet()}
                                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-primary text-white hover:bg-primary-hover transition-all"
                            >
                                <RefreshCw className="h-4 w-4" />
                                Reintentar
                            </button>
                        </div>
                    )}

                    {!loading && !error && sheet === null && (
                        <div className="flex flex-col items-center justify-center py-12 gap-4 text-center">
                            <FileText className="h-10 w-10 text-foreground-muted opacity-50" />
                            <p className="text-sm text-foreground-muted">
                                No hay transcripciones disponibles para generar la ficha
                            </p>
                        </div>
                    )}

                    {!loading && !error && sheet && (
                        <div className="space-y-4">
                            {/* Badge de estado: cached / isNew / isUpdate */}
                            {cached && (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Cargada desde cache
                                </span>
                            )}
                            {isNew && (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20">
                                    <Sparkles className="h-3.5 w-3.5" />
                                    Nueva ficha generada con IA
                                </span>
                            )}
                            {isUpdate && (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Ficha actualizada: {newLessonsCount} video(s) nuevo(s) agregado(s)
                                </span>
                            )}

                            {/* Toggle Markdown/PDF */}
                            <div className='flex items-center gap-1 bg-background-secondary rounded-lg p-1 border border-border'>
                                <button onClick={() => setViewMode('pdf')} className={viewMode === 'pdf' ? 'bg-primary text-white px-3 py-1 rounded-md text-xs font-medium' : 'px-3 py-1 rounded-md text-xs font-medium text-foreground-muted hover:text-foreground'}>
                                    <FileText className='h-3.5 w-3.5 inline mr-1' /> PDF
                                </button>
                                <button onClick={() => setViewMode('markdown')} className={viewMode === 'markdown' ? 'bg-primary text-white px-3 py-1 rounded-md text-xs font-medium' : 'px-3 py-1 rounded-md text-xs font-medium text-foreground-muted hover:text-foreground'}>
                                    <Code className='h-3.5 w-3.5 inline mr-1' /> Markdown
                                </button>
                            </div>

                            {/* Barra de estadísticas */}
                            {stats && (
                                <div className="flex flex-wrap gap-3 mb-4">
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-surface-green text-primary border border-border">
                                        <Layers className="h-3.5 w-3.5" />
                                        {stats.totalLessons} lección(es) total
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        {stats.transcribedLessons} transcritas
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-neon-blue/10 text-neon-blue border border-neon-blue/20">
                                        <Clock className="h-3.5 w-3.5" />
                                        {stats.totalDuration} min total
                                    </span>
                                </div>
                            )}

                            {/* Contenido: PDF o Markdown */}
                            {viewMode === 'pdf' && pdfUrl ? (
                                <div className='bg-background-secondary rounded-xl border border-border overflow-hidden' style={{ height: '60vh' }}>
                                    <iframe src={pdfUrl} className='w-full h-full' title='Ficha Tecnica PDF' />
                                </div>
                            ) : viewMode === 'pdf' && !pdfUrl ? (
                                <div className='flex flex-col items-center justify-center py-12 gap-3'>
                                    <FileText className='h-8 w-8 text-foreground-muted opacity-50' />
                                    <p className='text-sm text-foreground-muted'>PDF no disponible. Usa la vista Markdown.</p>
                                    <button onClick={() => setViewMode('markdown')} className='text-xs text-neon-blue hover:underline'>Cambiar a Markdown</button>
                                </div>
                            ) : (
                                <div className='bg-background-secondary rounded-xl p-5 border border-border'>
                                    <div className='space-y-1'>{renderMarkdown(sheet)}</div>
                                </div>
                            )}

                            {/* Botón Regenerar ficha + Descargar PDF */}
                            <div className="flex justify-end gap-2 pt-2">
                                {pdfUrl && (
                                    <a href={pdfUrl} target='_blank' rel='noopener noreferrer' download className='inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-border text-foreground-muted hover:text-foreground hover:bg-background-secondary transition-all'>
                                        <Download className='h-3.5 w-3.5' /> Descargar PDF
                                    </a>
                                )}
                                <button
                                    onClick={() => fetchSheet(true)}
                                    disabled={loading}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-border text-foreground-muted hover:text-foreground hover:bg-background-secondary transition-all disabled:opacity-50"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Regenerar ficha
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </Modal>
    );
}

// Modal de Ficha Técnica del Curso
function CourseTechnicalSheetModal({
    isOpen,
    onClose,
    courseId,
    courseTitle,
}: {
    isOpen: boolean;
    onClose: () => void;
    courseId: string | null;
    courseTitle: string;
}) {
    const [sheet, setSheet] = useState<string | null>(null);
    const [stats, setStats] = useState<{
        totalModules: number;
        totalLessons: number;
        transcribedLessons: number;
        totalDuration: number;
    } | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [cached, setCached] = useState(false);
    const [isNew, setIsNew] = useState(false);
    const [isUpdate, setIsUpdate] = useState(false);
    const [viewMode, setViewMode] = useState<'pdf' | 'markdown'>('pdf');
    const [pdfUrl, setPdfUrl] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen && courseId) {
            fetchSheet();
        }
    }, [isOpen, courseId]);

    useEffect(() => {
        if (!isOpen) {
            setSheet(null);
            setStats(null);
            setLoading(false);
            setError(null);
            setCached(false);
            setIsNew(false);
            setIsUpdate(false);
            setViewMode('pdf');
            setPdfUrl(null);
        }
    }, [isOpen]);

    const fetchSheet = async (forceRegenerate = false) => {
        if (!courseId) return;
        setLoading(true);
        setError(null);
        setSheet(null);
        setStats(null);
        setCached(false);
        setIsNew(false);
        setIsUpdate(false);
        try {
            const res = await fetch("/api/course-technical-sheet", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ courseId, ...(forceRegenerate ? { forceRegenerate: true } : {}) }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Error al generar la ficha técnica del curso");
            }
            setSheet(data.sheet ?? null);
            setStats(data.stats ?? null);
            setCached(data.cached ?? false);
            setIsNew(data.isNew ?? false);
            setIsUpdate(data.isUpdate ?? false);
            setPdfUrl(data.pdfUrl ?? null);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Error desconocido");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Ficha Técnica del Curso: ${courseTitle}`} className="max-w-4xl">
            <div className="max-h-[80vh] overflow-hidden flex flex-col">
                <div className="flex-1 overflow-y-auto custom-scrollbar pr-2">
                    {loading && (
                        <div className="flex flex-col items-center justify-center py-16 gap-4">
                            <div className="relative">
                                <Loader2 className="h-12 w-12 animate-spin text-neon-blue" />
                                <BookOpen className="h-5 w-5 text-neon-blue absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
                            </div>
                            <p className="text-sm text-foreground-muted">Generando ficha técnica del curso con IA...</p>
                        </div>
                    )}

                    {error && (
                        <div className="flex flex-col items-center justify-center py-12 gap-4">
                            <AlertCircle className="h-10 w-10 text-red-500" />
                            <p className="text-sm text-red-400 text-center">{error}</p>
                            <button
                                onClick={() => fetchSheet()}
                                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-primary text-white hover:bg-primary-hover transition-all"
                            >
                                <RefreshCw className="h-4 w-4" />
                                Reintentar
                            </button>
                        </div>
                    )}

                    {!loading && !error && sheet === null && (
                        <div className="flex flex-col items-center justify-center py-12 gap-4 text-center">
                            <FileText className="h-10 w-10 text-foreground-muted opacity-50" />
                            <p className="text-sm text-foreground-muted">
                                No hay transcripciones disponibles para generar la ficha del curso
                            </p>
                        </div>
                    )}

                    {!loading && !error && sheet && (
                        <div className="space-y-4">
                            {/* Badge de estado */}
                            {cached && (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Cargada desde cache
                                </span>
                            )}
                            {isNew && (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20">
                                    <Sparkles className="h-3.5 w-3.5" />
                                    Nueva ficha generada con IA
                                </span>
                            )}
                            {isUpdate && (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Ficha actualizada con nuevas lecciones
                                </span>
                            )}

                            {/* Toggle PDF/Markdown */}
                            <div className='flex items-center gap-1 bg-background-secondary rounded-lg p-1 border border-border'>
                                <button onClick={() => setViewMode('pdf')} className={viewMode === 'pdf' ? 'bg-primary text-white px-3 py-1 rounded-md text-xs font-medium' : 'px-3 py-1 rounded-md text-xs font-medium text-foreground-muted hover:text-foreground'}>
                                    <FileText className='h-3.5 w-3.5 inline mr-1' /> PDF
                                </button>
                                <button onClick={() => setViewMode('markdown')} className={viewMode === 'markdown' ? 'bg-primary text-white px-3 py-1 rounded-md text-xs font-medium' : 'px-3 py-1 rounded-md text-xs font-medium text-foreground-muted hover:text-foreground'}>
                                    <Code className='h-3.5 w-3.5 inline mr-1' /> Markdown
                                </button>
                            </div>

                            {/* Barra de estadísticas */}
                            {stats && (
                                <div className="flex flex-wrap gap-3 mb-4">
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-surface-green text-primary border border-border">
                                        <FolderOpen className="h-3.5 w-3.5" />
                                        {stats.totalModules} módulo(s)
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-surface-green text-primary border border-border">
                                        <Layers className="h-3.5 w-3.5" />
                                        {stats.totalLessons} lección(es) total
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        {stats.transcribedLessons} transcritas
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-neon-blue/10 text-neon-blue border border-neon-blue/20">
                                        <Clock className="h-3.5 w-3.5" />
                                        {stats.totalDuration} min total
                                    </span>
                                </div>
                            )}

                            {/* Contenido: PDF o Markdown */}
                            {viewMode === 'pdf' && pdfUrl ? (
                                <div className='bg-background-secondary rounded-xl border border-border overflow-hidden' style={{ height: '60vh' }}>
                                    <iframe src={pdfUrl} className='w-full h-full' title='Ficha Tecnica del Curso PDF' />
                                </div>
                            ) : viewMode === 'pdf' && !pdfUrl ? (
                                <div className='flex flex-col items-center justify-center py-12 gap-3'>
                                    <FileText className='h-8 w-8 text-foreground-muted opacity-50' />
                                    <p className='text-sm text-foreground-muted'>PDF no disponible. Usa la vista Markdown.</p>
                                    <button onClick={() => setViewMode('markdown')} className='text-xs text-neon-blue hover:underline'>Cambiar a Markdown</button>
                                </div>
                            ) : (
                                <div className='bg-background-secondary rounded-xl p-5 border border-border'>
                                    <div className='space-y-1'>{renderMarkdown(sheet)}</div>
                                </div>
                            )}

                            {/* Botón Regenerar ficha + Descargar PDF */}
                            <div className="flex justify-end gap-2 pt-2">
                                {pdfUrl && (
                                    <a href={pdfUrl} target='_blank' rel='noopener noreferrer' download className='inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-border text-foreground-muted hover:text-foreground hover:bg-background-secondary transition-all'>
                                        <Download className='h-3.5 w-3.5' /> Descargar PDF
                                    </a>
                                )}
                                <button
                                    onClick={() => fetchSheet(true)}
                                    disabled={loading}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-border text-foreground-muted hover:text-foreground hover:bg-background-secondary transition-all disabled:opacity-50"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Regenerar ficha
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </Modal>
    );
}

export function ProductionPanel() {
    const [lessons, setLessons] = useState<ProductionLessonRow[]>([]);
    const [hierarchyFromApi, setHierarchyFromApi] = useState<HierarchyCommunity[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());

    // Video player modal state
    const [playerOpen, setPlayerOpen] = useState(false);
    const [selectedVideo, setSelectedVideo] = useState<ProductionLessonRow | null>(null);

    // Video info modal state
    const [infoModalOpen, setInfoModalOpen] = useState(false);
    const [selectedInfoVideo, setSelectedInfoVideo] = useState<ProductionLessonRow | null>(null);

    // Technical sheet modal state
    const [sheetModalOpen, setSheetModalOpen] = useState(false);
    const [sheetModuleId, setSheetModuleId] = useState<string | null>(null);
    const [sheetModuleTitle, setSheetModuleTitle] = useState("");
    const [sheetCourseTitle, setSheetCourseTitle] = useState("");

    // Course technical sheet modal state
    const [courseSheetOpen, setCourseSheetOpen] = useState(false);
    const [sheetCourseId, setSheetCourseId] = useState<string | null>(null);
    const [sheetCourseTitleForModal, setSheetCourseTitleForModal] = useState("");

    const fetchLessons = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch("/api/production-lessons");
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Error al cargar los datos");
            }
            setLessons(data.lessons ?? []);
            setHierarchyFromApi(data.hierarchy ?? []);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Error desconocido");
            setLessons([]);
            setHierarchyFromApi([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchLessons();
    }, []);

    const handlePlayVideo = useCallback((lesson: ProductionLessonRow) => {
        setSelectedVideo(lesson);
        setPlayerOpen(true);
    }, []);

    const handleShowInfo = useCallback((lesson: ProductionLessonRow) => {
        setSelectedInfoVideo(lesson);
        setInfoModalOpen(true);
    }, []);

    const handleShowSheet = useCallback((moduleId: string, moduleTitle: string, courseTitle: string) => {
        setSheetModuleId(moduleId);
        setSheetModuleTitle(moduleTitle);
        setSheetCourseTitle(courseTitle);
        setSheetModalOpen(true);
    }, []);

    const handleShowCourseSheet = useCallback((courseId: string, courseTitle: string) => {
        setSheetCourseId(courseId);
        setSheetCourseTitleForModal(courseTitle);
        setCourseSheetOpen(true);
    }, []);

    // Jerarquía: usar la del API (incluye todos los módulos, también los vacíos) o construir desde lessons
    const hierarchy = useMemo((): HierarchyCommunity[] => {
        if (hierarchyFromApi.length > 0) return hierarchyFromApi;
        const byCommunity = new Map<string, HierarchyCommunity>();
        for (const l of lessons) {
            const comm = l.course_modules?.courses?.communities;
            const course = l.course_modules?.courses;
            const mod = l.course_modules;
            if (!comm || !course || !mod) continue;
            if (!byCommunity.has(comm.id)) {
                byCommunity.set(comm.id, { id: comm.id, name: comm.name, courses: [] });
            }
            const commNode = byCommunity.get(comm.id)!;
            let courseNode = commNode.courses.find((c) => c.id === course.id);
            if (!courseNode) {
                courseNode = { id: course.id, title: course.title, modules: [] };
                commNode.courses.push(courseNode);
            }
            let modNode = courseNode.modules.find((m) => m.id === mod.id);
            if (!modNode) {
                modNode = { id: mod.id, title: mod.title, lessons: [] };
                courseNode.modules.push(modNode);
            }
            modNode.lessons.push(l);
        }
        return Array.from(byCommunity.values()).sort((a, b) => a.name.localeCompare(b.name));
    }, [lessons, hierarchyFromApi]);

    const toggleExpanded = (key: string) => {
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    return (
        <div className="w-full pb-10">
            <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="mb-6"
            >
                <div className="flex items-center gap-3 mb-2">
                    <div className="p-2.5 rounded-xl bg-surface-green border border-border">
                        <Film className="h-5 w-5 text-primary" />
                    </div>
                    <h1 className="text-xl lg:text-2xl font-bold text-foreground">
                        Videos ya configurados (Producción)
                    </h1>
                </div>
                <p className="text-sm lg:text-base text-foreground-muted">
                    Selecciona una comunidad para ver sus cursos y módulos disponibles.
                </p>
            </motion.div>

            <Card className="border-border shadow-md w-full bg-card">
                <CardHeader className="border-b border-border bg-surface-green pb-4 pt-5 px-6 rounded-t-xl">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <CardTitle className="text-xl text-foreground">Catálogo de Comunidades</CardTitle>
                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                onClick={() => fetchLessons()}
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
                    {loading && (
                        <div className="flex flex-col items-center justify-center py-16 gap-4 text-foreground-muted">
                            <Loader2 className="h-10 w-10 animate-spin text-neon-blue" />
                            <p className="text-base">Cargando comunidades...</p>
                        </div>
                    )}

                    {error && (
                        <div className="flex flex-col items-center justify-center py-16 gap-4 text-error">
                            <AlertCircle className="h-10 w-10" />
                            <p className="text-center max-w-md text-base">{error}</p>
                            <button
                                type="button"
                                onClick={() => fetchLessons()}
                                className="bg-surface-green hover:bg-surface-green-strong text-primary border border-border rounded-lg py-2 px-4 text-sm font-medium transition-colors"
                            >
                                Reintentar
                            </button>
                        </div>
                    )}

                    {!loading && !error && hierarchy.length === 0 && (
                        <div className="text-center py-12 text-foreground-muted text-base">
                            No hay contenido disponible por el momento.
                        </div>
                    )}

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
                                <TabsContent key={comm.id} value={comm.id} className="mt-0 space-y-4 animate-in fade-in-50">
                                    <div className="flex items-center gap-3 mb-4">
                                        <FolderOpen className="h-5 w-5 text-neon-blue" />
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
                                            <div key={course.id} className="rounded-lg border border-border bg-surface-green overflow-hidden">
                                                 <div className="w-full flex items-center gap-3 px-5 py-3.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleExpanded(courseKey)}
                                                        className="flex items-center gap-3 text-left flex-1 min-w-0 hover:bg-background-secondary transition-colors rounded-lg"
                                                    >
                                                        {isCourseOpen ? (
                                                            <ChevronDown className="h-4 w-4 text-foreground-muted shrink-0" />
                                                        ) : (
                                                            <ChevronRight className="h-4 w-4 text-foreground-muted shrink-0" />
                                                        )}
                                                        <span className="font-medium text-base text-foreground truncate">{course.title}</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleShowCourseSheet(course.id, course.title)}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-neon-blue/10 text-neon-blue border border-neon-blue/20 hover:bg-neon-blue/20 transition-colors shrink-0"
                                                    >
                                                        <FileText className="h-3.5 w-3.5" />
                                                        Ficha del Curso
                                                    </button>
                                                    <span className="text-xs font-medium text-foreground bg-surface-green border border-border px-2.5 py-1 rounded-full shrink-0">
                                                        {course.modules.length} módulo(s)
                                                    </span>
                                                </div>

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
                                                            return (
                                                                <div key={mod.id} className="border-b border-border last:border-b-0">
                                                                    <div className="flex items-center gap-3 pl-10 pr-5 py-3 hover:bg-background-secondary transition-colors">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => toggleExpanded(modKey)}
                                                                            className="flex items-center gap-3 text-left flex-1 min-w-0"
                                                                        >
                                                                            {isModOpen ? (
                                                                                <ChevronDown className="h-4 w-4 text-foreground-muted shrink-0" />
                                                                            ) : (
                                                                                <ChevronRight className="h-4 w-4 text-foreground-muted shrink-0" />
                                                                            )}
                                                                            <Layers className="h-4 w-4 text-neon-blue opacity-70 shrink-0" />
                                                                            <span className="text-sm text-foreground truncate">{mod.title}</span>
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleShowSheet(mod.id, mod.title, course.title)}
                                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-neon-blue/10 text-neon-blue border border-neon-blue/20 hover:bg-neon-blue/20 transition-colors shrink-0"
                                                                        >
                                                                            <FileText className="h-3.5 w-3.5" />
                                                                            Ficha Técnica
                                                                        </button>
                                                                        <span className="text-xs text-foreground-muted shrink-0">
                                                                            {mod.lessons.length} video(s)
                                                                        </span>
                                                                    </div>

                                                                    {isModOpen && (
                                                                        <div className="pl-10 pr-5 pb-5 pt-4">
                                                                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 3xl:grid-cols-6 gap-4">
                                                                                {mod.lessons.length === 0 && (
                                                                                    <p className="col-span-full text-sm text-foreground-muted italic mb-2">Sin videos en este módulo. Añade el primero abajo.</p>
                                                                                )}
                                                                                {mod.lessons.map((lesson) => (
                                                                                    <VideoCard
                                                                                        key={lesson.id}
                                                                                        lesson={lesson}
                                                                                        onPlay={handlePlayVideo}
                                                                                        onShowInfo={handleShowInfo}
                                                                                    />
                                                                                ))}
                                                                                {/* Tarjeta Añadir video (siempre visible, con o sin videos) */}
                                                                                <MuxUploadCard
                                                                                    communityId={comm.id}
                                                                                    courseId={course.id}
                                                                                    moduleId={mod.id}
                                                                                    communityName={comm.name}
                                                                                    courseTitle={course.title}
                                                                                    moduleTitle={mod.title}
                                                                                    onUploadSuccess={() => fetchLessons()}
                                                                                />
                                                                            </div>
                                                                        </div>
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

            {/* Video Player Modal */}
            <VideoPlayerModal
                isOpen={playerOpen}
                onClose={() => {
                    setPlayerOpen(false);
                    setSelectedVideo(null);
                }}
                playbackId={selectedVideo?.mux_playback_id ?? null}
                title={selectedVideo?.title}
                description={selectedVideo?.description ?? undefined}
            />

            {/* Video Info Modal */}
            <VideoInfoModal
                isOpen={infoModalOpen}
                onClose={() => {
                    setInfoModalOpen(false);
                    setSelectedInfoVideo(null);
                }}
                lesson={selectedInfoVideo}
                onTranscriptionComplete={() => fetchLessons()}
            />

            {/* Technical Sheet Modal */}
            <TechnicalSheetModal
                isOpen={sheetModalOpen}
                onClose={() => {
                    setSheetModalOpen(false);
                    setSheetModuleId(null);
                }}
                moduleId={sheetModuleId}
                moduleTitle={sheetModuleTitle}
                courseTitle={sheetCourseTitle}
            />

            {/* Course Technical Sheet Modal */}
            {sheetCourseId && (
                <CourseTechnicalSheetModal
                    isOpen={courseSheetOpen}
                    onClose={() => setCourseSheetOpen(false)}
                    courseId={sheetCourseId}
                    courseTitle={sheetCourseTitleForModal}
                />
            )}
        </div>
    );
}
