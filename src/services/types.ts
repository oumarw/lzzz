// Shared domain types. These mirror the tables in supabase/migrations.

export type Lang = 'fr' | 'ar' | 'en';

export type SummaryLength = 'short' | 'medium' | 'detailed';

export interface SummaryResult {
  title: string;
  summary: string;
  keyPoints: string[];
  keyTerms: { term: string; definition: string }[];
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export type ExplainLevel = 'simple' | 'standard' | 'advanced';

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface Quiz {
  title: string;
  questions: QuizQuestion[];
}

export type Difficulty = 'easy' | 'medium' | 'hard';

/** One saved item in the student's history (shown on the dashboard). */
export interface ActivityItem {
  id: string;
  kind: 'summary' | 'tutor' | 'quiz';
  title: string;
  createdAt: string; // ISO timestamp
  /** For quizzes: score out of total, once taken. */
  score?: { correct: number; total: number };
}

/** Full content behind an activity, so the student can reopen it later. */
export interface SavedSummary extends SummaryResult {
  language: Lang;
  length?: SummaryLength;
  sourceText: string;
}

export interface SavedQuiz extends Quiz {
  language: Lang;
  difficulty?: Difficulty;
}

export interface SavedConversation {
  messages: ChatMessage[];
  subject?: string;
  level?: ExplainLevel;
  language: Lang;
}

export type ActivityPayload =
  | { kind: 'summary'; data: SavedSummary }
  | { kind: 'quiz'; data: SavedQuiz }
  | { kind: 'tutor'; data: SavedConversation };
