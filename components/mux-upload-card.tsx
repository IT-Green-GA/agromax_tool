"use client";

import { useState, useRef } from "react";
import { Plus, UploadCloud, Loader2, CheckCircle2, AlertCircle, X, FolderTree } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Modal } from "@/components/ui/modal";
import * as UpChunk from "@mux/upchunk";
import { getMuxUploadUrl } from "@/app/actions/mux-actions";

interface MuxUploadCardProps {
    communityId: string;
    courseId: string;
    moduleId: string;
    /** Nombres para mostrar la ruta en el modal */
    communityName?: string;
    courseTitle?: string;
    moduleTitle?: string;
    /** Llamado tras subir correctamente a producción */
    onUploadSuccess?: () => void;
}

export function MuxUploadCard({
    communityId,
    courseId,
    moduleId,
    communityName = "",
    courseTitle = "",
    moduleTitle = "",
    onUploadSuccess,
}: MuxUploadCardProps) {
    const [status, setStatus] = useState<"idle" | "uploading" | "processing" | "review" | "saving" | "completed">("idle");
    const [file, setFile] = useState<File | null>(null);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [processingStep, setProcessingStep] = useState("");
    const [error, setError] = useState<string | null>(null);

    // Data to save
    const [formData, setFormData] = useState({
        asset_id: "",
        playback_id: "",
        filename: "",
        duration: 0,
        title: "",
        description: "",
        summary: "",
        transcription: "",
        video_created_at: new Date().toISOString(),
    });

    const muxUploadRef = useRef<any>(null);

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const selectedFile = e.target.files[0];
            setFile(selectedFile);
            setFormData(prev => ({
                ...prev,
                filename: selectedFile.name,
                title: selectedFile.name.replace(/\.[^/.]+$/, ""),
                video_created_at: new Date(selectedFile.lastModified).toISOString(),
            }));
            startUpload(selectedFile);
        }
    };

    const startUpload = async (fileToUpload: File) => {
        setStatus("uploading");
        setError(null);
        setUploadProgress(0);

        try {
            const { url, id: uploadId } = await getMuxUploadUrl();

            const upload = UpChunk.createUpload({
                endpoint: url,
                file: fileToUpload,
                chunkSize: 5120,
            });

            muxUploadRef.current = upload;

            upload.on("progress", (detail) => {
                setUploadProgress(Math.floor(detail.detail));
            });

            upload.on("success", () => {
                setUploadProgress(100);
                startProcessing(uploadId, fileToUpload.name);
            });

            upload.on("error", (detail) => {
                setError(`Error en subida: ${detail.detail.message}`);
                setStatus("idle");
            });

        } catch (err) {
            setError(err instanceof Error ? err.message : "Error iniciando subida");
            setStatus("idle");
        }
    };

    const startProcessing = async (uploadId: string, filename: string) => {
        setStatus("processing");
        setProcessingStep("Iniciando procesamiento IA...");
        setError(null);

        try {
            const response = await fetch("/api/trigger-workflow", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ uploadId, filename }),
            });

            if (!response.body) throw new Error("No response body");

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let workflowCompleted = false;
            let lastErrorLine: string | null = null;

            while (true) {
                const { value, done } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value);
                const lines = chunk.split("\n").filter((line) => line.trim() !== "");

                for (const line of lines) {
                    if (line.startsWith("STEP:")) {
                        const step = parseInt(line.split(":")[1], 10);
                        if (step === 1) setProcessingStep("Verificando video en Mux...");
                        if (step === 2) setProcessingStep("Transcribiendo audio...");
                        if (step === 3) setProcessingStep("Generando resumen y título...");
                        if (step === 4) {
                            setProcessingStep("Finalizando...");
                            workflowCompleted = true;
                        }
                    } else if (line.startsWith("ERROR:")) {
                        lastErrorLine = line.substring(6).trim();
                        console.error("Workflow Error:", lastErrorLine);
                    } else if (line.startsWith("RESULT:")) {
                        try {
                            const resultData = JSON.parse(line.substring(7));
                            setFormData(prev => ({
                                ...prev,
                                asset_id: resultData.asset_id || prev.asset_id,
                                playback_id: resultData.playback_id || prev.playback_id,
                                title: resultData.title || prev.title,
                                description: resultData.description || '',
                                summary: resultData.resumen || '',
                                transcription: resultData.transcription || '',
                                duration: resultData.duration ?? prev.duration,
                            }));
                        } catch (e) { console.error('Error parsing RESULT', e); }
                    }
                }
            }

            if (lastErrorLine) {
                setError(lastErrorLine);
                setStatus("review");
                return;
            }

            if (!workflowCompleted) {
                setProcessingStep("Procesamiento en curso (videos largos tardan más)");
                setError(
                    "La conexión terminó antes de que acabara el proceso. En videos largos la transcripción puede tardar muchos minutos."
                );
                setStatus("review");
                return;
            }

            setStatus("review");
        } catch (err) {
            console.error("Processing error:", err);
            setError(
                err instanceof Error ? err.message : "Error en procesamiento."
            );
            setStatus("review");
        }
    };

    const handleSave = async () => {
        setStatus("saving");
        setError(null);
        try {
            const res = await fetch("/api/production-lessons/insert", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    module_id: moduleId,
                    title: formData.title.trim(),
                    description: formData.description.trim() || null,
                    transcription: formData.transcription || null,
                    duration_minutes: formData.duration || null,
                    mux_asset_id: formData.asset_id.trim(),
                    mux_playback_id: formData.playback_id.trim(),
                }),
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Error al subir a Agromax");

            setStatus("completed");
            onUploadSuccess?.();
            setTimeout(() => resetForm(), 2000);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Error al subir a Agromax");
            setStatus("review");
        }
    };

    const handleCloseDetailsModal = () => {
        if (status !== "saving") {
            resetForm();
        }
    };

    const resetForm = () => {
        setStatus("idle");
        setFile(null);
        setUploadProgress(0);
        setFormData({
            asset_id: "",
            playback_id: "",
            filename: "",
            duration: 0,
            title: "",
            description: "",
            summary: "",
            transcription: "",
            video_created_at: new Date().toISOString(),
        });
    };

    const showDetailsModal = status === "review" || status === "saving";

    if (status === "idle" || status === "completed" || status === "review" || status === "saving") {
        return (
            <>
                <Card className="bg-surface-green border-2 border-dashed border-border hover:border-primary hover:bg-surface-green-strong transition-colors h-full min-h-[220px] flex items-center justify-center cursor-pointer group relative overflow-hidden">
                    <input
                        type="file"
                        accept="video/mp4"
                        onChange={handleFileSelect}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                        disabled={status === "completed" || status === "saving"}
                    />
                    <div className="flex flex-col items-center gap-3 text-foreground group-hover:text-primary transition-colors">
                        {status === "completed" ? (
                            <>
                                <CheckCircle2 className="h-12 w-12 text-primary" />
                                <p className="font-semibold text-primary">¡Subido a Agromax!</p>
                            </>
                        ) : (
                            <>
                                <div className="p-4 rounded-full bg-card border border-border group-hover:bg-surface-green-strong group-hover:border-primary transition-colors">
                                    <Plus className="h-8 w-8 text-primary" />
                                </div>
                                <p className="font-semibold text-foreground">Añadir Video</p>
                            </>
                        )}
                    </div>
                </Card>

                <Modal
                    isOpen={showDetailsModal}
                    onClose={handleCloseDetailsModal}
                    title="Detalles del Video"
                    className="max-w-xl w-[calc(100vw-2rem)] h-[85vh] flex flex-col overflow-hidden"
                >
                    <div className="flex flex-col gap-4 flex-1 min-h-0 overflow-hidden">
                        {(communityName || courseTitle || moduleTitle) && (
                            <div className="shrink-0 flex items-center gap-2 p-3 rounded-lg bg-background-secondary border border-border">
                                <FolderTree className="h-4 w-4 text-neon-blue shrink-0" />
                                <div className="min-w-0">
                                    <p className="text-[10px] text-foreground-muted uppercase tracking-wide mb-0.5">Se agregará a</p>
                                    <p className="text-sm text-foreground break-words">
                                        <span className="text-foreground-muted">{communityName || "—"}</span>
                                        <span className="text-foreground-muted mx-1.5">→</span>
                                        <span className="text-foreground-muted">{courseTitle || "—"}</span>
                                        <span className="text-foreground-muted mx-1.5">→</span>
                                        <span className="text-neon-blue/90 font-medium">{moduleTitle || "—"}</span>
                                    </p>
                                </div>
                            </div>
                        )}
                        {error && (
                            <div className="shrink-0 p-3 bg-red-900/20 border border-red-900/50 rounded text-xs text-red-200 flex items-start gap-2">
                                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                                <p>{error}</p>
                            </div>
                        )}
                        <div className="grid grid-cols-2 gap-4 shrink-0">
                            <div className="space-y-1">
                                <Label className="text-xs text-foreground-muted">Playback ID</Label>
                                <Input
                                    value={formData.playback_id}
                                    readOnly
                                    className="bg-background-secondary border-border h-9 text-xs font-mono cursor-default"
                                    placeholder="Esperando..."
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs text-foreground-muted">Asset ID</Label>
                                <Input
                                    value={formData.asset_id}
                                    readOnly
                                    className="bg-background-secondary border-border h-9 text-xs font-mono cursor-default"
                                    placeholder="Esperando..."
                                />
                            </div>
                        </div>

                        <div className="space-y-1 shrink-0">
                            <Label className="text-xs text-foreground-muted">Título</Label>
                            <Input
                                value={formData.title}
                                onChange={e => setFormData({ ...formData, title: e.target.value })}
                                className="bg-background-secondary border-border h-9 text-sm"
                            />
                        </div>

                        <div className="flex-1 min-h-0 flex flex-col gap-1 overflow-hidden">
                            <Label className="text-xs text-foreground-muted shrink-0">Descripción</Label>
                            <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                                <Textarea
                                    value={formData.description}
                                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                                    className="bg-background-secondary border-border text-sm resize-none w-full h-full min-h-0"
                                    placeholder="Descripción breve del video..."
                                />
                            </div>
                        </div>

                        <div className="shrink-0 border-t border-border pt-3 mt-0">
                            <div className="flex justify-between text-xs text-foreground-muted mb-3">
                                <span>Archivo: {formData.filename}</span>
                                <span>{new Date(formData.video_created_at).toLocaleDateString()}</span>
                            </div>

                            <Button
                                onClick={handleSave}
                                disabled={status === "saving"}
                                className="w-full bg-neon-blue hover:bg-neon-blue/80 text-black font-medium"
                            >
                                {status === "saving" ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Subiendo a Agromax...
                                    </>
                                ) : "Subir a Agromax"}
                            </Button>
                        </div>
                    </div>
                </Modal>
            </>
        );
    }

    return (
        <Card className="bg-card border border-border overflow-hidden col-span-full md:col-span-1 lg:col-span-2 xl:col-span-1 min-h-[300px]">
            <CardContent className="p-6 h-full flex flex-col">
                <div className="flex justify-between items-start mb-4">
                    <h3 className="font-medium text-white flex items-center gap-2">
                        {status === "uploading" && <UploadCloud className="h-4 w-4 text-neon-blue" />}
                        {status === "processing" && <Loader2 className="h-4 w-4 text-neon-blue animate-spin" />}
                        {status === "uploading" ? "Subiendo Video..." : "Procesando IA..."}
                    </h3>
                    <Button variant="ghost" size="icon" onClick={resetForm} className="h-6 w-6 text-foreground-muted hover:text-foreground">
                        <X className="h-4 w-4" />
                    </Button>
                </div>

                {error && (
                    <div className="mb-4 p-3 bg-red-900/20 border border-red-900/50 rounded text-xs text-red-200 flex items-start gap-2">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <p>{error}</p>
                    </div>
                )}

                <div className="flex-1 flex flex-col justify-center items-center text-center gap-4">
                    {status === "uploading" ? (
                        <div className="w-full space-y-2">
                            <div className="h-2 w-full bg-border rounded-full overflow-hidden">
                                <div className="h-full bg-neon-blue transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
                            </div>
                            <p className="text-xs text-foreground-muted">{uploadProgress}% Completado</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <div className="relative h-12 w-12 mx-auto">
                                <div className="absolute inset-0 rounded-full border-2 border-border"></div>
                                <div className="absolute inset-0 rounded-full border-2 border-t-neon-blue animate-spin"></div>
                            </div>
                            <p className="text-sm text-[#ccc] animate-pulse">{processingStep}</p>
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
