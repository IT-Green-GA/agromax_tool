"use client";

import { useState, useRef, useEffect } from "react";
import {
    Edit3,
    Save,
    X,
    Trash2,
    CheckCircle2,
    AlertCircle,
    Loader2,
    ClipboardCheck,
    Clock,
    Hash,
    Eye,
    EyeOff,
    Plus,
    ListChecks,
    ToggleLeft,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import type { QuizWithQuestions, QuizQuestionWithOptions } from "@/lib/types/quiz";
import { updateQuiz, updateQuestion, deleteQuestion, deleteQuiz, addQuestion } from "./actions";

// ─── Props ────────────────────────────────────────────────────────────────────

interface QuizDetailModalProps {
    isOpen: boolean;
    onClose: () => void;
    quiz: QuizWithQuestions | null;
    onQuizUpdated: () => void;
    onQuizDeleted: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function typeLabel(type: QuizQuestionWithOptions["question_type"]): string {
    switch (type) {
        case "multiple_choice": return "Opción múltiple";
        case "true_false": return "Verdadero/Falso";
    }
}

function formatDate(dateStr: string): string {
    try {
        return new Date(dateStr).toLocaleDateString("es-MX", {
            year: "numeric",
            month: "long",
            day: "numeric",
        });
    } catch {
        return dateStr;
    }
}

// ─── Component ────────────────────────────────────────────────────────────────

export function QuizDetailModal({
    isOpen,
    onClose,
    quiz,
    onQuizUpdated,
    onQuizDeleted,
}: QuizDetailModalProps) {
    // Keep a reference to the last non-null quiz for exit animation
    const lastQuizRef = useRef<QuizWithQuestions | null>(null);
    useEffect(() => {
        if (quiz) {
            lastQuizRef.current = quiz;
        }
    }, [quiz]);

    // Use the real quiz if available, otherwise fall back to the last known quiz for exit animation
    const displayQuiz = quiz ?? lastQuizRef.current;

    const [isEditing, setIsEditing] = useState(false);
    const [editedQuiz, setEditedQuiz] = useState<QuizWithQuestions | null>(null);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [deletingQuiz, setDeletingQuiz] = useState(false);
    const [confirmDeleteQuiz, setConfirmDeleteQuiz] = useState(false);
    const [deletingQuestionId, setDeletingQuestionId] = useState<string | null>(null);
    const [confirmDeleteQuestionId, setConfirmDeleteQuestionId] = useState<string | null>(null);

    // ── Add question state ─────────────────────────────────────────────────────
    const [showAddQuestion, setShowAddQuestion] = useState(false);
    const [newQuestionType, setNewQuestionType] = useState<"multiple_choice" | "true_false" | null>(null);
    const [newQuestionText, setNewQuestionText] = useState("");
    const [newQuestionPoints, setNewQuestionPoints] = useState(1);
    const [newQuestionOptions, setNewQuestionOptions] = useState<
        Array<{ option_text: string; is_correct: boolean; explanation: string }>
    >([]);
    const [addingQuestion, setAddingQuestion] = useState(false);
    const [addQuestionError, setAddQuestionError] = useState<string | null>(null);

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

    const handleAddQuestion = async () => {
        if (!quiz || !newQuestionType) return;

        // Validation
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
            setAddQuestionError("Debes marcar al menos una opción como correcta.");
            return;
        }

        setAddingQuestion(true);
        setAddQuestionError(null);

        try {
            const result = await addQuestion(quiz.id, {
                question_text: newQuestionText.trim(),
                question_type: newQuestionType,
                points: newQuestionPoints,
                options: newQuestionOptions.map((o, idx) => ({
                    option_text: o.option_text.trim(),
                    is_correct: o.is_correct,
                    order: idx,
                    explanation: o.explanation.trim() || null,
                })),
            });

            if (!result.success) {
                setAddQuestionError(result.error);
                return;
            }

            resetAddQuestion();
            onQuizUpdated();
        } catch (err) {
            setAddQuestionError(err instanceof Error ? err.message : "Error desconocido");
        } finally {
            setAddingQuestion(false);
        }
    };

    // Reset editing state when modal fully closes
    useEffect(() => {
        if (!isOpen) {
            setIsEditing(false);
            setEditedQuiz(null);
            setSaveError(null);
            setConfirmDeleteQuiz(false);
            setConfirmDeleteQuestionId(null);
            resetAddQuestion();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    // ── Edit mode helpers ──────────────────────────────────────────────────────

    const handleEnterEdit = () => {
        setEditedQuiz(structuredClone(quiz));
        setIsEditing(true);
        setSaveError(null);
    };

    const handleCancelEdit = () => {
        setEditedQuiz(null);
        setIsEditing(false);
        setSaveError(null);
    };

    const handleClose = () => {
        handleCancelEdit();
        setConfirmDeleteQuiz(false);
        setConfirmDeleteQuestionId(null);
        resetAddQuestion();
        onClose();
    };

    // ── Quiz field updates ─────────────────────────────────────────────────────

    const updateEditedQuizField = <K extends keyof QuizWithQuestions>(
        field: K,
        value: QuizWithQuestions[K]
    ) => {
        if (!editedQuiz) return;
        setEditedQuiz({ ...editedQuiz, [field]: value });
    };

    // ── Question field updates ─────────────────────────────────────────────────

    const updateEditedQuestion = (
        questionId: string,
        field: keyof QuizQuestionWithOptions,
        value: unknown
    ) => {
        if (!editedQuiz) return;
        setEditedQuiz({
            ...editedQuiz,
            questions: editedQuiz.questions.map((q) =>
                q.id === questionId ? { ...q, [field]: value } : q
            ),
        });
    };

    const updateEditedOption = (
        questionId: string,
        optionId: string,
        field: string,
        value: unknown
    ) => {
        if (!editedQuiz) return;
        setEditedQuiz({
            ...editedQuiz,
            questions: editedQuiz.questions.map((q) => {
                if (q.id !== questionId) return q;
                return {
                    ...q,
                    options: q.options.map((o) =>
                        o.id === optionId ? { ...o, [field]: value } : o
                    ),
                };
            }),
        });
    };

    // When a radio is selected as correct, set all others to false
    const setCorrectOption = (questionId: string, correctOptionId: string) => {
        if (!editedQuiz) return;
        setEditedQuiz({
            ...editedQuiz,
            questions: editedQuiz.questions.map((q) => {
                if (q.id !== questionId) return q;
                return {
                    ...q,
                    options: q.options.map((o) => ({
                        ...o,
                        is_correct: o.id === correctOptionId,
                    })),
                };
            }),
        });
    };

    // ── Save ───────────────────────────────────────────────────────────────────

    const handleSave = async () => {
        if (!editedQuiz || !quiz) return;
        setSaving(true);
        setSaveError(null);

        try {
            // 1. Compare quiz-level fields
            const quizChanges: Partial<{
                title: string;
                description: string | null;
                passing_score: number;
                time_limit_minutes: number | null;
                shuffle_questions: boolean;
                show_correct_answers: boolean;
            }> = {};

            if (editedQuiz.title !== quiz.title) quizChanges.title = editedQuiz.title;
            if (editedQuiz.description !== quiz.description) quizChanges.description = editedQuiz.description;
            if (editedQuiz.passing_score !== quiz.passing_score) quizChanges.passing_score = editedQuiz.passing_score;
            if (editedQuiz.time_limit_minutes !== quiz.time_limit_minutes) quizChanges.time_limit_minutes = editedQuiz.time_limit_minutes;
            if (editedQuiz.shuffle_questions !== quiz.shuffle_questions) quizChanges.shuffle_questions = editedQuiz.shuffle_questions;
            if (editedQuiz.show_correct_answers !== quiz.show_correct_answers) quizChanges.show_correct_answers = editedQuiz.show_correct_answers;

            if (Object.keys(quizChanges).length > 0) {
                const result = await updateQuiz(quiz.id, quizChanges);
                if (!result.success) {
                    setSaveError(result.error);
                    return;
                }
            }

            // 2. For each question, compare and update if changed
            for (const editedQ of editedQuiz.questions) {
                const originalQ = quiz.questions.find((q) => q.id === editedQ.id);
                if (!originalQ) continue;

                const questionChanged =
                    editedQ.question_text !== originalQ.question_text ||
                    editedQ.points !== originalQ.points ||
                    editedQ.options.some((editedOpt) => {
                        const origOpt = originalQ.options.find((o) => o.id === editedOpt.id);
                        if (!origOpt) return false;
                        return (
                            editedOpt.option_text !== origOpt.option_text ||
                            editedOpt.is_correct !== origOpt.is_correct ||
                            editedOpt.explanation !== origOpt.explanation
                        );
                    });

                if (questionChanged) {
                    const result = await updateQuestion(editedQ.id, {
                        question_text: editedQ.question_text,
                        question_type: editedQ.question_type,
                        points: editedQ.points,
                        options: editedQ.options.map((o) => ({
                            id: o.id,
                            option_text: o.option_text,
                            is_correct: o.is_correct,
                            explanation: o.explanation,
                        })),
                    });
                    if (!result.success) {
                        setSaveError(result.error);
                        return;
                    }
                }
            }

            setIsEditing(false);
            setEditedQuiz(null);
            onQuizUpdated();
        } catch (err) {
            setSaveError(err instanceof Error ? err.message : "Error desconocido al guardar");
        } finally {
            setSaving(false);
        }
    };

    // ── Delete question ────────────────────────────────────────────────────────

    const handleDeleteQuestion = async (questionId: string) => {
        setDeletingQuestionId(questionId);
        try {
            const result = await deleteQuestion(questionId);
            if (!result.success) {
                setSaveError(result.error);
                return;
            }
            // Remove from editedQuiz locally
            if (editedQuiz) {
                setEditedQuiz({
                    ...editedQuiz,
                    questions: editedQuiz.questions.filter((q) => q.id !== questionId),
                });
            }
            setConfirmDeleteQuestionId(null);
        } catch (err) {
            setSaveError(err instanceof Error ? err.message : "Error al eliminar la pregunta");
        } finally {
            setDeletingQuestionId(null);
        }
    };

    // ── Delete quiz ────────────────────────────────────────────────────────────

    const handleDeleteQuiz = async () => {
        if (!quiz) return;
        setDeletingQuiz(true);
        try {
            const result = await deleteQuiz(quiz.id);
            if (!result.success) {
                setSaveError(result.error);
                return;
            }
            onQuizDeleted();
            handleClose();
        } catch (err) {
            setSaveError(err instanceof Error ? err.message : "Error al eliminar el quiz");
        } finally {
            setDeletingQuiz(false);
            setConfirmDeleteQuiz(false);
        }
    };

    // ── Derived data ───────────────────────────────────────────────────────────

    // displayQuiz is already declared above (uses lastQuizRef for exit animation)
    // In edit mode, show the edited version; otherwise show the current/last known quiz
    const activeDisplayQuiz = isEditing && editedQuiz ? editedQuiz : displayQuiz;
    const totalPoints = activeDisplayQuiz ? activeDisplayQuiz.questions.reduce((sum, q) => sum + q.points, 0) : 0;

    // ── Render ─────────────────────────────────────────────────────────────────

    return (
        <Modal
            isOpen={isOpen && displayQuiz !== null}
            onClose={handleClose}
            title="Detalle del Quiz"
            className="max-w-4xl"
        >
            {/* ── Header actions (outside scroll) ── */}
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4 shrink-0">
                {/* Quiz title */}
                {isEditing && editedQuiz ? (
                    <input
                        type="text"
                        value={editedQuiz.title}
                        onChange={(e) => updateEditedQuizField("title", e.target.value)}
                        className="bg-background-secondary border border-border rounded-lg px-3 py-2 text-sm text-foreground w-full max-w-sm font-semibold"
                        placeholder="Título del quiz"
                    />
                ) : (
                    <h3 className="text-base font-semibold text-foreground flex-1 min-w-0 pr-2">
                        {activeDisplayQuiz?.title}
                    </h3>
                )}

                {/* Action buttons */}
                <div className="flex items-center gap-2 shrink-0">
                    {!isEditing ? (
                        <>
                            <button
                                type="button"
                                onClick={handleEnterEdit}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-border bg-background-secondary hover:bg-surface-green text-foreground transition-colors"
                            >
                                <Edit3 className="h-3.5 w-3.5" />
                                Editar
                            </button>

                            {!confirmDeleteQuiz ? (
                                <button
                                    type="button"
                                    onClick={() => setConfirmDeleteQuiz(true)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-400/30 transition-colors"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Eliminar Quiz
                                </button>
                            ) : (
                                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-400/30">
                                    <span className="text-xs text-red-400 font-medium">
                                        ¿Estás seguro de eliminar este quiz completo?
                                    </span>
                                    <button
                                        type="button"
                                        onClick={handleDeleteQuiz}
                                        disabled={deletingQuiz}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold bg-red-500 text-white hover:bg-red-600 disabled:opacity-50 transition-colors"
                                    >
                                        {deletingQuiz ? (
                                            <Loader2 className="h-3 w-3 animate-spin" />
                                        ) : null}
                                        Sí, eliminar
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setConfirmDeleteQuiz(false)}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border border-border text-foreground-muted hover:bg-background-secondary transition-colors"
                                    >
                                        Cancelar
                                    </button>
                                </div>
                            )}
                        </>
                    ) : null}
                </div>
            </div>

            {/* ── Scrollable content ── */}
            <div className="max-h-[70vh] overflow-y-auto space-y-5 pr-1">

                {/* ── Save error ── */}
                {saveError && (
                    <div className="flex items-start gap-2 px-4 py-3 rounded-lg bg-red-500/10 border border-red-400/30 text-red-400 text-sm">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{saveError}</span>
                    </div>
                )}

                {/* ── VIEW MODE: Info card ── */}
                {!isEditing && (
                    <div className="bg-background-secondary rounded-xl p-5 border border-border space-y-3">
                        {/* Description */}
                        {activeDisplayQuiz?.description && (
                            <p className="text-sm text-foreground-muted">{activeDisplayQuiz.description}</p>
                        )}

                        {/* Stats grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            <div className="flex items-center gap-2 text-sm">
                                <Hash className="h-4 w-4 text-foreground-muted shrink-0" />
                                <span className="text-foreground-muted">Puntaje mínimo:</span>
                                <span className="font-medium text-foreground">{activeDisplayQuiz?.passing_score}%</span>
                            </div>

                            <div className="flex items-center gap-2 text-sm">
                                <Clock className="h-4 w-4 text-foreground-muted shrink-0" />
                                <span className="text-foreground-muted">Tiempo:</span>
                                <span className="font-medium text-foreground">
                                    {activeDisplayQuiz?.time_limit_minutes ? `${activeDisplayQuiz.time_limit_minutes} min` : "Sin límite"}
                                </span>
                            </div>

                            <div className="flex items-center gap-2 text-sm">
                                <ClipboardCheck className="h-4 w-4 text-foreground-muted shrink-0" />
                                <span className="text-foreground-muted">Preguntas:</span>
                                <span className="font-medium text-foreground">{activeDisplayQuiz?.questions.length}</span>
                            </div>

                            <div className="flex items-center gap-2 text-sm">
                                <span className="text-foreground-muted">Puntos totales:</span>
                                <span className="font-medium text-foreground">{totalPoints}</span>
                            </div>

                            <div className="flex items-center gap-2 text-sm">
                                {activeDisplayQuiz?.shuffle_questions ? (
                                    <CheckCircle2 className="h-4 w-4 text-primary dark:text-green-400 shrink-0" />
                                ) : (
                                    <X className="h-4 w-4 text-foreground-muted shrink-0" />
                                )}
                                <span className="text-foreground-muted">Mezclar preguntas</span>
                            </div>

                            <div className="flex items-center gap-2 text-sm">
                                {activeDisplayQuiz?.show_correct_answers ? (
                                    <Eye className="h-4 w-4 text-primary dark:text-green-400 shrink-0" />
                                ) : (
                                    <EyeOff className="h-4 w-4 text-foreground-muted shrink-0" />
                                )}
                                <span className="text-foreground-muted">Mostrar respuestas</span>
                            </div>
                        </div>

                        {/* Created at */}
                        <p className="text-xs text-foreground-muted pt-1 border-t border-border">
                            Creado el {activeDisplayQuiz ? formatDate(activeDisplayQuiz.created_at) : ""}
                        </p>
                    </div>
                )}

                {/* ── EDIT MODE: Quiz fields ── */}
                {isEditing && editedQuiz && (
                    <div className="bg-background-secondary rounded-xl p-5 border border-border space-y-4">
                        <p className="text-xs font-semibold text-foreground-muted uppercase tracking-wide">
                            Información del Quiz
                        </p>

                        {/* Description */}
                        <div className="space-y-1">
                            <label className="text-xs font-medium text-foreground-muted">Descripción</label>
                            <textarea
                                value={editedQuiz.description ?? ""}
                                onChange={(e) => updateEditedQuizField("description", e.target.value || null)}
                                rows={3}
                                className="bg-background-secondary border border-border rounded-lg px-3 py-2 text-sm text-foreground w-full resize-none"
                                placeholder="Descripción del quiz (opcional)"
                            />
                        </div>

                        {/* Passing score + time limit */}
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <label className="text-xs font-medium text-foreground-muted">
                                    Puntaje mínimo (%)
                                </label>
                                <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={editedQuiz.passing_score}
                                    onChange={(e) =>
                                        updateEditedQuizField("passing_score", Number(e.target.value))
                                    }
                                    className="bg-background-secondary border border-border rounded-lg px-3 py-2 text-sm text-foreground w-full"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-xs font-medium text-foreground-muted">
                                    Tiempo límite (minutos)
                                </label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="number"
                                        min={1}
                                        value={editedQuiz.time_limit_minutes ?? ""}
                                        disabled={editedQuiz.time_limit_minutes === null}
                                        onChange={(e) =>
                                            updateEditedQuizField(
                                                "time_limit_minutes",
                                                e.target.value ? Number(e.target.value) : null
                                            )
                                        }
                                        className="bg-background-secondary border border-border rounded-lg px-3 py-2 text-sm text-foreground w-full disabled:opacity-50"
                                        placeholder="Sin límite"
                                    />
                                    <label className="flex items-center gap-1.5 text-xs text-foreground-muted whitespace-nowrap cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={editedQuiz.time_limit_minutes === null}
                                            onChange={(e) =>
                                                updateEditedQuizField(
                                                    "time_limit_minutes",
                                                    e.target.checked ? null : 30
                                                )
                                            }
                                            className="rounded"
                                        />
                                        Sin límite
                                    </label>
                                </div>
                            </div>
                        </div>

                        {/* Toggles */}
                        <div className="flex flex-wrap gap-4">
                            <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={editedQuiz.shuffle_questions}
                                    onChange={(e) =>
                                        updateEditedQuizField("shuffle_questions", e.target.checked)
                                    }
                                    className="rounded"
                                />
                                Mezclar preguntas
                            </label>

                            <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={editedQuiz.show_correct_answers}
                                    onChange={(e) =>
                                        updateEditedQuizField("show_correct_answers", e.target.checked)
                                    }
                                    className="rounded"
                                />
                                Mostrar respuestas correctas
                            </label>
                        </div>
                    </div>
                )}

                {/* ── Questions list ── */}
                <div className="space-y-3">
                    <p className="text-xs font-semibold text-foreground-muted uppercase tracking-wide">
                        Preguntas ({activeDisplayQuiz?.questions.length ?? 0})
                    </p>

                    {/* Warning: no questions */}
                    {isEditing && editedQuiz && editedQuiz.questions.length === 0 && (
                        <div className="flex items-start gap-2 px-4 py-3 rounded-lg bg-yellow-50 border border-yellow-500/30 text-yellow-700 dark:bg-yellow-500/10 dark:border-yellow-400/30 dark:text-yellow-400 text-sm">
                            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                            <span>Este quiz no tiene preguntas. Considera eliminarlo.</span>
                        </div>
                    )}

                    {(activeDisplayQuiz?.questions ?? []).map((question, qIdx) => (
                        <div
                            key={question.id}
                            className="bg-background-secondary rounded-xl border border-border overflow-hidden"
                        >
                            {/* Question header */}
                            <div className="px-4 py-3 border-b border-border flex items-start gap-3">
                                <span className="text-xs font-bold text-primary bg-surface-green border border-border rounded-full w-6 h-6 flex items-center justify-center shrink-0 mt-0.5">
                                    {qIdx + 1}
                                </span>

                                <div className="flex-1 min-w-0">
                                    {/* VIEW: question text */}
                                    {!isEditing && (
                                        <>
                                            <p className="text-sm font-medium text-foreground">
                                                {question.question_text}
                                            </p>
                                            <div className="flex items-center gap-2 mt-1">
                                                <span className="text-xs px-2 py-0.5 rounded-full bg-surface-green text-primary border border-border">
                                                    {typeLabel(question.question_type)}
                                                </span>
                                                <span className="text-xs text-foreground-muted">
                                                    {question.points} pt(s)
                                                </span>
                                            </div>
                                        </>
                                    )}

                                    {/* EDIT: question text + points */}
                                    {isEditing && editedQuiz && (
                                        <div className="space-y-2 w-full">
                                            <textarea
                                                value={
                                                    editedQuiz.questions.find((q) => q.id === question.id)
                                                        ?.question_text ?? question.question_text
                                                }
                                                onChange={(e) =>
                                                    updateEditedQuestion(
                                                        question.id,
                                                        "question_text",
                                                        e.target.value
                                                    )
                                                }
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
                                                        value={
                                                            editedQuiz.questions.find((q) => q.id === question.id)
                                                                ?.points ?? question.points
                                                        }
                                                        onChange={(e) =>
                                                            updateEditedQuestion(
                                                                question.id,
                                                                "points",
                                                                Number(e.target.value)
                                                            )
                                                        }
                                                        className="bg-background-secondary border border-border rounded-lg px-2 py-1 text-xs text-foreground w-16"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Delete question button (edit mode only) */}
                                {isEditing && (
                                    <div className="shrink-0">
                                        {confirmDeleteQuestionId !== question.id ? (
                                            <button
                                                type="button"
                                                onClick={() => setConfirmDeleteQuestionId(question.id)}
                                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-400/30 transition-colors"
                                                title="Eliminar pregunta"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        ) : (
                                            <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-red-500/10 border border-red-400/30">
                                                <span className="text-xs text-red-400">¿Eliminar esta pregunta?</span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteQuestion(question.id)}
                                                    disabled={deletingQuestionId === question.id}
                                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-semibold bg-red-500 text-white hover:bg-red-600 disabled:opacity-50 transition-colors"
                                                >
                                                    {deletingQuestionId === question.id ? (
                                                        <Loader2 className="h-3 w-3 animate-spin" />
                                                    ) : null}
                                                    Sí, eliminar
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmDeleteQuestionId(null)}
                                                    className="inline-flex items-center px-1.5 py-0.5 rounded text-xs border border-border text-foreground-muted hover:bg-background-secondary transition-colors"
                                                >
                                                    Cancelar
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Options */}
                            {question.options && question.options.length > 0 && (
                                <div className="px-4 py-3 space-y-2">
                                    {question.options.map((option) => {
                                        const editedOption = isEditing && editedQuiz
                                            ? editedQuiz.questions
                                                .find((q) => q.id === question.id)
                                                ?.options.find((o) => o.id === option.id) ?? option
                                            : option;

                                        return (
                                            <div key={option.id}>
                                                {/* VIEW mode option */}
                                                {!isEditing && (
                                                    <div
                                                        className={`rounded-lg px-3 py-2 text-sm border transition-colors ${
                                                            option.is_correct
                                                                ? "bg-surface-green border-primary/30 text-primary dark:text-green-400"
                                                                : "bg-background-secondary border-border text-foreground-muted"
                                                        }`}
                                                    >
                                                        <div className="flex items-center gap-2">
                                                            {option.is_correct && (
                                                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                                            )}
                                                            <span
                                                                className={
                                                                    option.is_correct
                                                                        ? "font-medium text-primary dark:text-green-300"
                                                                        : ""
                                                                }
                                                            >
                                                                {option.option_text}
                                                            </span>
                                                        </div>
                                                        {option.explanation && (
                                                            <p className="text-xs text-foreground-muted mt-1 ml-5">
                                                                {option.explanation}
                                                            </p>
                                                        )}
                                                    </div>
                                                )}

                                                {/* EDIT mode option */}
                                                {isEditing && editedQuiz && (
                                                    <div
                                                        className={`rounded-lg px-3 py-2 border space-y-2 ${
                                                            editedOption.is_correct
                                                                ? "bg-surface-green border-primary/30 dark:bg-green-500/10 dark:border-green-500/30"
                                                                : "bg-background-secondary border-border"
                                                        }`}
                                                    >
                                                        <div className="flex items-start gap-2">
                                                            {/* Radio for correct */}
                                                            <input
                                                                type="radio"
                                                                name={`correct-${question.id}`}
                                                                checked={editedOption.is_correct}
                                                                onChange={() =>
                                                                    setCorrectOption(question.id, option.id)
                                                                }
                                                                className="mt-2 shrink-0 accent-green-500"
                                                                title="Marcar como correcta"
                                                            />
                                                            <div className="flex-1 space-y-1.5">
                                                                <input
                                                                    type="text"
                                                                    value={editedOption.option_text}
                                                                    onChange={(e) =>
                                                                        updateEditedOption(
                                                                            question.id,
                                                                            option.id,
                                                                            "option_text",
                                                                            e.target.value
                                                                        )
                                                                    }
                                                                    className="bg-background-secondary border border-border rounded-lg px-3 py-2 text-sm text-foreground w-full"
                                                                    placeholder="Texto de la opción"
                                                                />
                                                                <textarea
                                                                    value={editedOption.explanation ?? ""}
                                                                    onChange={(e) =>
                                                                        updateEditedOption(
                                                                            question.id,
                                                                            option.id,
                                                                            "explanation",
                                                                            e.target.value || null
                                                                        )
                                                                    }
                                                                    rows={1}
                                                                    className="bg-background-secondary border border-border rounded-lg px-3 py-1.5 text-xs text-foreground-muted w-full resize-none"
                                                                    placeholder="Explicación (opcional)"
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    ))}
                </div>

                {/* ── Add question section (edit mode only, below questions) ── */}
                {isEditing && !showAddQuestion && (
                    <button
                        type="button"
                        onClick={() => setShowAddQuestion(true)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium border-2 border-dashed border-border hover:border-primary hover:bg-surface-green text-foreground-muted hover:text-primary transition-all"
                    >
                        <Plus className="h-4 w-4" />
                        Agregar pregunta
                    </button>
                )}
                {showAddQuestion && isEditing && (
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

                        {/* Error */}
                        {addQuestionError && (
                            <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-red-500/10 border border-red-400/30 text-red-400 text-xs">
                                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                <span>{addQuestionError}</span>
                            </div>
                        )}

                        {/* Step 1: Choose question type */}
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

                        {/* Step 2: Question form */}
                        {newQuestionType && (
                            <div className="space-y-4">
                                {/* Type badge + back */}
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

                                {/* Question text */}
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

                                {/* Points */}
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

                                {/* Options */}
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
                                                    name="new-question-correct"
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

                                {/* Save button */}
                                <div className="flex items-center gap-3 pt-2">
                                    <button
                                        type="button"
                                        onClick={handleAddQuestion}
                                        disabled={addingQuestion}
                                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all bg-primary text-white hover:bg-primary-hover shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        {addingQuestion ? (
                                            <>
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                                Guardando...
                                            </>
                                        ) : (
                                            <>
                                                <Save className="h-4 w-4" />
                                                Guardar pregunta
                                            </>
                                        )}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={resetAddQuestion}
                                        disabled={addingQuestion}
                                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all border border-border bg-background-secondary hover:bg-surface-green text-foreground disabled:opacity-50"
                                    >
                                        <X className="h-4 w-4" />
                                        Cancelar
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* ── Edit mode footer ── */}
                {isEditing && (
                    <div className="flex items-center gap-3 pt-2 pb-1 border-t border-border">
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={saving}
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
                                    Guardar cambios
                                </>
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={handleCancelEdit}
                            disabled={saving}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all border border-border bg-background-secondary hover:bg-surface-green text-foreground disabled:opacity-50"
                        >
                            <X className="h-4 w-4" />
                            Cancelar
                        </button>
                    </div>
                )}
            </div>
        </Modal>
    );
}
