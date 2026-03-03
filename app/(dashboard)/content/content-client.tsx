"use client";

import { useState, useCallback, useEffect } from "react";
import { motion } from "framer-motion";
import {
    FileText, Wand2, Loader2, Save, Check, Search, BrainCircuit, Calendar, Clock, Timer,
    Plus, Eye, Video as VideoIcon, Play, Settings, AlertTriangle, Download, Edit, X, Upload, ImageOff
} from "lucide-react";
import { publishNewLive, publishVideo, unpublishVideo, updateMedia, upsertMedia } from "./actions";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
// @ts-ignore
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ProductionPanel } from "./production-panel";
import MuxPlayer from "@mux/mux-player-react";
import { DownloadButton } from "@/components/download-button";
import { cn } from "@/lib/utils";
import { useSignedPlayback } from "@/hooks/use-signed-playback";



/** Formatea fecha de Mux (ISO o timestamp) para mostrar; evita "Invalid Date". */
function formatMuxDate(value: string | number | null | undefined): string {
    if (value == null) return "—";
    const d = typeof value === "number" ? new Date(value * 1000) : new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

/** Item devuelto por GET /api/mux-assets (lista directa desde Mux). */
type MuxAssetItem = {
    id: string;
    mux_asset_id: string;
    mux_playback_id: string;
    title: string;
    created_at: string;
    duration: number | null;
};

/** Thumbnail que prueba URL pública y, si falla (p. ej. video signed), pide URL firmada a /api/mux-token. */
function VideoThumbnailWithSigned({
    playbackId,
    alt,
    className,
    imgClassName,
}: {
    playbackId: string | null;
    alt: string;
    className?: string;
    imgClassName?: string;
}) {
    const [imgSrc, setImgSrc] = useState<string | null>(() =>
        playbackId ? `https://image.mux.com/${playbackId.trim()}/thumbnail.jpg?width=320&height=180&fit_mode=smartcrop` : null
    );
    const [loading, setLoading] = useState(!!playbackId);
    const [error, setError] = useState(false);

    useEffect(() => {
        if (!playbackId) {
            setImgSrc(null);
            setLoading(false);
            setError(false);
            return;
        }
        setImgSrc(`https://image.mux.com/${playbackId.trim()}/thumbnail.jpg?width=320&height=180&fit_mode=smartcrop`);
        setLoading(true);
        setError(false);
    }, [playbackId]);

    const trySignedUrl = useCallback(async () => {
        if (!playbackId) return;
        try {
            const res = await fetch("/api/mux-token", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ playbackId: playbackId.trim(), type: "thumbnail" }),
            });
            if (!res.ok) throw new Error("Token error");
            const data = await res.json();
            if (data.url) {
                setImgSrc(data.url + "&width=320&height=180&fit_mode=smartcrop");
                setError(false);
            } else {
                setError(true);
            }
        } catch {
            setError(true);
        } finally {
            setLoading(false);
        }
    }, [playbackId]);

    const onError = useCallback(() => {
        if (!imgSrc?.includes("token=")) {
            trySignedUrl();
        } else {
            setError(true);
            setLoading(false);
        }
    }, [imgSrc, trySignedUrl]);

    if (!playbackId) {
        return (
            <div className={cn("aspect-video bg-black/40 flex items-center justify-center", className)}>
                <VideoIcon className="h-10 w-10 text-foreground-muted" />
            </div>
        );
    }

    return (
        <div className={cn("relative aspect-video bg-black/40 overflow-hidden", className)}>
            {loading && !error && (
                <div className="absolute inset-0 flex items-center justify-center">
                    <Loader2 className="h-6 w-6 animate-spin text-foreground-muted" />
                </div>
            )}
            {error && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-foreground-muted bg-black/30">
                    <ImageOff className="h-8 w-8 opacity-50" />
                    <span className="text-xs">Sin preview</span>
                </div>
            )}
            {imgSrc && !error && (
                <img
                    src={imgSrc}
                    alt={alt}
                    className={cn("w-full h-full object-cover", imgClassName)}
                    loading="lazy"
                    onLoad={() => setLoading(false)}
                    onError={onError}
                />
            )}
        </div>
    );
}

// Unified Video Interface to handle both local uploads and production streams
interface Video {
    id: string;
    title: string;
    description: string | null;
    resumen: string | null;
    questions_answers: string | null;
    transcription: string | null;
    live_date: string | null;
    duration_minutes: number | null;
    created_at: string;
    url?: string; // Added for download support
    mux_playback_id?: string | null;
    mux_asset_id?: string; // Optional, helpful for upserting new records
    live_stream_config_id?: string; // Optional field for detailed copy
}

// PastLivestream is significantly simpler, but we can map it to Video or just use Video with optional fields
// For simplicity in the UI, we will treat everything as a Video object
type PastLivestream = Partial<Video> & {
    id: string;
    created_at: string;
    mux_playback_id: string;
    title: string | null;
};

interface ContentClientProps {
    pastLivestreams: PastLivestream[];
    localMedia: Video[];
}

export function ContentClient({ pastLivestreams, localMedia }: ContentClientProps) {
    const [selectedVideo, setSelectedVideo] = useState<Video | null>(null);
    const [searchQuery, setSearchQuery] = useState("");

    // Modal State
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [isVideoPlayerOpen, setIsVideoPlayerOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);

    // Signed playback token for Mux (both detail and player-only modals share selectedVideo)
    const { token: muxPlaybackToken, loading: muxTokenLoading } = useSignedPlayback(
        (isDetailOpen || isVideoPlayerOpen) ? selectedVideo?.mux_playback_id : null
    );
    const [activeSubTab, setActiveSubTab] = useState("published");

    // Editor State
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);

    // Confirmation Modal State
    const [confirmAction, setConfirmAction] = useState<{
        isOpen: boolean;
        type: "publish" | "unpublish";
        video: Video | PastLivestream | null;
    }>({ isOpen: false, type: "publish", video: null });

    // AI State
    const [generatingTranscription, setGeneratingTranscription] = useState(false);
    const [generatingField, setGeneratingField] = useState<string | null>(null);

    // New Live Modal State (Subir nuevo en vivo)
    const [isNewLiveModalOpen, setIsNewLiveModalOpen] = useState(false);
    const [newLiveTab, setNewLiveTab] = useState<"select" | "process">("select");
    const [newLiveSelectedVideo, setNewLiveSelectedVideo] = useState<MuxAssetItem | null>(null);
    const [muxAssets, setMuxAssets] = useState<MuxAssetItem[]>([]);
    const [muxAssetsLoading, setMuxAssetsLoading] = useState(false);
    const [muxAssetsError, setMuxAssetsError] = useState<string | null>(null);
    const [newLiveFormData, setNewLiveFormData] = useState({
        title: "",
        description: "",
        resumen: "",
        questions_answers: "",
        transcription: "",
        live_date_date: "",
        live_date_time: "",
        duration_minutes: "",
    });
    const [newLiveGeneratingTranscription, setNewLiveGeneratingTranscription] = useState(false);
    const [newLiveGeneratingField, setNewLiveGeneratingField] = useState<string | null>(null);
    const [newLiveLoading, setNewLiveLoading] = useState(false);
    const [newLiveSuccess, setNewLiveSuccess] = useState(false);

    const router = useRouter();

    const [formData, setFormData] = useState({
        title: "",
        description: "",
        resumen: "",
        questions_answers: "",
        transcription: "",
        live_date_date: "",
        live_date_time: "",
        duration_minutes: "",
    });



    // Publish / Unpublish Handlers
    const handleConfirmAction = async () => {
        if (!confirmAction.video) return;

        setLoading(true);
        try {
            if (confirmAction.type === "publish") {
                // Publish: Server Action
                const video = confirmAction.video as Video;

                // Validate required fields before publishing
                if (!video.live_date) {
                    alert("⚠️ Este video no tiene una fecha asignada (live_date). Por favor, edita el video y agrega una fecha antes de publicar.");
                    setLoading(false);
                    return;
                }

                const result = await publishVideo(video);

                if (!result.success) throw new Error(result.error);
            } else {
                // Unpublish: Server Action
                const result = await unpublishVideo(confirmAction.video.id);

                if (!result.success) throw new Error(result.error);
            }

            setConfirmAction({ isOpen: false, type: "publish", video: null });
            router.refresh();
        } catch (error) {
            console.error("Error executing action:", error);
            // Enhanced error logging
            if (typeof error === 'object' && error !== null) {
                console.error("Full error object:", JSON.stringify(error, null, 2));
            }
            alert(`Error al ejecutar la acción: ${error instanceof Error ? error.message : "Detalles en consola"}`);
        } finally {
            setLoading(false);
        }
    };


    const handleSelectVideo = (video: Video | PastLivestream) => {
        // Cast to Video for internal state, ensuring defaults for missing fields
        const fullVideo: Video = {
            id: video.id,
            title: video.title || "Sin título",
            description: video.description || null,
            resumen: video.resumen || null,
            questions_answers: video.questions_answers || null,
            transcription: video.transcription || null,
            live_date: video.live_date || null,
            duration_minutes: video.duration_minutes || null,
            created_at: video.created_at,
            url: video.url,
            mux_playback_id: video.mux_playback_id,
            mux_asset_id: video.mux_asset_id, // Ensure this is passed
        };

        setSelectedVideo(fullVideo);
        setIsDetailOpen(true);
        setIsEditing(false); // Default to view mode

        // Initialize form data
        let datePart = "";
        let timePart = "";

        if (video.live_date) {
            try {
                const dateObj = new Date(video.live_date);
                datePart = dateObj.toISOString().split('T')[0];
                timePart = dateObj.toTimeString().split(' ')[0].substring(0, 5);
            } catch (e) {
                console.warn("Error parsing date", e);
            }
        }

        setFormData({
            title: video.title || "",
            description: video.description || "",
            resumen: video.resumen || "",
            questions_answers: video.questions_answers || "",
            transcription: video.transcription || "",
            live_date_date: datePart,
            live_date_time: timePart,
            duration_minutes: video.duration_minutes ? video.duration_minutes.toString() : "",
        });
        setSuccess(false);
    };

    const handlePlayVideo = (video: Video | PastLivestream) => {
        // Cast to Video just for playback ID access
        const fullVideo: Video = {
            id: video.id,
            title: video.title || "Sin título",
            description: video.description || null,
            resumen: video.resumen || null,
            questions_answers: video.questions_answers || null,
            transcription: video.transcription || null,
            live_date: video.live_date || null,
            duration_minutes: video.duration_minutes || null,
            created_at: video.created_at,
            url: video.url,
            mux_playback_id: video.mux_playback_id,
            mux_asset_id: video.mux_asset_id,
        };
        setSelectedVideo(fullVideo);
        setIsVideoPlayerOpen(true);
    };

    const handleCloseModal = () => {
        setIsDetailOpen(false);
        setIsVideoPlayerOpen(false);
    };

    const toggleEditMode = () => {
        setIsEditing(!isEditing);
    };

    const handleChange = (field: string, value: string) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };

    const handleNewLiveFormChange = (field: string, value: string) => {
        setNewLiveFormData(prev => ({ ...prev, [field]: value }));
    };

    const handleCloseNewLiveModal = () => {
        setIsNewLiveModalOpen(false);
        setNewLiveTab("select");
        setNewLiveSelectedVideo(null);
        setNewLiveFormData({
            title: "",
            description: "",
            resumen: "",
            questions_answers: "",
            transcription: "",
            live_date_date: "",
            live_date_time: "",
            duration_minutes: "",
        });
    };

    const handleNewLiveSelectVideo = (video: MuxAssetItem) => {
        setNewLiveSelectedVideo(video);
        let datePart = "";
        let timePart = "";
        try {
            const dateObj = new Date(video.created_at);
            datePart = dateObj.toISOString().split("T")[0];
            timePart = dateObj.toTimeString().split(" ")[0].substring(0, 5);
        } catch (_) { }
        const durationMin = video.duration != null ? Math.round(video.duration / 60) : 0;
        setNewLiveFormData({
            title: video.title || "",
            description: "",
            resumen: "",
            questions_answers: "",
            transcription: "",
            live_date_date: datePart,
            live_date_time: timePart,
            duration_minutes: durationMin > 0 ? String(durationMin) : "",
        });
        setNewLiveTab("process");
    };

    const handleNewLiveProcessVideo = async () => {
        if (!newLiveSelectedVideo) return;
        setNewLiveGeneratingTranscription(true);
        try {
            const res = await fetch("/api/process-live-video", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ mux_asset_id: newLiveSelectedVideo.mux_asset_id }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || data.details || "Error al procesar el video");
            setNewLiveFormData(prev => ({
                ...prev,
                transcription: data.transcription ?? "",
                title: data.title ?? prev.title,
                description: data.description ?? prev.description,
                resumen: data.resumen ?? prev.resumen,
                questions_answers: data.questions_answers ?? prev.questions_answers,
            }));
        } catch (err) {
            alert(err instanceof Error ? err.message : "Error al procesar el video");
        } finally {
            setNewLiveGeneratingTranscription(false);
            setNewLiveGeneratingField(null);
        }
    };

    const handleNewLiveGenerateField = async (field: "title" | "resumen" | "description" | "questions_answers") => {
        if (!newLiveSelectedVideo || newLiveFormData.transcription.length < 50) {
            alert("Necesitas una transcripción para generar contenido con IA. Pulsa «Procesar video» primero.");
            return;
        }
        setNewLiveGeneratingField(field);
        try {
            const res = await fetch("/api/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    transcription: newLiveFormData.transcription,
                    field,
                    currentContent: newLiveFormData[field],
                    contentKind: "live",
                }),
            });
            const data = await res.json();
            if (res.ok && data.result) handleNewLiveFormChange(field, data.result);
        } catch (e) {
            alert(e instanceof Error ? e.message : "Error al generar");
        } finally {
            setNewLiveGeneratingField(null);
        }
    };

    const handleNewLiveSubmit = async () => {
        if (!newLiveSelectedVideo?.mux_playback_id || !newLiveFormData.title.trim()) {
            alert("Completa al menos el título y asegúrate de tener un video con Mux seleccionado.");
            return;
        }
        setNewLiveLoading(true);
        try {
            const live_date = newLiveFormData.live_date_date
                ? new Date(`${newLiveFormData.live_date_date}T${newLiveFormData.live_date_time || "00:00"}:00`).toISOString()
                : new Date().toISOString();
            const result = await publishNewLive({
                title: newLiveFormData.title.trim(),
                description: newLiveFormData.description || null,
                resumen: newLiveFormData.resumen || null,
                questions_answers: newLiveFormData.questions_answers || null,
                transcription: newLiveFormData.transcription?.trim() || null,
                live_date,
                duration_minutes: parseInt(newLiveFormData.duration_minutes, 10) || 0,
                mux_playback_id: newLiveSelectedVideo.mux_playback_id,
            });
            if (!result.success) throw new Error(result.error);
            setNewLiveSuccess(true);
            handleCloseNewLiveModal();
            router.refresh();
        } catch (e) {
            alert(e instanceof Error ? e.message : "Error al subir el en vivo");
        } finally {
            setNewLiveLoading(false);
        }
    };

    // AI Actions
    const handleGenerateTranscription = async () => {
        if (!selectedVideo) return;
        setGeneratingTranscription(true);
        try {
            let videoId = selectedVideo.id;

            // If ID is missing (fresh Mux asset), create the record first
            if (!videoId) {
                const payload = {
                    title: formData.title,
                    description: formData.description,
                    resumen: formData.resumen,
                    questions_answers: formData.questions_answers,
                    transcription: formData.transcription,
                    live_date: formData.live_date_date && formData.live_date_time
                        ? new Date(`${formData.live_date_date}T${formData.live_date_time}:00`).toISOString()
                        : null,
                    duration_minutes: formData.duration_minutes ? parseInt(formData.duration_minutes) : 0,
                    mux_asset_id: selectedVideo.mux_asset_id!,
                    mux_playback_id: selectedVideo.mux_playback_id || undefined,
                };

                const upsertRes = await upsertMedia(null, payload);
                if (!upsertRes.success || !upsertRes.id) {
                    throw new Error(upsertRes.error || "Error al crear el registro del video");
                }

                videoId = upsertRes.id;
                // Update local selectedVideo with new ID
                setSelectedVideo(prev => prev ? { ...prev, id: videoId } : null);
                router.refresh();
            }

            const res = await fetch("/api/transcribe", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ videoId: videoId }),
            });
            const data = await res.json();
            if (!res.ok) {
                const msg = data.details || data.error || "Error al transcribir";
                throw new Error(msg);
            }
            handleChange("transcription", data.transcription || "");
        } catch (err) {
            const msg = err instanceof Error ? err.message : "Error desconocido";
            alert(`Error: ${msg}`);
        } finally {
            setGeneratingTranscription(false);
        }
    };

    const handleGenerateField = async (field: "title" | "resumen" | "description" | "questions_answers") => {
        if (!selectedVideo || !formData.transcription) {
            alert("Necesitas una transcripción para generar contenido con IA.");
            return;
        }

        setGeneratingField(field);

        try {
            const res = await fetch("/api/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    transcription: formData.transcription,
                    field,
                    currentContent: formData[field],
                    contentKind: "live"
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || "Error al generar contenido");
            }

            if (data.result) {
                handleChange(field, data.result);
            }

        } catch (error: unknown) {
            console.error("Error generating content:", error);
            const msg = error instanceof Error ? error.message : "Error desconocido";
            alert(`Error de IA: ${msg}`);
        } finally {
            setGeneratingField(null);
        }
    };

    const [savingChanges, setSavingChanges] = useState(false);
    const [changesSaved, setChangesSaved] = useState(false);

    const handleSaveChanges = async () => {
        if (!selectedVideo) return;
        setSavingChanges(true);
        setChangesSaved(false);

        try {
            const payload = {
                title: formData.title,
                description: formData.description,
                resumen: formData.resumen,
                questions_answers: formData.questions_answers,
                transcription: formData.transcription,
                // live_date_date and live_date_time need to be combined
                live_date: formData.live_date_date && formData.live_date_time
                    ? new Date(`${formData.live_date_date}T${formData.live_date_time}:00`).toISOString()
                    : null,
                duration_minutes: formData.duration_minutes ? parseInt(formData.duration_minutes) : 0,
                mux_asset_id: selectedVideo.mux_asset_id!, // Non-null assertion: if it's a new video (no ID), it MUST have a mux_asset_id from the Mux list
                mux_playback_id: selectedVideo.mux_playback_id || undefined,
            };

            console.log("Saving media payload:", payload); // Debug log

            const result = await upsertMedia(selectedVideo.id || null, payload);

            if (result.success) {
                setChangesSaved(true);
                // If we just inserted a new record, update the local selectedVideo state with the new ID
                if (result.id && !selectedVideo.id) {
                    setSelectedVideo(prev => prev ? { ...prev, id: result.id! } : null);
                    // Also need to refresh the page to update the list? revalidatePath should handle it,
                    // but effective local state might need a router.refresh() if the list is prop-driven.
                    router.refresh();
                }

                setTimeout(() => setChangesSaved(false), 3000);
                toast.success("Cambios guardados localmente");
            } else {
                toast.error("Error al guardar cambios: " + result.error);
            }
        } catch (error) {
            toast.error("Error al guardar cambios");
        } finally {
            setSavingChanges(false);
        }
    };

    const handleSave = async () => {
        if (!selectedVideo) return;
        setLoading(true);

        // Build live_date: if only date is provided, default time to 00:00
        let combinedDate: string | null = null;
        if (formData.live_date_date) {
            const timeStr = formData.live_date_time || "00:00";
            combinedDate = new Date(`${formData.live_date_date}T${timeStr}:00`).toISOString();
        }

        try {
            setSuccess(true);

            // Update local state to reflect changes immediately
            setSelectedVideo({
                ...selectedVideo,
                title: formData.title,
                description: formData.description,
                resumen: formData.resumen,
                transcription: formData.transcription,
                live_date: combinedDate,
                duration_minutes: formData.duration_minutes ? parseInt(formData.duration_minutes) : 0,
            });

            // Switch back to view mode on success
            setTimeout(() => {
                setSuccess(false);
                setIsEditing(false);
            }, 1000);
        } catch (error: unknown) {
            console.error("Error updating video content:", error);
            const msg = error instanceof Error ? error.message : "Error desconocido";
            alert(`Error al guardar: ${msg}`);
        } finally {
            setLoading(false);
        }
    };

    const hasTranscription = formData.transcription.length > 50;

    // Cargar lista de videos desde Mux para "Sin publicar"
    useEffect(() => {
        setMuxAssetsLoading(true);
        setMuxAssetsError(null);
        fetch("/api/mux-assets")
            .then((res) => {
                if (!res.ok) throw new Error(res.statusText || "Error al cargar");
                return res.json();
            })
            .then((data: { assets: MuxAssetItem[] }) => {
                setMuxAssets(data.assets ?? []);
            })
            .catch((err) => {
                setMuxAssetsError(err instanceof Error ? err.message : "Error al cargar videos de Mux");
                setMuxAssets([]);
            })
            .finally(() => setMuxAssetsLoading(false));
    }, []);

    // Merge Logic: Mux Assets + Local Media
    // 1. We want to show ALL items that are in Mux (source of truth for existence).
    // 2. If an item is in localMedia, we use that data (source of truth for metadata).
    // 3. We filter out items that are already published.

    const publishedPlaybackIds = new Set(
        pastLivestreams.map((s) => s.mux_playback_id?.trim()).filter(Boolean)
    );

    // Create a map of local media for fast lookup
    const localMediaMap = new Map<string, Video>();
    localMedia.forEach(m => {
        if (m.mux_playback_id) localMediaMap.set(m.mux_playback_id.trim(), m);
        if (m.mux_asset_id) localMediaMap.set(m.mux_asset_id.trim(), m);
    });

    const unpublishedAssets: Video[] = muxAssets
        .filter((asset) => !publishedPlaybackIds.has(asset.mux_playback_id?.trim()))
        .map((asset) => {
            // Check if we have a local draft for this Mux asset
            const local = localMediaMap.get(asset.mux_playback_id.trim()) || localMediaMap.get(asset.mux_asset_id.trim());

            if (local) {
                return local;
            }

            // If no local draft, return Mux asset as a "ghost" Video object (no ID yet)
            return {
                id: "", // Empty ID indicates it's not in DB yet
                title: asset.title,
                description: null,
                resumen: null,
                questions_answers: null,
                transcription: null,
                live_date: null,
                duration_minutes: asset.duration ? Math.round(asset.duration / 60) : 0,
                created_at: asset.created_at,
                mux_playback_id: asset.mux_playback_id,
                mux_asset_id: asset.mux_asset_id,
                url: "",
            };
        })
        .filter((a) => a.title.toLowerCase().includes(searchQuery.toLowerCase()));

    return (
        <div className="w-full pb-20 h-[calc(100vh-100px)]">
            {/* Header */}
            <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="mb-6"
            >
                <div className="flex items-center gap-3 mb-2">
                    <div className="p-2.5 rounded-xl bg-surface-green border border-border">
                        <FileText className="h-6 w-6 text-primary" />
                    </div>
                    <h1 className="text-2xl lg:text-3xl font-bold text-foreground">Editor de Contenido IA</h1>
                </div>
                <p className="text-foreground-muted text-sm lg:text-base">
                    Mejora tus videos con transcripciones y metadatos generados por IA.
                </p>
            </motion.div>

            <Tabs defaultValue="lives" className="h-full flex flex-col">
                <TabsList className="mb-6 w-full justify-start border-b-2 border-border rounded-t-lg h-auto p-0 bg-surface-green gap-0 min-h-[48px]">
                    <TabsTrigger
                        value="lives"
                        className="rounded-t-lg rounded-b-none border-b-2 border-transparent px-8 py-3 text-base font-semibold text-foreground data-[state=active]:bg-card data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:-mb-[2px] transition-all hover:bg-surface-green-strong"
                    >
                        Lives
                    </TabsTrigger>
                    <TabsTrigger
                        value="cursos"
                        className="rounded-t-lg rounded-b-none border-b-2 border-transparent px-8 py-3 text-base font-semibold text-foreground data-[state=active]:bg-card data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:-mb-[2px] transition-all hover:bg-surface-green-strong"
                    >
                        Cursos
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="lives" className="flex-1 mt-0 h-full flex flex-col overflow-hidden">
                    <Tabs value={activeSubTab} onValueChange={setActiveSubTab} className="flex flex-col h-full w-full">
                        <div className="border-b border-border mb-6 shrink-0 flex items-center justify-between bg-surface-green rounded-t-lg px-1">
                            <TabsList className="w-auto justify-start bg-transparent p-0 gap-0 h-auto">
                                <TabsTrigger
                                    value="published"
                                    className="relative rounded-t-lg bg-transparent px-8 py-3.5 text-foreground font-medium hover:bg-surface-green-strong transition-all min-w-[180px]"
                                >
                                    {activeSubTab === "published" && (
                                        <motion.div
                                            layoutId="activeTabIndicator"
                                            className="absolute inset-0 rounded-t-lg bg-surface-green border-b-2 border-primary"
                                            transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                                        />
                                    )}
                                    <span className={`relative z-10 flex items-center gap-2.5 justify-center text-sm font-medium ${activeSubTab === "published" ? "text-primary font-semibold" : ""}`}>
                                        <div className={`h-2.5 w-2.5 rounded-full bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.8)] transition-opacity duration-300 ${activeSubTab === "published" ? "opacity-100" : "opacity-50"}`} />
                                        Publicados
                                    </span>
                                </TabsTrigger>
                                <TabsTrigger
                                    value="pending"
                                    className="relative rounded-t-lg bg-transparent px-8 py-3.5 text-foreground font-medium hover:bg-surface-green-strong transition-all min-w-[180px]"
                                >
                                    {activeSubTab === "pending" && (
                                        <motion.div
                                            layoutId="activeTabIndicator"
                                            className="absolute inset-0 rounded-t-lg bg-amber-100 border-b-2 border-amber-500"
                                            transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                                        />
                                    )}
                                    <span className={`relative z-10 flex items-center gap-2.5 justify-center text-sm font-medium ${activeSubTab === "pending" ? "text-amber-800 font-semibold" : ""}`}>
                                        <div className={`h-2.5 w-2.5 rounded-full bg-yellow-500 shadow-[0_0_10px_rgba(234,179,8,0.8)] transition-opacity duration-300 ${activeSubTab === "pending" ? "opacity-100" : "opacity-50"}`} />
                                        Sin publicar
                                    </span>
                                </TabsTrigger>
                            </TabsList>
                        </div>

                        <TabsContent value="published" className="flex-1 mt-0 overflow-y-auto custom-scrollbar pr-2 pb-10">
                            <div className="flex items-center justify-end mb-4">
                                <Button
                                    onClick={() => { setIsNewLiveModalOpen(true); setNewLiveTab("select"); setNewLiveSelectedVideo(null); }}
                                    className="bg-primary hover:bg-primary-hover text-white border border-primary shadow-md gap-2 font-medium"
                                >
                                    <Plus className="h-4 w-4" />
                                    Subir nuevo en vivo
                                </Button>
                            </div>
                            {pastLivestreams && pastLivestreams.length > 0 ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 3xl:grid-cols-6 gap-5">
                                    {pastLivestreams.map((stream) => (
                                        <Card key={stream.id} className="overflow-hidden border border-border bg-card hover:border-primary transition-all duration-300 group w-full flex flex-col">
                                            <div className="aspect-video relative bg-black/50 overflow-hidden">
                                                {/* Thumbnail from Mux */}
                                                <div
                                                    className="w-full h-full cursor-pointer"
                                                    onClick={() => handlePlayVideo(stream)}
                                                >
                                                    <img
                                                        src={`https://image.mux.com/${stream.mux_playback_id?.trim()}/thumbnail.jpg`}
                                                        alt={stream.title || "Livestream"}
                                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                                        loading="lazy"
                                                        onError={(e) => {
                                                            e.currentTarget.style.display = 'none';
                                                            e.currentTarget.parentElement?.querySelector('.fallback-placeholder')?.classList.remove('hidden');
                                                        }}
                                                    />
                                                    {/* Fallback Placeholder */}
                                                    <div className="fallback-placeholder hidden absolute inset-0 w-full h-full flex flex-col items-center justify-center bg-zinc-900 p-4 text-center pointer-events-none">
                                                        <div className="p-3 rounded-full bg-background-secondary mb-2">
                                                            <VideoIcon className="h-8 w-8 text-foreground-muted" />
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-60 pointer-events-none" />
                                                <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/60 text-[10px] text-white font-mono backdrop-blur-sm">
                                                    VOD
                                                </div>
                                            </div>
                                            <CardContent className="p-4">
                                                <h3 className="font-medium text-sm text-foreground line-clamp-1 mb-1" title={stream.title || "Sin título"}>
                                                    {stream.title || "Sin título"}
                                                </h3>
                                                <p className="text-xs text-foreground-muted">
                                                    {new Date(stream.created_at).toLocaleDateString(undefined, {
                                                        year: 'numeric',
                                                        month: 'long',
                                                        day: 'numeric'
                                                    })}
                                                </p>
                                            </CardContent>
                                            <div className="flex items-center gap-2 p-4 pt-0 mt-auto">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="flex-1 text-xs h-8 bg-transparent border-border hover:bg-background-secondary"
                                                    onClick={() => handleSelectVideo(stream)}
                                                >
                                                    <Eye className="h-3 w-3 mr-2" />
                                                    Ver / Editar
                                                </Button>

                                                <DownloadButton
                                                    videoId={stream.id}
                                                    minimal
                                                    className="h-8 w-8 text-foreground-muted hover:text-neon-blue border border-transparent hover:border-border hover:bg-background-secondary rounded-md"
                                                />

                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-8 px-2 text-xs text-red-700 hover:text-red-800 hover:bg-red-100"
                                                    onClick={() => setConfirmAction({ isOpen: true, type: "unpublish", video: stream })}
                                                    title="Quitar publicación"
                                                >
                                                    Quitar
                                                </Button>
                                            </div>
                                        </Card>
                                    ))}
                                </div>
                            ) : (
                                <div className="p-8 text-center border border-dashed border-border rounded-xl bg-background-secondary">
                                    <p className="text-foreground-muted text-sm">No hay lives publicados.</p>
                                </div>
                            )}
                        </TabsContent>

                        <TabsContent value="pending" className="flex-1 mt-0 overflow-y-auto custom-scrollbar pr-2 pb-10">
                            <div className="flex flex-col gap-6">
                                {/* Header Actions (Search) */}
                                <div className="flex items-center justify-between gap-4">
                                    <div className="relative max-w-md w-full">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground-muted" />
                                        <Input
                                            placeholder="Buscar video..."
                                            className="pl-9"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                        />
                                    </div>
                                </div>

                                {/* Loading / Error states */}
                                {muxAssetsLoading && (
                                    <div className="flex items-center justify-center py-12 gap-2 text-foreground-muted">
                                        <Loader2 className="h-6 w-6 animate-spin" />
                                        <span>Cargando videos desde Mux…</span>
                                    </div>
                                )}
                                {muxAssetsError && (
                                    <div className="py-6 px-4 rounded-lg bg-red-500/10 border border-red-500/30 text-red-700 text-sm">
                                        {muxAssetsError}
                                    </div>
                                )}

                                {/* Gallery Grid — Mux assets not yet published */}
                                {!muxAssetsLoading && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 3xl:grid-cols-6 gap-5">
                                        {unpublishedAssets.map((asset) => (
                                            <Card key={asset.id || asset.mux_asset_id} className="group overflow-hidden bg-card hover:border-primary transition-all duration-300 border border-border">
                                                <div
                                                    className="aspect-video relative bg-black/40 flex items-center justify-center overflow-hidden cursor-pointer"
                                                    onClick={() => handlePlayVideo({
                                                        id: asset.id,
                                                        title: asset.title,
                                                        created_at: asset.created_at,
                                                        mux_playback_id: asset.mux_playback_id,
                                                    } as PastLivestream)}
                                                >
                                                    <VideoThumbnailWithSigned
                                                        playbackId={asset.mux_playback_id || null}
                                                        alt={asset.title}
                                                        className="w-full h-full"
                                                    />
                                                </div>

                                                <CardContent className="p-4">
                                                    <div className="mb-4">
                                                        <h3 className="font-medium text-sm text-foreground line-clamp-1 mb-1" title={asset.title}>
                                                            {asset.title}
                                                        </h3>
                                                        <p className="text-xs text-foreground-muted flex items-center gap-2">
                                                            <Calendar className="h-3 w-3" />
                                                            {formatMuxDate(asset.created_at)}
                                                        </p>
                                                        {asset.duration_minutes != null && (
                                                            <p className="text-xs text-foreground-muted flex items-center gap-2 mt-0.5">
                                                                <Timer className="h-3 w-3" />
                                                                {asset.duration_minutes} min
                                                            </p>
                                                        )}
                                                    </div>

                                                    <div className="flex items-center gap-2 mt-auto">
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            className="flex-1 text-xs h-8 bg-transparent border-border hover:bg-background-secondary"
                                                            onClick={() => handleSelectVideo(asset)}
                                                        >
                                                            <Eye className="h-3 w-3 mr-2" />
                                                            Ver / Editar
                                                        </Button>

                                                        <DownloadButton
                                                            videoId={asset.id}
                                                            muxAssetId={asset.mux_asset_id}
                                                            minimal={true}
                                                            className="h-8 w-8 text-foreground-muted hover:text-neon-blue border border-transparent hover:border-border hover:bg-background-secondary"
                                                        />

                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            className="h-8 px-2 text-xs text-primary hover:bg-surface-green font-medium"
                                                            onClick={() => {
                                                                setConfirmAction({
                                                                    isOpen: true,
                                                                    type: "publish",
                                                                    video: asset
                                                                });
                                                            }}
                                                            title="Publicar video"
                                                        >
                                                            Publicar
                                                        </Button>
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        ))}

                                        {unpublishedAssets.length === 0 && !muxAssetsError && (
                                            <div className="col-span-full py-12 text-center border border-dashed border-border rounded-xl bg-background-secondary">
                                                <p className="text-foreground-muted text-sm">No se encontraron videos sin publicar.</p>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </TabsContent>
                    </Tabs>
                </TabsContent>

                <TabsContent value="cursos" className="h-full">
                    <ProductionPanel />
                </TabsContent>
            </Tabs >

            {/* Detail Modal */}
            < Modal
                isOpen={isDetailOpen}
                onClose={handleCloseModal}
                title={isEditing ? "Editando Contenido" : selectedVideo?.title || "Detalle del Video"}
                className="max-w-4xl bg-background-secondary border-border flex flex-col max-h-[90vh]"
            >
                {selectedVideo && (
                    <div className="overflow-y-auto custom-scrollbar pr-2 flex-1">
                        {/* Video Player Section */}
                        {selectedVideo.mux_playback_id && (
                            <div className="w-full relative rounded-lg overflow-hidden border border-border shadow-md mb-6 bg-black flex justify-center items-center aspect-video">
                                {muxTokenLoading ? (
                                    <div className="w-full h-full flex items-center justify-center">
                                        <Loader2 className="h-8 w-8 animate-spin text-white/60" />
                                    </div>
                                ) : (
                                    <MuxPlayer
                                        playbackId={selectedVideo.mux_playback_id}
                                        tokens={muxPlaybackToken ? { playback: muxPlaybackToken } : undefined}
                                        streamType="on-demand"
                                        accentColor="#2E7D32"
                                        metadata={{
                                            video_id: selectedVideo.id,
                                            video_title: selectedVideo.title,
                                        }}
                                        className="w-full h-full object-contain"
                                        // @ts-ignore
                                        controls
                                    />
                                )}
                            </div>
                        )}

                        {isEditing ? (
                            /* EDIT MODE (Existing Form) */
                            <div className="space-y-6">
                                {/* AI Transcription Action */}
                                <div className="bg-surface-green border border-border rounded-lg p-4">
                                    <div className="flex items-center justify-between gap-4">
                                        <div className="flex-1 min-w-0">
                                            <h4 className="text-sm font-medium text-neon-blue mb-1">Generación de Texto</h4>
                                            <p className="text-xs text-foreground-muted">
                                                Analiza el audio del video para habilitar las funciones de IA.
                                                {hasTranscription && !generatingTranscription && (
                                                    <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-surface-green text-primary uppercase tracking-wide border border-border">
                                                        <Check className="h-3 w-3 mr-1" />
                                                        Transcripción Lista
                                                    </span>
                                                )}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleGenerateTranscription}
                                            disabled={generatingTranscription}
                                            className="shrink-0 bg-surface-green hover:bg-surface-green-strong text-primary border border-border rounded-lg py-2 px-4 flex items-center gap-2 text-sm font-medium transition-all disabled:opacity-70"
                                        >
                                            {generatingTranscription ? (
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                            ) : (
                                                <BrainCircuit className="h-4 w-4" />
                                            )}
                                            {formData.transcription ? "Regenerar Análisis" : "Analizar Video"}
                                        </button>
                                    </div>
                                    {generatingTranscription && (
                                        <div className="mt-4 space-y-2">
                                            <div className="h-2 w-full rounded-full bg-border overflow-hidden">
                                                <motion.div
                                                    className="h-full bg-neon-blue rounded-full"
                                                    initial={{ x: "-100%" }}
                                                    animate={{ x: "200%" }}
                                                    transition={{
                                                        duration: 1.8,
                                                        repeat: Infinity,
                                                        ease: "easeInOut",
                                                    }}
                                                    style={{ width: "40%" }}
                                                />
                                            </div>
                                            <p className="text-xs text-foreground-muted animate-pulse">
                                                Transcribiendo audio… Puede tardar varios minutos en videos largos. No cierres esta página.
                                            </p>
                                        </div>
                                    )}
                                </div>

                                {/* Metadata Fields with AI */}
                                <div className="grid gap-6 pt-2">
                                    {/* TITLE */}
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <Label>Título</Label>
                                            {hasTranscription && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleGenerateField("title")}
                                                    disabled={!!generatingField}
                                                    className="text-xs text-primary hover:text-primary-hover flex items-center gap-1 disabled:opacity-50 font-medium"
                                                >
                                                    {generatingField === "title" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                                                    Mejorar con IA
                                                </button>
                                            )}
                                        </div>
                                        <Input
                                            value={formData.title}
                                            onChange={(e) => handleChange("title", e.target.value)}
                                        />
                                    </div>

                                    {/* DESCRIPTION */}
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <Label>Descripción</Label>
                                            {hasTranscription && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleGenerateField("description")}
                                                    disabled={!!generatingField}
                                                    className="text-xs text-primary hover:text-primary-hover flex items-center gap-1 disabled:opacity-50 font-medium"
                                                >
                                                    {generatingField === "description" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                                                    Mejorar con IA
                                                </button>
                                            )}
                                        </div>
                                        <Textarea
                                            value={formData.description}
                                            onChange={(e) => handleChange("description", e.target.value)}
                                            className="min-h-[120px]"
                                            placeholder="Descripción original del video..."
                                        />
                                    </div>

                                    {/* TRANSCRIPCIÓN */}
                                    <div className="space-y-2">
                                        <Label>Transcripción</Label>
                                        <Textarea
                                            value={formData.transcription}
                                            onChange={(e) => handleChange("transcription", e.target.value)}
                                            className="min-h-[180px] font-mono text-xs whitespace-pre-wrap"
                                            placeholder="La transcripción aparecerá aquí después de analizar el video..."
                                            readOnly={generatingTranscription}
                                        />
                                        {!formData.transcription && !generatingTranscription && (
                                            <p className="text-xs text-foreground-muted">
                                                Pulsa &quot;Analizar Video&quot; para generar la transcripción del audio.
                                            </p>
                                        )}
                                    </div>

                                    {/* RESUMEN (Markdown) */}
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <Label>Resumen (Markdown)</Label>
                                            {hasTranscription && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleGenerateField("resumen")}
                                                    disabled={!!generatingField}
                                                    className="text-xs text-primary hover:text-primary-hover flex items-center gap-1 disabled:opacity-50 font-medium"
                                                >
                                                    {generatingField === "resumen" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                                                    Generar Resumen
                                                </button>
                                            )}
                                        </div>
                                        <Textarea
                                            value={formData.resumen}
                                            onChange={(e) => handleChange("resumen", e.target.value)}
                                            className="min-h-[150px] font-mono text-xs"
                                            placeholder="Resumen generado por IA a partir de la transcripción..."
                                        />
                                    </div>

                                    {/* PREGUNTAS Y RESPUESTAS */}
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <Label>Preguntas y Respuestas</Label>
                                            {hasTranscription && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleGenerateField("questions_answers")}
                                                    disabled={!!generatingField}
                                                    className="text-xs text-primary hover:text-primary-hover flex items-center gap-1 disabled:opacity-50 font-medium"
                                                >
                                                    {generatingField === "questions_answers" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                                                    Generar P&R
                                                </button>
                                            )}
                                        </div>
                                        <Textarea
                                            value={formData.questions_answers}
                                            onChange={(e) => handleChange("questions_answers", e.target.value)}
                                            className="min-h-[150px] font-mono text-xs"
                                            placeholder="Preguntas y respuestas extraídas por IA..."
                                        />
                                    </div>

                                    {/* Scheduling Section */}
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-border">
                                        <div className="space-y-2">
                                            <Label className="flex items-center gap-2"><Calendar className="h-3 w-3" /> Fecha</Label>
                                            <Input
                                                type="date"
                                                value={formData.live_date_date}
                                                onChange={(e) => handleChange("live_date_date", e.target.value)}
                                                className="[color-scheme:dark]"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="flex items-center gap-2"><Clock className="h-3 w-3" /> Hora</Label>
                                            <Input
                                                type="time"
                                                value={formData.live_date_time}
                                                onChange={(e) => handleChange("live_date_time", e.target.value)}
                                                className="[color-scheme:dark]"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="flex items-center gap-2"><Timer className="h-3 w-3" /> Duración (min)</Label>
                                            <Input
                                                type="number"
                                                value={formData.duration_minutes}
                                                onChange={(e) => handleChange("duration_minutes", e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Action Bar */}
                                <div className="flex justify-end pt-4 gap-4">
                                    <Button
                                        variant="outline"
                                        onClick={toggleEditMode}
                                        disabled={loading}
                                        className="border-border"
                                    >
                                        Cancelar
                                    </Button>
                                    <Button
                                        onClick={handleSaveChanges}
                                        disabled={savingChanges}
                                        variant="outline"
                                        className="min-w-[140px]"
                                    >
                                        {savingChanges ? (
                                            <>
                                                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                                Guardando...
                                            </>
                                        ) : changesSaved ? (
                                            <>
                                                <Check className="h-4 w-4 mr-2" />
                                                Guardado
                                            </>
                                        ) : (
                                            <>
                                                <Save className="h-4 w-4 mr-2" />
                                                Guardar Cambios
                                            </>
                                        )}
                                    </Button>

                                    {/* Download Button replaced duplicate Save button */}
                                    <div className="min-w-[140px] flex justify-center">
                                        <DownloadButton
                                            videoId={selectedVideo ? selectedVideo.id : ""}
                                            disabled={!selectedVideo || !selectedVideo.id}
                                            className="w-full"
                                        />
                                    </div>
                                </div>
                            </div>
                        ) : (
                            /* VIEW MODE */
                            <div className="space-y-8">
                                <section className="space-y-4">
                                    <div>
                                        <h3 className="text-sm font-medium text-foreground-muted mb-1">Descripción</h3>
                                        <div className="p-4 rounded-lg bg-card border border-border text-sm leading-relaxed">
                                            {selectedVideo.description || <span className="text-foreground-muted italic">Sin descripción</span>}
                                        </div>
                                    </div>

                                    <div>
                                        <h3 className="text-sm font-medium text-foreground-muted mb-1">Resumen (Markdown)</h3>
                                        <div className="p-4 rounded-lg bg-card border border-border text-sm leading-relaxed max-h-[400px] overflow-y-auto custom-scrollbar">
                                            {selectedVideo.resumen ? (
                                                <ReactMarkdown
                                                    remarkPlugins={[remarkGfm]}
                                                    components={{
                                                        h1: ({ children }) => <h3 className="text-lg font-bold text-neon-blue mt-4 mb-2 first:mt-0">{children}</h3>,
                                                        h2: ({ children }) => <h4 className="text-base font-semibold text-neon-blue mt-4 mb-2">{children}</h4>,
                                                        h3: ({ children }) => <h5 className="text-sm font-medium text-neon-blue mt-3 mb-1">{children}</h5>,
                                                        p: ({ children }) => <p className="text-foreground-muted mb-3 leading-relaxed last:mb-0">{children}</p>,
                                                        ul: ({ children }) => <ul className="list-disc pl-5 mb-3 space-y-1 text-foreground-muted">{children}</ul>,
                                                        ol: ({ children }) => <ol className="list-decimal pl-5 mb-3 space-y-1 text-foreground-muted">{children}</ol>,
                                                        li: ({ children }) => <li className="pl-1">{children}</li>,
                                                        strong: ({ children }) => <span className="font-semibold text-foreground">{children}</span>,
                                                    }}
                                                >
                                                    {selectedVideo.resumen}
                                                </ReactMarkdown>
                                            ) : (
                                                <span className="text-foreground-muted italic">Sin resumen generado</span>
                                            )}
                                        </div>
                                    </div>

                                    <div>
                                        <h3 className="text-sm font-medium text-foreground-muted mb-1">Preguntas y Respuestas</h3>
                                        <div className="p-4 rounded-lg bg-card border border-border text-sm leading-relaxed max-h-[400px] overflow-y-auto custom-scrollbar">
                                            {selectedVideo.questions_answers ? (
                                                <ReactMarkdown
                                                    remarkPlugins={[remarkGfm]}
                                                    components={{
                                                        h1: ({ children }) => <h3 className="text-lg font-bold text-neon-blue mt-4 mb-2 first:mt-0">{children}</h3>,
                                                        h2: ({ children }) => <h4 className="text-base font-semibold text-neon-blue mt-4 mb-2">{children}</h4>,
                                                        h3: ({ children }) => <h5 className="text-sm font-medium text-neon-blue mt-3 mb-1">{children}</h5>,
                                                        p: ({ children }) => <p className="text-foreground-muted mb-3 leading-relaxed last:mb-0">{children}</p>,
                                                        ul: ({ children }) => <ul className="list-disc pl-5 mb-3 space-y-1 text-foreground-muted">{children}</ul>,
                                                        ol: ({ children }) => <ol className="list-decimal pl-5 mb-3 space-y-1 text-foreground-muted">{children}</ol>,
                                                        li: ({ children }) => <li className="pl-1">{children}</li>,
                                                        strong: ({ children }) => <span className="font-semibold text-foreground">{children}</span>,
                                                    }}
                                                >
                                                    {selectedVideo.questions_answers}
                                                </ReactMarkdown>
                                            ) : (
                                                <span className="text-foreground-muted italic">Sin preguntas y respuestas generadas</span>
                                            )}
                                        </div>
                                    </div>

                                    <div>
                                        <h3 className="text-sm font-medium text-foreground-muted mb-1">Transcripción</h3>
                                        <div className="p-4 rounded-lg bg-card border border-border text-xs leading-relaxed font-mono whitespace-pre-wrap h-64 overflow-y-auto custom-scrollbar">
                                            {selectedVideo.transcription || <span className="text-foreground-muted italic">Sin transcripción disponible</span>}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-3 gap-4 p-4 rounded-lg bg-card border border-border">
                                        <div>
                                            <span className="text-xs text-foreground-muted block mb-1">Fecha Programada</span>
                                            <span className="text-sm font-medium">
                                                {selectedVideo.live_date
                                                    ? new Date(selectedVideo.live_date).toLocaleString()
                                                    : <span className="text-foreground-muted italic">No definida</span>}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-xs text-foreground-muted block mb-1">Duración</span>
                                            <span className="text-sm font-medium">
                                                {selectedVideo.duration_minutes
                                                    ? `${selectedVideo.duration_minutes} min`
                                                    : <span className="text-foreground-muted italic">--</span>}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-xs text-foreground-muted block mb-1">Estado IA</span>
                                            <span className="text-sm font-medium">
                                                {selectedVideo.transcription ? "Completado" : "Pendiente"}
                                            </span>
                                        </div>
                                    </div>
                                </section>

                                <div className="flex justify-end gap-3 pt-6 border-t border-border">
                                    {/* Action Buttons in View Mode */}
                                    {selectedVideo.url && (
                                        <Button variant="outline" asChild>
                                            <a href={selectedVideo.url} download target="_blank" rel="noopener noreferrer">
                                                <Download className="h-4 w-4 mr-2" />
                                                Descargar
                                            </a>
                                        </Button>
                                    )}
                                    <Button onClick={toggleEditMode} className="bg-neon-blue hover:bg-neon-blue/90 text-black">
                                        <Edit className="h-4 w-4 mr-2" />
                                        Editar Contenido
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                )
                }
            </Modal >

            {/* Video Player Only Modal */}
            < Modal
                isOpen={isVideoPlayerOpen}
                onClose={handleCloseModal}
                title={selectedVideo?.title || "Reproductor"}
                className="w-auto max-w-none h-auto bg-background-secondary border-border p-1 !max-h-[95vh] flex flex-col"
            >
                {selectedVideo && selectedVideo.mux_playback_id && (
                    <div className="relative flex items-center justify-center p-0 overflow-hidden rounded-lg bg-black/5" style={{ height: '80vh', aspectRatio: 'auto' }}>
                        {muxTokenLoading ? (
                            <div className="w-full h-full flex items-center justify-center min-w-[300px]">
                                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                            </div>
                        ) : (
                            <MuxPlayer
                                playbackId={selectedVideo.mux_playback_id}
                                tokens={muxPlaybackToken ? { playback: muxPlaybackToken } : undefined}
                                streamType="on-demand"
                                accentColor="#2E7D32"
                                autoPlay
                                metadata={{
                                    video_id: selectedVideo.id,
                                    video_title: selectedVideo.title,
                                }}
                                className="w-full h-full object-contain"
                                style={{ maxHeight: '100%', maxWidth: '100%' }}
                                // @ts-ignore
                                controls
                            />
                        )}
                    </div>
                )}
            </Modal >



            {/* Subir nuevo en vivo — Modal con pestañas */}
            <Modal
                isOpen={isNewLiveModalOpen}
                onClose={handleCloseNewLiveModal}
                title="Subir nuevo en vivo"
                className="max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
            >
                <Tabs value={newLiveTab} onValueChange={(v: string) => setNewLiveTab(v as "select" | "process")} className="flex-1 flex flex-col min-h-0">
                    <TabsList className="w-full grid grid-cols-2 mb-4 shrink-0 bg-surface-green border border-border">
                        <TabsTrigger value="select" className="data-[state=active]:bg-card data-[state=active]:border-b-2 data-[state=active]:border-primary">
                            Seleccionar video (Mux)
                        </TabsTrigger>
                        <TabsTrigger value="process" className="data-[state=active]:bg-card data-[state=active]:border-b-2 data-[state=active]:border-primary" disabled={!newLiveSelectedVideo}>
                            Procesar y publicar
                        </TabsTrigger>
                    </TabsList>
                    <TabsContent value="select" className="flex-1 mt-0 overflow-y-auto custom-scrollbar min-h-0">
                        <p className="text-sm text-foreground-muted mb-4">Videos obtenidos directamente de Mux (sin duplicados; thumbnails con URL firmada si aplica).</p>
                        {muxAssetsLoading && (
                            <div className="flex items-center justify-center py-12 gap-2 text-foreground-muted">
                                <Loader2 className="h-6 w-6 animate-spin" />
                                <span>Cargando videos desde Mux…</span>
                            </div>
                        )}
                        {muxAssetsError && (
                            <div className="py-6 px-4 rounded-lg bg-red-500/10 border border-red-500/30 text-red-700 text-sm">
                                {muxAssetsError}
                            </div>
                        )}
                        {!muxAssetsLoading && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                                {muxAssets.map((video) => (
                                    <Card
                                        key={video.id}
                                        className="overflow-hidden border border-border bg-card hover:border-primary transition-all cursor-pointer"
                                        onClick={() => handleNewLiveSelectVideo(video)}
                                    >
                                        <VideoThumbnailWithSigned
                                            playbackId={video.mux_playback_id}
                                            alt={video.title}
                                        />
                                        <CardContent className="p-3">
                                            <h3 className="font-medium text-sm text-foreground line-clamp-2">{video.title}</h3>
                                            <p className="text-xs text-foreground-muted mt-1">
                                                {formatMuxDate(video.created_at)}
                                            </p>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        )}
                        {!muxAssetsLoading && !muxAssetsError && muxAssets.length === 0 && (
                            <div className="py-12 text-center border border-dashed border-border rounded-xl bg-background-secondary">
                                <p className="text-foreground-muted text-sm">No hay videos listos en Mux.</p>
                            </div>
                        )}
                    </TabsContent>
                    <TabsContent value="process" className="flex-1 mt-0 overflow-y-auto custom-scrollbar min-h-0 pr-2">
                        {newLiveSelectedVideo && (
                            <div className="space-y-6">
                                <div className="flex items-center gap-4 p-4 rounded-lg bg-surface-green border border-border">
                                    <div className="w-24 shrink-0 rounded border border-border overflow-hidden bg-black/30">
                                        <VideoThumbnailWithSigned
                                            playbackId={newLiveSelectedVideo.mux_playback_id ?? null}
                                            alt={newLiveSelectedVideo.title}
                                        />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium text-foreground">Video seleccionado</p>
                                        <p className="text-xs text-foreground-muted truncate">{newLiveSelectedVideo.title}</p>
                                    </div>
                                    <Button variant="outline" size="sm" onClick={() => setNewLiveTab("select")} className="shrink-0">
                                        Cambiar video
                                    </Button>
                                </div>

                                <div className="bg-surface-green border border-border rounded-lg p-4">
                                    <div className="flex items-center justify-between gap-4 flex-wrap">
                                        <div>
                                            <h4 className="text-sm font-medium text-neon-blue mb-1">Procesar video</h4>
                                            <p className="text-xs text-foreground-muted">
                                                Descarga el video en temporal, transcribe el audio y propone título, descripción y resumen en Markdown con un LLM.
                                            </p>
                                        </div>
                                        <Button
                                            onClick={handleNewLiveProcessVideo}
                                            disabled={newLiveGeneratingTranscription}
                                            className="bg-surface-green hover:bg-surface-green-strong text-primary border border-border gap-2"
                                        >
                                            {newLiveGeneratingTranscription ? (
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                            ) : (
                                                <Wand2 className="h-4 w-4" />
                                            )}
                                            {newLiveGeneratingTranscription ? "Procesando…" : "Procesar video"}
                                        </Button>
                                    </div>
                                    {newLiveGeneratingTranscription && (
                                        <p className="text-xs text-amber-700 dark:text-amber-400 mt-2">
                                            Videos largos (p. ej. 1 h) pueden tardar más de una hora en transcribirse. No cierres esta página.
                                        </p>
                                    )}
                                </div>

                                <div className="grid gap-4">
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <Label>Título</Label>
                                            {newLiveFormData.transcription.length > 50 && (
                                                <button type="button" onClick={() => handleNewLiveGenerateField("title")} disabled={!!newLiveGeneratingField} className="text-xs text-primary hover:underline flex items-center gap-1">
                                                    {newLiveGeneratingField === "title" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                                                    Mejorar con IA
                                                </button>
                                            )}
                                        </div>
                                        <Input value={newLiveFormData.title} onChange={(e) => handleNewLiveFormChange("title", e.target.value)} placeholder="Título del en vivo" />
                                    </div>
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <Label>Descripción</Label>
                                            {newLiveFormData.transcription.length > 50 && (
                                                <button type="button" onClick={() => handleNewLiveGenerateField("description")} disabled={!!newLiveGeneratingField} className="text-xs text-primary hover:underline flex items-center gap-1">
                                                    {newLiveGeneratingField === "description" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                                                    Mejorar con IA
                                                </button>
                                            )}
                                        </div>
                                        <Textarea value={newLiveFormData.description} onChange={(e) => handleNewLiveFormChange("description", e.target.value)} className="min-h-[100px]" placeholder="Descripción del en vivo" />
                                    </div>
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <Label>Resumen (Markdown)</Label>
                                            {newLiveFormData.transcription.length > 50 && (
                                                <button type="button" onClick={() => handleNewLiveGenerateField("resumen")} disabled={!!newLiveGeneratingField} className="text-xs text-primary hover:underline flex items-center gap-1">
                                                    {newLiveGeneratingField === "resumen" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                                                    Generar resumen
                                                </button>
                                            )}
                                        </div>
                                        <Textarea value={newLiveFormData.resumen} onChange={(e) => handleNewLiveFormChange("resumen", e.target.value)} className="min-h-[120px] font-mono text-xs" placeholder="Resumen del en vivo" />
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-border">
                                        <div className="space-y-2">
                                            <Label className="flex items-center gap-2"><Calendar className="h-3 w-3" /> Fecha</Label>
                                            <Input type="date" value={newLiveFormData.live_date_date} onChange={(e) => handleNewLiveFormChange("live_date_date", e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="flex items-center gap-2"><Clock className="h-3 w-3" /> Hora</Label>
                                            <Input type="time" value={newLiveFormData.live_date_time} onChange={(e) => handleNewLiveFormChange("live_date_time", e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="flex items-center gap-2"><Timer className="h-3 w-3" /> Duración (min)</Label>
                                            <Input type="number" value={newLiveFormData.duration_minutes} onChange={(e) => handleNewLiveFormChange("duration_minutes", e.target.value)} placeholder="0" />
                                        </div>
                                    </div>
                                </div>

                                <div className="flex justify-end gap-3 pt-4 border-t border-border">
                                    <Button variant="outline" onClick={handleCloseNewLiveModal} disabled={newLiveLoading}>
                                        Cancelar
                                    </Button>
                                    <Button
                                        onClick={handleNewLiveSubmit}
                                        disabled={newLiveLoading || !newLiveFormData.title.trim()}
                                        className="bg-primary hover:bg-primary-hover text-white gap-2"
                                    >
                                        {newLiveLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                                        Subir nuevo en vivo
                                    </Button>
                                </div>
                            </div>
                        )}
                    </TabsContent>
                </Tabs>
            </Modal>

            {/* Confirmation Modal */}
            <Modal
                isOpen={confirmAction.isOpen}
                onClose={() => setConfirmAction({ ...confirmAction, isOpen: false })}
                title={confirmAction.type === "publish" ? "Publicar Video" : "Quitar Publicación"}
                className="max-w-md"
            >
                <div className="space-y-4">
                    <p className="text-foreground-muted">
                        {confirmAction.type === "publish"
                            ? "¿Estás seguro de que deseas publicar este video? Aparecerá en la sección de 'Publicados'."
                            : "¿Estás seguro de que deseas quitar esta publicación? Se eliminará de la lista de 'Publicados'."
                        }
                    </p>
                    <div className="p-4 bg-card border border-border rounded-lg">
                        <p className="font-medium text-foreground">{confirmAction.video?.title || "Sin título"}</p>
                    </div>
                    <div className="flex justify-end gap-3 pt-4">
                        <Button
                            variant="ghost"
                            onClick={() => setConfirmAction({ ...confirmAction, isOpen: false })}
                            disabled={loading}
                        >
                            Cancelar
                        </Button>
                        <Button
                            onClick={handleConfirmAction}
                            className={confirmAction.type === "publish" ? "bg-green-500 hover:bg-green-600 text-white" : "bg-red-500 hover:bg-red-600 text-white"}
                            disabled={loading}
                        >
                            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                            {confirmAction.type === "publish" ? "Confirmar Publicación" : "Eliminar Publicación"}
                        </Button>
                    </div>
                </div>
            </Modal>
        </div >
    );
}
