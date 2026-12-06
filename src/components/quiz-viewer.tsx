import { useState, useCallback, useEffect } from "react";
import { Check, X, RefreshCw, AlertCircle, Trophy, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface QuizQuestion {
  question: string;
  options: string[];
  correct_index: number;
  explanation: string;
  source_ref: string;
}

interface QuizData {
  id: string;
  questions: QuizQuestion[];
  difficulty: string;
  created_at: string;
}

interface QuizAttemptData {
  id: string;
  answers: Record<number, number>;
  score: number;
  total: number;
  created_at: string;
}

interface QuizViewerProps {
  quiz: QuizData | null;
  studySetId: string;
  userId: string;
  previousAttempts: QuizAttemptData[];
}

type QuizPhase = "intro" | "taking" | "results" | "review";

export function QuizViewer({ quiz, studySetId, userId, previousAttempts }: QuizViewerProps) {
  const [phase, setPhase] = useState<QuizPhase>("intro");
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [score, setScore] = useState(0);
  const [showExplanation, setShowExplanation] = useState<Record<number, boolean>>({});
  const [submitted, setSubmitted] = useState(false);

  const totalQuestions = quiz?.questions.length ?? 0;

  const handleAnswer = useCallback((questionIndex: number, optionIndex: number) => {
    if (phase !== "taking") return;
    setAnswers((prev) => ({ ...prev, [questionIndex]: optionIndex }));
    setCurrentQuestion((prev) => Math.min(prev + 1, totalQuestions - 1));
  }, [phase, totalQuestions]);

  const handleSubmit = useCallback(async () => {
    if (!quiz) return;
    let correct = 0;
    quiz.questions.forEach((q, i) => {
      if (answers[i] === q.correct_index) correct++;
    });
    setScore(correct);
    setSubmitted(true);
    setPhase("results");

    // Save attempt
    try {
      const { error } = await supabase.from("quiz_attempts").insert({
        study_set_id: studySetId,
        quiz_id: quiz.id,
        user_id: userId,
        answers,
        score: correct,
        total: totalQuestions,
      });
      if (error) {
        console.error("Failed to save quiz attempt:", { code: error.code, message: error.message });
        toast.error("Could not save attempt");
      }
    } catch (error) {
      console.error("Failed to save quiz attempt:", error);
      toast.error("Could not save attempt");
    }
  }, [quiz, studySetId, userId, answers, totalQuestions]);

  const handleRetake = useCallback(() => {
    setAnswers({});
    setCurrentQuestion(0);
    setScore(0);
    setShowExplanation({});
    setSubmitted(false);
    setPhase("taking");
  }, []);

  const handleReview = useCallback(() => {
    setPhase("review");
  }, []);

  const handleBackToResults = useCallback(() => {
    setPhase("results");
  }, []);

  if (!quiz || totalQuestions === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
        <Trophy className="mx-auto size-14 text-muted-foreground" />
        <h2 className="mt-5 text-lg font-semibold text-foreground">No quiz yet</h2>
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted-foreground">
          Generate study material to create a quiz for this study set.
        </p>
      </div>
    );
  }

  // Intro phase
  if (phase === "intro") {
    const bestAttempt = previousAttempts[0];
    const bestScore = bestAttempt ? `${bestAttempt.score}/${bestAttempt.total} (${Math.round((bestAttempt.score / bestAttempt.total) * 100)}%)` : null;

    return (
      <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 text-center">
        <Trophy className="mx-auto size-14 text-brand" />
        <h2 className="mt-4 text-xl font-semibold text-foreground">{quiz.questions.length} Questions</h2>
        <p className="mt-2 text-muted-foreground">
          Test your knowledge with multiple choice questions based on your study material.
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-3 text-sm">
          <div className="rounded-lg border border-border bg-background p-4">
            <div className="font-semibold text-foreground">{totalQuestions}</div>
            <div className="text-muted-foreground">Questions</div>
          </div>
          <div className="rounded-lg border border-border bg-background p-4">
            <div className="font-semibold text-foreground capitalize">{quiz.difficulty}</div>
            <div className="text-muted-foreground">Difficulty</div>
          </div>
          <div className="rounded-lg border border-border bg-background p-4">
            <div className="font-semibold text-foreground">{bestScore ?? "—"}</div>
            <div className="text-muted-foreground">Best Score</div>
          </div>
        </div>

        {previousAttempts.length > 0 && (
          <div className="mt-6 p-4 rounded-lg border border-border bg-background text-left">
            <h3 className="font-medium text-foreground">Previous Attempts</h3>
            <ul className="mt-2 space-y-1 text-sm">
              {previousAttempts.slice(0, 5).map((attempt) => (
                <li key={attempt.id} className="flex justify-between text-muted-foreground">
                  <span>{new Date(attempt.created_at).toLocaleDateString()}</span>
                  <span className="font-medium text-foreground">
                    {attempt.score}/{attempt.total} ({Math.round((attempt.score / attempt.total) * 100)}%)
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          onClick={() => setPhase("taking")}
          className="mt-8 inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          Start Quiz <ChevronRight className="size-4" />
        </button>
      </div>
    );
  }

  // Taking phase
  if (phase === "taking") {
    const question = quiz.questions[currentQuestion];
    const answered = answers[currentQuestion] !== undefined;
    const progress = ((currentQuestion + 1) / totalQuestions) * 100;

    return (
      <div className="space-y-6">
        {/* Progress */}
        <div className="space-y-2">
          <div className="flex justify-between text-sm text-muted-foreground">
            <span>Question {currentQuestion + 1} of {totalQuestions}</span>
            <span>{Math.round(progress)}%</span>
          </div>
          <div className="h-2 rounded-full bg-secondary overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {/* Question */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <h3 className="text-lg font-semibold text-foreground">{question.question}</h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {question.options.map((option, idx) => (
              <button
                key={idx}
                onClick={() => handleAnswer(currentQuestion, idx)}
                disabled={answered}
                className={cn(
                  "relative p-4 text-left rounded-xl border-2 transition-all",
                  answered
                    ? idx === question.correct_index
                      ? "border-green-500 bg-green-50 dark:bg-green-900/20 text-green-900 dark:text-green-100"
                      : idx === answers[currentQuestion]
                      ? "border-destructive bg-destructive/10 text-destructive"
                      : "border-border bg-background"
                    : "border-border bg-background hover:border-primary/50 hover:bg-primary/5",
                )}
              >
                <span className="mr-3 font-medium text-primary">{String.fromCharCode(65 + idx)}.</span>
                <span>{option}</span>
                {answered && idx === question.correct_index && (
                  <Check className="absolute right-3 top-1/2 -translate-y-1/2 size-5 text-green-500" />
                )}
                {answered && idx === answers[currentQuestion] && idx !== question.correct_index && (
                  <X className="absolute right-3 top-1/2 -translate-y-1/2 size-5 text-destructive" />
                )}
              </button>
            ))}
          </div>

          {/* Explanation (shown after answering) */}
          {answered && (
            <div
              className="mt-4 rounded-lg border border-amber-200/30 dark:border-amber-800/30 bg-amber-50/50 dark:bg-amber-900/20 p-4"
            >
              <div className="flex gap-3">
                <AlertCircle className="size-5 shrink-0 text-amber-600 dark:text-amber-400" />
                <div className="text-sm text-amber-900 dark:text-amber-100">
                  <p className="font-medium">Explanation:</p>
                  <p className="mt-1">{question.explanation}</p>
                  <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                    Source: {question.source_ref}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Navigation */}
        <div className="flex justify-between">
          <button
            onClick={() => setCurrentQuestion((prev) => Math.max(prev - 1, 0))}
            disabled={currentQuestion === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-foreground hover:bg-secondary transition-colors disabled:opacity-50"
          >
            Previous
          </button>

          {currentQuestion === totalQuestions - 1 ? (
            <button
              onClick={handleSubmit}
              disabled={Object.keys(answers).length < totalQuestions}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-2 text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              Submit Quiz <Check className="size-4" />
            </button>
          ) : (
            <button
              onClick={() => setCurrentQuestion((prev) => prev + 1)}
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-foreground hover:bg-secondary transition-colors"
            >
              Next
            </button>
          )}
        </div>
      </div>
    );
  }

  // Results phase
  if (phase === "results") {
    const percentage = Math.round((score / totalQuestions) * 100);
    const passed = percentage >= 70;

    return (
      <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 text-center">
        {passed ? (
          <Trophy className="mx-auto size-20 text-yellow-500" />
        ) : (
          <AlertCircle className="mx-auto size-20 text-amber-500" />
        )}
        <h2 className="mt-4 text-2xl font-bold text-foreground">
          {passed ? "Great job!" : "Keep practicing!"}
        </h2>
        <div className="mt-4 text-4xl font-bold text-foreground">
          {score} / {totalQuestions} ({percentage}%)
        </div>
        <p className="mt-2 text-muted-foreground">
          {passed
            ? "You have a good grasp of this material!"
            : "Review the explanations and try again."}
        </p>

        <div className="mt-8 flex gap-3 justify-center">
          <button
            onClick={handleReview}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-6 py-2 text-foreground hover:bg-secondary transition-colors"
          >
            <ChevronRight className="size-4" /> Review Answers
          </button>
          <button
            onClick={handleRetake}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-2 text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <RefreshCw className="size-4" /> Retake Quiz
          </button>
        </div>
      </div>
    );
  }

  // Review phase
  if (phase === "review") {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-foreground">Review Answers</h2>
          <button
            onClick={handleBackToResults}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-foreground hover:bg-secondary transition-colors"
          >
            Back to Results
          </button>
        </div>

        <div className="space-y-6 max-h-[60vh] overflow-y-auto pr-2">
          {quiz.questions.map((question, qIdx) => {
            const userAnswer = answers[qIdx];
            const isCorrect = userAnswer === question.correct_index;

            return (
              <div
                key={qIdx}
                className={cn(
                  "rounded-2xl border p-6",
                  isCorrect ? "border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20" : "border-destructive/30 bg-destructive/10 dark:bg-destructive/10",
                )}
              >
                <div className="flex items-start gap-3">
                  <span className={cn("shrink-0 size-8 flex items-center justify-center rounded-full text-sm font-bold", isCorrect ? "bg-green-500 text-white" : "bg-destructive text-white")}>
                    {isCorrect ? <Check className="size-4" /> : <X className="size-4" />}
                  </span>
                  <div className="flex-1">
                    <h3 className="font-medium text-foreground">Q{qIdx + 1}. {question.question}</h3>
                    <div className="mt-3 space-y-2">
                      {question.options.map((option, oIdx) => (
                        <div
                          key={oIdx}
                          className={cn(
                            "flex items-center gap-2 px-3 py-2 rounded-lg text-sm",
                            oIdx === question.correct_index
                              ? "bg-green-50 dark:bg-green-900/30 text-green-900 dark:text-green-100"
                              : oIdx === userAnswer
                              ? "bg-destructive/10 dark:bg-destructive/20 text-destructive"
                              : "bg-background text-muted-foreground",
                          )}
                        >
                          <span className="font-medium">{String.fromCharCode(65 + oIdx)}.</span>
                          <span>{option}</span>
                          {oIdx === question.correct_index && (
                            <Check className="ml-auto size-4 text-green-500" />
                          )}
                          {oIdx === userAnswer && oIdx !== question.correct_index && (
                            <X className="ml-auto size-4 text-destructive" />
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 p-3 rounded-lg bg-background text-sm">
                      <p className="font-medium text-foreground">Explanation:</p>
                      <p className="mt-1 text-muted-foreground">{question.explanation}</p>
                      <p className="mt-1 text-xs text-muted-foreground">Source: {question.source_ref}</p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex gap-3 justify-center">
          <button
            onClick={handleRetake}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-2 text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <RefreshCw className="size-4" /> Retake Quiz
          </button>
          <button
            onClick={handleBackToResults}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-6 py-2 text-foreground hover:bg-secondary transition-colors"
          >
            Back to Results
          </button>
        </div>
      </div>
    );
  }

  return null;
}
