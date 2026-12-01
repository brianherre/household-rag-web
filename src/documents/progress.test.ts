import { describe, expect, it } from "vitest";

import { documentStatus } from "@/test/fixtures";

import { describeProgress, isSettled } from "./progress";

const failure = { code: "download_failed", message: "The manual could not be downloaded." };

describe("describeProgress", () => {
  it.each([
    ["queued", false, null, "Queued", "Not searchable yet.", "pending"],
    ["queued", true, null, "Update queued", "The previous version is still searchable.", "pending"],
    ["embedding", false, null, "Processing: Indexing", "Not searchable yet.", "working"],
    ["downloading", true, null, "Updating: Downloading", "The previous version is still searchable.", "working"],
    ["completed", true, null, "Ready", "Searchable.", "ready"],
    ["error", false, failure, "Failed", "The manual could not be downloaded.", "failed"],
    [
      "error",
      true,
      failure,
      "Update failed",
      "The manual could not be downloaded. The previous version is still searchable.",
      "failed",
    ],
  ] as const)("%s, searchable=%s", (state, searchable, error, label, detail, tone) => {
    expect(describeProgress(documentStatus("d", state, searchable, error))).toEqual({
      label,
      detail,
      tone,
    });
  });

  it("only completed and failed documents stop polling", () => {
    expect(isSettled(documentStatus("d", "completed", true))).toBe(true);
    expect(isSettled(documentStatus("d", "error", false, failure))).toBe(true);
    for (const state of ["queued", "downloading", "extracting", "chunking", "embedding"]) {
      expect(isSettled(documentStatus("d", state, true))).toBe(false);
    }
  });
});
