import { useState, useCallback, useEffect } from "react";
import { Shuffle, RotateCcw, Check, X, ArrowLeft, ArrowRight, Brain } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Flashcard {
  id: string;
  front: string;
  back: string;
  position: number;
}

interface FlashcardsViewerProps {
  flashcards: Flashcard[];
  studySetId: string;
  userId: string;
}

export function FlashcardsViewer({ flashcards, studySetId, userId }: FlashcardsViewerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [shuffledIndices, setShuffledIndices] = useState<number[]>([]);
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [sessionComplete, setSessionComplete] = useState(false);
  const [knownCount, setKnownCount] = useState(0);
  const [unknownCount, setUnknownCount] = useState(0);

  // Initialize shuffled indices
  useEffect(() => {
    if (flashcards.length === 0) return;
    const indices = flashcards.map((_, i) => i);
    // Fisher-Yates shuffle
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    setShuffledIndices(indices);
    setCurrentIndex(0);
    setIsFlipped(false);
    setResults({});
    setSessionComplete(false);
    setKnownCount(0);
    setUnknownCount(0);
  }, [flashcards]);

  const currentCard = shuffledIndices.length > 0 ? flashcards[shuffledIndices[currentIndex]] : null;

  const handleFlip = useCallback(() => {
    setIsFlipped(true);
  }, []);

  const handleKnow = useCallback(async () => {
    if (!currentCard) return;
    setResults((prev) => ({ ...prev, [currentCard.id]: true }));
    setKnownCount((prev) => prev + 1);
    await nextCard();
  }, [currentCard]);

  const handleReview = useCallback(async () => {
    if (!currentCard) return;
    setResults((prev) => ({ ...prev, [currentCard.id]: false }));
    setUnknownCount((prev) => prev + 1);
    await nextCard();
  }, [currentCard]);

  const nextCard = useCallback(async () => {
    if (currentIndex < shuffledIndices.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setIsFlipped(false);
    } else {
      // Session complete - save to database
      await saveSession();
      setSessionComplete(true);
    }
  }, [currentIndex, shuffledIndices.length]);

  const saveSession = async () => {
    const sessionResults = Object.entries(results).map(([flashcard_id, known]) => ({
      flashcard_id,
      known,
    }));

    try {
      const { error } = await supabase.from("flashcard_sessions").insert({
        study_set_id: studySetId,
        user_id: userId,
        results: sessionResults,
        known_count: knownCount,
        unknown_count: unknownCount,
        completed_at: new Date().toISOString(),
      });
      if (error) {
        console.error("Failed to save flashcard session:", { code: error.code, message: error.message });
        toast.error("Could not save flashcard session");
      }
    } catch (error) {
      console.error("Failed to save flashcard session:", error);
      toast.error("Could not save flashcard session");
    }
  };

  const handleShuffle = useCallback(() => {
    const indices = flashcards.map((_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    setShuffledIndices(indices);
    setCurrentIndex(0);
    setIsFlipped(false);
    setResults({});
    setSessionComplete(false);
    setKnownCount(0);
    setUnknownCount(0);
  }, [flashcards]);

  const handleRestart = useCallback(() => {
    setCurrentIndex(0);
    setIsFlipped(false);
    setResults({});
    setSessionComplete(false);
    setKnownCount(0);
    setUnknownCount(0);
  }, []);

  if (flashcards.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
        <Brain className="mx-auto size-14 text-muted-foreground" />
        <h2 className="mt-5 text-lg font-semibold text-foreground">No flashcards yet</h2>
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted-foreground">
          Generate study material to create flashcards for this study set.
        </p>
      </div>
    );
  }

  if (sessionComplete) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6 text-center">
        <Brain className="mx-auto size-14 text-brand" />
        <h2 className="mt-4 text-xl font-semibold text-foreground">Session Complete!</h2>
        <p className="mt-2 text-muted-foreground">
          You reviewed {flashcards.length} flashcards.
        </p>
        <div className="mt-6 flex justify-center gap-4 text-sm">
          <span className="flex items-center gap-1.5 text-green-600 dark:text-green-400">
            <Check className="size-4" /> Known: {knownCount}
          </span>
          <span className="flex items-center gap-1.5 text-red-600 dark:text-red-400">
            <X className="size-4" /> Review: {unknownCount}
          </span>
        </div>
        <div className="mt-6 flex gap-3 justify-center">
          <button
            onClick={handleRestart}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <RotateCcw className="size-4" /> Review Again
          </button>
          <button
            onClick={handleShuffle}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-foreground hover:bg-secondary transition-colors"
          >
            <Shuffle className="size-4" /> Shuffle & Restart
          </button>
        </div>
      </div>
    );
  }

  if (!currentCard) return null;

  const progress = ((currentIndex + 1) / flashcards.length) * 100;

  return (
    <div className="space-y-6">
      {/* Progress */}
      <div className="space-y-2">
        <div className="flex justify-between text-sm text-muted-foreground">
          <span>Card {currentIndex + 1} of {flashcards.length}</span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div className="h-2 rounded-full bg-secondary overflow-hidden">
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Flashcard */}
      <div className="relative perspective-[1000px] min-h-[280px] sm:h-[320px]">
        <div
          className="w-full h-full transition-transform duration-500"
          style={{ transformStyle: "preserve-3d", transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)" }}
          onClick={!isFlipped ? handleFlip : undefined}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (!isFlipped && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              handleFlip();
            }
          }}
        >
          {/* Front */}
          <div
            className="absolute inset-0 backface-hidden"
            style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}
          >
            <p className="text-lg font-medium text-foreground whitespace-pre-wrap">{currentCard.front}</p>
            {!isFlipped && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5 text-xs text-muted-foreground animate-pulse">
                <RotateCcw className="size-4" />
                <span>Click to flip</span>
              </div>
            )}
          </div>

          {/* Back */}
          <div
            className="absolute inset-0 backface-hidden"
            style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
          >
            <p className="text-lg font-medium text-foreground whitespace-pre-wrap mb-6">{currentCard.back}</p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={handleReview}
                className="inline-flex items-center gap-2 rounded-lg border border-destructive bg-destructive/10 px-4 py-2 text-destructive hover:bg-destructive/20 transition-colors"
              >
                <X className="size-4" /> Review again
              </button>
              <button
                onClick={handleKnow}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                <Check className="size-4" /> Know it
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => {
            if (currentIndex > 0) {
              setCurrentIndex((prev) => prev - 1);
              setIsFlipped(false);
            }
          }}
          disabled={currentIndex === 0}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-foreground hover:bg-secondary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <ArrowLeft className="size-4" /> Previous
        </button>

        <div className="flex gap-2">
          <button
            onClick={handleShuffle}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-foreground hover:bg-secondary transition-colors"
            title="Shuffle cards"
          >
            <Shuffle className="size-4" />
          </button>
          <button
            onClick={handleRestart}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-foreground hover:bg-secondary transition-colors"
            title="Restart session"
          >
            <RotateCcw className="size-4" />
          </button>
        </div>

        <button
          onClick={() => {
            if (currentIndex < shuffledIndices.length - 1) {
              setCurrentIndex((prev) => prev + 1);
              setIsFlipped(false);
            }
          }}
          disabled={currentIndex === shuffledIndices.length - 1}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-foreground hover:bg-secondary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Next <ArrowRight className="size-4" />
        </button>
      </div>

      {/* Stats */}
      <div className="flex justify-center gap-4 text-sm">
        <span className="flex items-center gap-1.5 text-green-600 dark:text-green-400">
          <Check className="size-4" /> Known: {knownCount}
        </span>
        <span className="flex items-center gap-1.5 text-red-600 dark:text-red-400">
          <X className="size-4" /> Review: {unknownCount}
        </span>
      </div>
    </div>
  );
}
