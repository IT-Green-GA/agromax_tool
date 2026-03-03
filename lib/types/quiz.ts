// Tipos base que mapean a las tablas de Supabase

export interface Quiz {
  id: string;
  lesson_id: string;
  title: string;
  passing_score: number;
  max_attempts: number | null;
  weight_percentage: number;
  description: string | null;
  time_limit_minutes: number | null;
  shuffle_questions: boolean;
  show_correct_answers: boolean;
  created_at: string;
  updated_at: string;
}

export interface QuizQuestion {
  id: string;
  quiz_id: string;
  question_text: string;
  question_type: "multiple_choice" | "true_false";
  points: number;
  order: number;
  created_at?: string;
  updated_at?: string;
}

export interface QuizOption {
  id: string;
  question_id: string;
  option_text: string;
  is_correct: boolean;
  order: number;
  explanation: string | null;
}

// Tipos compuestos para la UI

export interface QuizQuestionWithOptions extends QuizQuestion {
  options: QuizOption[];
}

export interface QuizWithQuestions extends Quiz {
  questions: QuizQuestionWithOptions[];
}

// Tipos para la generación por el agente (lo que devuelve el agente antes de guardar)

export interface GeneratedQuizQuestion {
  question_text: string;
  question_type: "multiple_choice" | "true_false";
  points: number;
  order: number;
  options: GeneratedQuizOption[];
}

export interface GeneratedQuizOption {
  option_text: string;
  is_correct: boolean;
  order: number;
  explanation: string;
}

export interface GeneratedQuiz {
  title: string;
  description: string;
  passing_score: number;
  questions: GeneratedQuizQuestion[];
}

// Tipos para payloads de inserción (sin id ni timestamps)

export type QuizInsert = Omit<Quiz, "id" | "created_at" | "updated_at">;
export type QuizQuestionInsert = Omit<QuizQuestion, "id" | "created_at" | "updated_at">;
export type QuizOptionInsert = Omit<QuizOption, "id">;
