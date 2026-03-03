"use client";

import { motion } from "framer-motion";
import { ClipboardCheck, CheckCircle2, Calendar, Hash, Award } from "lucide-react";
import type { QuizWithQuestions } from "@/lib/types/quiz";

interface QuizCardProps {
  quiz: QuizWithQuestions;
  index: number;
  onClick: (quizId: string) => void;
}

const questionTypeLabels: Record<string, string> = {
  multiple_choice: "opción múltiple",
  true_false: "V/F",
  open_text: "abierta",
};

export function QuizCard({ quiz, index, onClick }: QuizCardProps) {
  const formattedDate = new Date(quiz.created_at).toLocaleDateString("es-MX", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const totalPoints = quiz.questions.reduce((sum, q) => sum + q.points, 0);

  // Build question type breakdown
  const typeCounts = quiz.questions.reduce<Record<string, number>>((acc, q) => {
    acc[q.question_type] = (acc[q.question_type] ?? 0) + 1;
    return acc;
  }, {});

  const typeBreakdown = Object.entries(typeCounts)
    .map(([type, count]) => `${count} ${questionTypeLabels[type] ?? type}`)
    .join(", ");

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="rounded-xl border border-border bg-card overflow-hidden hover:border-primary hover:shadow-md transition-all duration-300 cursor-pointer h-full flex flex-col"
      onClick={() => onClick(quiz.id)}
    >
      {/* Header */}
      <div className="p-4 pb-3">
        <h3 className="text-foreground font-semibold text-base line-clamp-2">
          {quiz.title}
        </h3>
      </div>

      {/* Stats row */}
      <div className="px-4 flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1 bg-surface-green text-primary border border-border px-2.5 py-1 rounded-full text-xs font-medium">
          <ClipboardCheck className="h-3 w-3" />
          {quiz.questions.length} preguntas
        </span>
        <span className="inline-flex items-center gap-1 bg-surface-green text-primary border border-border px-2.5 py-1 rounded-full text-xs font-medium">
          <CheckCircle2 className="h-3 w-3" />
          {quiz.passing_score}%
        </span>
        <span className="inline-flex items-center gap-1 bg-surface-green text-primary border border-border px-2.5 py-1 rounded-full text-xs font-medium">
          <Award className="h-3 w-3" />
          {totalPoints} pts
        </span>
      </div>

      {/* Description */}
      <div className="px-4 pt-3 flex-1">
        <p className="text-foreground-muted text-sm line-clamp-2">
          {quiz.description ?? "Sin descripción"}
        </p>
      </div>

      {/* Footer */}
      <div className="px-4 py-3 mt-3 border-t border-border flex items-center justify-between text-xs text-foreground-muted">
        <div className="flex items-center gap-1">
          <Hash className="h-3 w-3 shrink-0" />
          <span className="truncate max-w-[160px]">{typeBreakdown || "Sin preguntas"}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Calendar className="h-3 w-3" />
          <span>{formattedDate}</span>
        </div>
      </div>
    </motion.div>
  );
}
