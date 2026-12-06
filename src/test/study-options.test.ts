import { describe, expect, it } from "vitest";

import { fileProblem, MAX_FILE_BYTES, mimeForFile, normalizeTitle, youtubeVideoId } from "@/lib/study-options";

describe("study set inputs", () => {
  it("normalizes titles by trimming whitespace and ignoring case", () => {
    expect(normalizeTitle("  Biology  ")).toBe("biology");
    expect(normalizeTitle("BIOLOGY")).toBe(normalizeTitle("biology"));
  });
  it("accepts only PDF, PPTX, DOCX and TXT uploads", () => {
    for (const name of ["a.pdf", "Deck.PPTX", "essay.docx", "notes.txt"]) {
      expect(mimeForFile(name)).not.toBeNull();
    }
    for (const name of ["photo.png", "old.doc", "slides.ppt", "archive.zip", "noextension"]) {
      expect(mimeForFile(name)).toBeNull();
      expect(fileProblem({ name, size: 10 })).not.toBeNull();
    }
  });

  it("rejects empty and oversized files", () => {
    expect(fileProblem({ name: "a.pdf", size: 0 })).not.toBeNull();
    expect(fileProblem({ name: "a.pdf", size: MAX_FILE_BYTES + 1 })).not.toBeNull();
    expect(fileProblem({ name: "a.pdf", size: MAX_FILE_BYTES })).toBeNull();
  });

  it("recognises YouTube video links and nothing else", () => {
    expect(youtubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeVideoId("https://youtu.be/dQw4w9WgXcQ?t=10")).toBe("dQw4w9WgXcQ");
    expect(youtubeVideoId("https://youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeVideoId("https://vimeo.com/12345")).toBeNull();
    expect(youtubeVideoId("https://notyoutube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(youtubeVideoId("javascript:alert(1)")).toBeNull();
    expect(youtubeVideoId("not a link")).toBeNull();
  });
});
