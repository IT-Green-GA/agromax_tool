"use client";

import { useState, useEffect } from "react";
import {
    Save,
    X,
    RefreshCw,
    CheckCircle2,
    AlertCircle,
    Loader2,
    Sparkles,
    Trash2,
    Plus,
    ListChecks,
    ToggleLeft,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import type { GeneratedQuiz, GeneratedQuizQuestion, GeneratedQuizOption } from "@/lib/types/quiz";

// ─── Props ────────────────────────────────────────────────────────────────────

interface GeneratedQuizModalProps {
    isOpen: boolean;
    quiz: GeneratedQuiz | null;
    saving: boolean;
    onSave: (editedQuiz: GeneratedQuiz) => void;
    onRegenerate: () => void;
    onClose: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function typeLabel(type: GeneratedQuizQuestion["question_type"]): string {
    switch (type) {
        case "multiple_choice": return "Opcion multiple";
        case "true_false": return "Verdadero/Falso";
    }
}

// ─── Component ────────────────────────────────────────────────────────────────

export function GeneratedQuizModal({
    isOpen,
    quiz,
    saving,
    onSave,
    onRegenerate,
    onClose,
}: GeneratedQuizModalProps) {
    const [edited, setEdited] = useState<GeneratedQuiz | null>(null);
    const [confirmDeleteIdx, setConfirmDeleteIdx] = useState<number | null>(null);

    // ── Add question state ─────────────────────────────────────────────────────
    const [showAddQuestion, setShowAddQuestion] = useState(false);
    const [newQuestionType, setNewQuestionType] = useState<"multiple_choice" | "true_false" | null>(null);
    const [newQuestionText, setNewQuestionText] = useState("");
    const [newQuestionPoints, setNewQuestionPoints] = useState(1);
    const [newQuestionOptions, setNewQuestionOptions] = useState<
        Array<{ option_text: string; is_correct: boolean; explanation: string }>
    >([]);
    const [addQuestionError, setAddQuestionError] = useState<string | null>(null);

    // Sync edited state when quiz prop changes
    useEffect(() => {
        if (quiz) {
            setEdited(structuredClone(quiz));
            setConfirmDeleteIdx(null);
            resetAddQuestion();
        }
    }, [quiz]);

    // Reset when modal closes
    useEffect(() => {
        if (!isOpen) {
            setEdited(null);
            setConfirmDeleteIdx(null);
            resetAddQuestion();
        }
    }, [isOpen]);

    // ── Add question helpers ──────────────────────────────────────────────────

    const resetAddQuestion = () => {
        setShowAddQuestion(false);
        setNewQuestionType(null);
        setNewQuestionText("");
        setNewQuestionPoints(1);
        setNewQuestionOptions([]);
        setAddQuestionError(null);
    };

    const initQuestionForm = (type: "multiple_choice" | "true_false") => {
        setNewQuestionType(type);
        setNewQuestionText("");
        setAddQuestionError(null);
        if (type === "multiple_choice") {
            setNewQuestionPoints(2);
            setNewQuestionOptions([
                { option_text: "", is_correct: true, explanation: "" },
                { option_text: "", is_correct: false, explanation: "" },
                { option_text: "", is_correct: false, explanation: "" },
                { option_text: "", is_correct: false, explanation: "" },
            ]);
        } else {
            setNewQuestionPoints(1);
            setNewQuestionOptions([
                { option_text: "Verdadero", is_correct: true, explanation: "" },
                { option_text: "Falso", is_correct: false, explanation: "" },
            ]);
        }
    };

    const handleAddNewQuestion = () => {
        if (!edited || !newQuestionType) return;

        if (!newQuestionText.trim()) {
            setAddQuestionError("El texto de la pregunta es obligatorio.");
            return;
        }
        const hasEmpty = newQuestionOptions.some((o) => !o.option_text.trim());
        if (hasEmpty) {
            setAddQuestionError("Todas las opciones deben tener texto.");
            return;
        }
        const hasCorrect = newQuestionOptions.some((o) => o.is_correct);
        if (!hasCorrect) {
            setAddQuestionError("Debes marcar al menos una opcion como correcta.");
            return;
        }

        const nextOrder = edited.questions.length;
        const newQuestion: GeneratedQuizQuestion = {
            question_text: newQuestionText.trim(),
            question_type: newQuestionType,
            points: newQuestionPoints,
            order: nextOrder,
            options: newQuestionOptions.map((o, idx) => ({
                option_text: o.option_text.trim(),
                is_correct: o.is_correct,
                order: idx,
                explanation: o.explanation.trim() || "",
            })),
        };

        setEdited({
            ...edited,
            questions: [...edited.questions, newQuestion],
        });
        resetAddQuestion();
    };

    // ── Field update helpers ───────────────────────────────────────────────────

    const updateField = <K extends keyof GeneratedQuiz>(field: K, value: GeneratedQuiz[K]) => {
        if (!edited) return;
        setEdited({ ...edited, [field]: value });
    };

    const updateQuestion = (idx: number, field: keyof GeneratedQuizQuestion, value: unknown) => {
        if (!edited) return;
        setEdited({
            ...edited,
            questions: edited.questions.map((q, i) =>
                i === idx ? { ...q, [field]: value } : q
            ),
        });
    };

    const updateOption = (qIdx: number, oIdx: number, field: keyof GeneratedQuizOption, value: unknown) => {
        if (!edited) return;
        setEdited({
            ...edited,
            questions: edited.questions.map((q, qi) => {
                if (qi !== qIdx) return q;
                return {
                    ...q,
                    options: q.options.map((o, oi) =>
                        oi === oIdx ? { ...o, [field]: value } : o
                    ),
                };
            }),
        });
    };

    const setCorrectOption = (qIdx: number, correctOIdx: number) => {
        if (!edited) return;
        setEdited({
            ...edited,
            questions: edited.questions.map((q, qi) => {
                if (qi !== qIdx) return q;
                return {
                    ...q,
                    options: q.options.map((o, oi) => ({
                        ...o,
                        is_correct: oi === correctOIdx,
                    })),
                };
            }),
        });
    };

    const deleteQuestion = (idx: number) => {
        if (!edited) return;
        setEdited({
            ...edited,
            questions: edited.questions
                .filter((_, i) => i !== idx)
                .map((q, i) => ({ ...q, order: i })),
        });
        setConfirmDeleteIdx(null);
    };

    // ── Render ─────────────────────────────────────────────────────────────────

    if (!edited) return null;

    const totalPoints = edited.questions.reduce((sum, q) => sum + q.points, 0);

    return (
        <Modal
            isOpen={isOpen && edited !== null}
            onClose={onClose}
            title="Quiz Generado"
            className="max-w-4xl"
        >
            {/* ── Header ── */}
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4 shrink-0">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                    <Sparkles className="h-4 w-4 text-primary shrink-0" />
                    <input
                        type="text"
                        value={edited.title}
                        onChange={(e) => updateField("title", e.target.value)}
                        className="bg-background-secondary border border-border rounded-lg px-3 py-2 text-sm text-foreground w-full max-w-sm font-semibold"
                        placeholder="Titulo del quiz"
                    />
                </div>
            </div>

            {/* ── Scrollable content ── */}
            <div className="max-h-[70vh] overflow-y-auto space-y-5 pr-1">

                {/* ── Quiz fields ── */}
                <div className="bg-background-secondary rounded-xl p-5 border border-border space-y-4">
                    <p className="text-xs font-semibold text-foreground-muted uppercase tracking-wide">
                        Informacion del Quiz
                    </p>

                    {/* Description */}
                    <div className="space-y-1">
                        <label className="text-xs font-medium text-foreground-muted">Descripcion</label>
                        <textarea
                            value={edited.description ?? ""}
                            onChange={(e) => updateField("description", e.target.value)}
                            rows={3}
                            className="bg-background-secondary border border-border rounded-lg px-3 py-2 text-sm text-foreground w-full resize-none"
                            placeholder="Descripcion del quiz (opcional)"
                        />
                    </div>

                    {/* Passing score */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <label className="text-xs font-medium text-foreground-muted">
                                Puntaje minimo (%)
                            </label>
                            <input
                                type="number"
                                min={0}
                                max={100}
                                value={edited.passing_score}
                                onChange={(e) => updateField("passing_score", Number(e.target.value))}
                                className="bg-background-secondary border border-border rounded-lg px-3 py-2 text-sm text-foreground w-full"
                            />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-medium text-foreground-muted">Resumen</label>
                            <div className="flex items-center gap-3 pt-1.5">
                                <span className="text-xs text-foreground-muted">
                                    {edited.questions.length} pregunta(s)
                                </span>
                                <span className="text-xs text-foreground-muted">
                                    {totalPoints} punto(s)
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ── Questions list ── */}
                <div className="space-y-3">
                    <p className="text-xs font-semibold text-foreground-muted uppercase tracking-wide">
                        Preguntas ({edited.questions.length})
                    </p>

                    {edited.questions.length === 0 && (
                        <div className="flex items-start gap-2 px-4 py-3 rounded-lg bg-yellow-50 border border-yellow-500/30 text-yellow-700 dark:bg-yellow-500/10 dark:border-yellow-400/30 dark:text-yellow-400 text-sm">
                            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                            <span>Este quiz no tiene preguntas.</span>
                        </div>
                    )}

                    {edited.questions.map((question, qIdx) => (
                        <div
                            key={qIdx}
                            className="bg-background-secondary rounded-xl border border-border overflow-hidden"
                        >
                            {/* Question header */}
                            <div className="px-4 py-3 border-b border-border flex items-start gap-3">
                                <span className="text-xs font-bold text-primary bg-surface-green border border-border rounded-full w-6 h-6 flex items-center justify-center shrink-0 mt-0.5">
                                    {qIdx + 1}
                                </span>

                                <div className="flex-1 min-w-0 space-y-2">
                                    <textarea
                                        value={question.question_text}
                                        onChange={(e) => updateQuestion(qIdx, "question_text", e.target.value)}
                                        rows={2}
                                        className="bg-background-secondary border border-border rounded-lg px-3 py-2 text-sm text-foreground w-full resize-none"
                                        placeholder="Texto de la pregunta"
                                    />
                                    <div className="flex items-center gap-3 flex-wrap">
                                        <span className="text-xs px-2 py-0.5 rounded-full bg-surface-green text-primary border border-border">
                                            {typeLabel(question.question_type)}
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            <label className="text-xs text-foreground-muted">Puntos:</label>
                                            <input
                                                type="number"
                                                min={1}
                                                value={question.points}
                                                onChange={(e) => updateQuestion(qIdx, "points", Number(e.target.value))}
                                                className="bg-background-secondary border border-border rounded-lg px-2 py-1 text-xs text-foreground w-16"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Delete question */}
                                <div className="shrink-0">
                                    {confirmDeleteIdx !== qIdx ? (
                                        <button
                                            type="button"
                                            onClick={() => setConfirmDeleteIdx(qIdx)}
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-400/30 transition-colors"
                                            title="Eliminar pregunta"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    ) : (
                                        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-red-500/10 border border-red-400/30">
                                            <span className="text-xs text-red-400">¿Eliminar?</span>
                                            <button
                                                type="button"
                                                onClick={() => deleteQuestion(qIdx)}
                                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-semibold bg-red-500 text-white hover:bg-red-600 transition-colors"
                                            >
                                                Si
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setConfirmDeleteIdx(null)}
                                                className="inline-flex items-center px-1.5 py-0.5 rounded text-xs border border-border text-foreground-muted hover:bg-background-secondary transition-colors"
                                            >
                                                No
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Options */}
                            <div className="px-4 py-3 space-y-2">
                                {question.options.map((option, oIdx) => (
                                    <div
                                        key={oIdx}
                                        className={`rounded-lg px-3 py-2 border space-y-2 ${
                                            option.is_correct
                                                ? "bg-surface-green border-primary/30 dark:bg-green-500/10 dark:border-green-500/30"
                                                : "bg-background-secondary border-border"
                                        }`}
                                    >
                                        <div className="flex items-start gap-2">
                                            <input
                                                type="radio"
                                                name={`gen-correct-${qIdx}`}
                                                checked={option.is_correct}
                                                onChange={() => setCorrectOption(qIdx, oIdx)}
                                                className="mt-2 shrink-0 accent-green-500"
                                                title="Marcar como correcta"
                                            />
                                            <div className="flex-1 space-y-1.5">
                                                <input
                                                    type="text"
                                                    value={option.option_text}
                                                    onChange={(e) => updateOption(qIdx, oIdx, "option_text", e.target.value)}
                                                    className="bg-background-secondary border border-border rounded-lg px-3 py-2 text-sm text-foreground w-full"
                                                    placeholder="Texto de la opcion"
                                                />
                                                <textarea
                                                    value={option.explanation ?? ""}
                                                    onChange={(e) => updateOption(qIdx, oIdx, "explanation", e.target.value)}
                                                    rows={1}
                                                    className="bg-background-secondary border border-border rounded-lg px-3 py-1.5 text-xs text-foreground-muted w-full resize-none"
                                                    placeholder="Explicacion (opcional)"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>

                {/* ── Add question section ── */}
                {!showAddQuestion && (
                    <button
                        type="button"
                        onClick={() => setShowAddQuestion(true)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium border-2 border-dashed border-border hover:border-primary hover:bg-surface-green text-foreground-muted hover:text-primary transition-all"
                    >
                        <Plus className="h-4 w-4" />
                        Agregar pregunta
                    </button>
                )}
                {showAddQuestion && (
                    <div className="bg-background-secondary rounded-xl border border-primary/30 p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                                <Plus className="h-4 w-4 text-primary" />
                                Nueva pregunta
                            </p>
                            <button
                                type="button"
                                onClick={resetAddQuestion}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-foreground-muted hover:bg-background-secondary border border-border transition-colors"
                            >
                                <X className="h-3.5 w-3.5" />
                                Cancelar
                            </button>
                        </div>

                        {addQuestionError && (
                            <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-red-500/10 border border-red-400/30 text-red-400 text-xs">
                                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                <span>{addQuestionError}</span>
                            </div>
                        )}

                        {/* Step 1: Choose type */}
                        {!newQuestionType && (
                            <div className="space-y-3">
                                <p className="text-xs text-foreground-muted">Selecciona el tipo de pregunta:</p>
                                <div className="grid grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => initQuestionForm("multiple_choice")}
                                        className="flex flex-col items-center gap-2 p-4 rounded-xl border border-border bg-card hover:border-primary hover:bg-surface-green transition-all text-center"
                                    >
                                        <ListChecks className="h-6 w-6 text-primary" />
                                        <span className="text-sm font-medium text-foreground">Opcion multiple</span>
                                        <span className="text-xs text-foreground-muted">4 opciones, 1 correcta</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => initQuestionForm("true_false")}
                                        className="flex flex-col items-center gap-2 p-4 rounded-xl border border-border bg-card hover:border-primary hover:bg-surface-green transition-all text-center"
                                    >
                                        <ToggleLeft className="h-6 w-6 text-primary" />
                                        <span className="text-sm font-medium text-foreground">Verdadero / Falso</span>
                                        <span className="text-xs text-foreground-muted">2 opciones</span>
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Step 2: Form */}
                        {newQuestionType && (
                            <div className="space-y-4">
                                <div className="flex items-center gap-2">
                                    <span className="text-xs px-2 py-0.5 rounded-full bg-surface-green text-primary border border-border">
                                        {newQuestionType === "multiple_choice" ? "Opcion multiple" : "Verdadero/Falso"}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setNewQuestionType(null)}
                                        className="text-xs text-foreground-muted hover:text-foreground underline transition-colors"
                                    >
                                        Cambiar tipo
                                    </button>
                                </div>

                                <div className="space-y-1">
                                    <label className="text-xs font-medium text-foreground-muted">Texto de la pregunta</label>
                                    <textarea
                                        value={newQuestionText}
                                        onChange={(e) => setNewQuestionText(e.target.value)}
                                        rows={2}
                                        className="bg-card border border-border rounded-lg px-3 py-2 text-sm text-foreground w-full resize-none focus:border-primary focus:outline-none transition-colors"
                                        placeholder="Escribe la pregunta aqui..."
                                    />
                                </div>

                                <div className="space-y-1">
                                    <label className="text-xs font-medium text-foreground-muted">Puntos</label>
                                    <input
                                        type="number"
                                        min={1}
                                        value={newQuestionPoints}
                                        onChange={(e) => setNewQuestionPoints(Number(e.target.value) || 1)}
                                        className="bg-card border border-border rounded-lg px-3 py-2 text-sm text-foreground w-24 focus:border-primary focus:outline-none transition-colors"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs font-medium text-foreground-muted">
                                        Opciones (selecciona la correcta)
                                    </label>
                                    {newQuestionOptions.map((opt, idx) => (
                                        <div
                                            key={idx}
                                            className={`rounded-lg px-3 py-2 border space-y-1.5 ${
                                                opt.is_correct
                                                    ? "bg-surface-green border-primary/30"
                                                    : "bg-card border-border"
                                            }`}
                                        >
                                            <div className="flex items-start gap-2">
                                                <input
                                                    type="radio"
                                                    name="gen-new-question-correct"
                                                    checked={opt.is_correct}
                                                    onChange={() => {
                                                        setNewQuestionOptions((prev) =>
                                                            prev.map((o, i) => ({
                                                                ...o,
                                                                is_correct: i === idx,
                                                            }))
                                                        );
                                                    }}
                                                    className="mt-2 shrink-0 accent-green-500"
                                                    title="Marcar como correcta"
                                                />
                                                <div className="flex-1 space-y-1.5">
                                                    <input
                                                        type="text"
                                                        value={opt.option_text}
                                                        onChange={(e) => {
                                                            setNewQuestionOptions((prev) =>
                                                                prev.map((o, i) =>
                                                                    i === idx ? { ...o, option_text: e.target.value } : o
                                                                )
                                                            );
                                                        }}
                                                        className="bg-card border border-border rounded-lg px-3 py-2 text-sm text-foreground w-full focus:border-primary focus:outline-none transition-colors"
                                                        placeholder={`Opcion ${idx + 1}`}
                                                        disabled={newQuestionType === "true_false"}
                                                    />
                                                    <textarea
                                                        value={opt.explanation}
                                                        onChange={(e) => {
                                                            setNewQuestionOptions((prev) =>
                                                                prev.map((o, i) =>
                                                                    i === idx ? { ...o, explanation: e.target.value } : o
                                                                )
                                                            );
                                                        }}
                                                        rows={1}
                                                        className="bg-card border border-border rounded-lg px-3 py-1.5 text-xs text-foreground-muted w-full resize-none focus:border-primary focus:outline-none transition-colors"
                                                        placeholder="Explicacion (opcional)"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <button
                                    type="button"
                                    onClick={handleAddNewQuestion}
                                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all bg-primary text-white hover:bg-primary-hover shadow-sm"
                                >
                                    <CheckCircle2 className="h-4 w-4" />
                                    Agregar al quiz
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {/* ── Footer actions ── */}
                <div className="flex items-center gap-3 pt-2 pb-1 border-t border-border">
                    <button
                        type="button"
                        onClick={() => edited && onSave(edited)}
                        disabled={saving || edited.questions.length === 0}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all bg-primary text-white hover:bg-primary-hover shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {saving ? (
                            <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Guardando...
                            </>
                        ) : (
                            <>
                                <Save className="h-4 w-4" />
                                Guardar Quiz
                            </>
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={onRegenerate}
                        disabled={saving}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all border border-border bg-background-secondary hover:bg-surface-green text-foreground disabled:opacity-50"
                    >
                        <RefreshCw className="h-4 w-4" />
                        Regenerar
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all border border-border bg-background-secondary hover:bg-surface-green text-foreground disabled:opacity-50"
                    >
                        <X className="h-4 w-4" />
                        Descartar
                    </button>
                </div>
            </div>
        </Modal>
    );
}
