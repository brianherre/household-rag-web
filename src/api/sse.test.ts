import { describe, expect, it } from "vitest";

import { parseSse, type SseFrame } from "./sse";

function streamOf(...chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect(stream: ReadableStream<Uint8Array>): Promise<SseFrame[]> {
  const frames: SseFrame[] = [];
  for await (const frame of parseSse(stream)) frames.push(frame);
  return frames;
}

describe("parseSse", () => {
  it("reassembles an event split across network chunks", async () => {
    const frames = await collect(streamOf("event: run.sta", 'rted\ndata: {"a"', ": 1}\n", "\n"));
    expect(frames).toEqual([{ event: "run.started", data: '{"a": 1}' }]);
  });

  it("reads several events from one chunk", async () => {
    const frames = await collect(streamOf("event: a\ndata: 1\n\nevent: b\ndata: 2\n\n"));
    expect(frames).toEqual([
      { event: "a", data: "1" },
      { event: "b", data: "2" },
    ]);
  });

  it("ignores comment lines such as keep-alive pings", async () => {
    const frames = await collect(streamOf(": ping\n\nevent: a\n: ping\ndata: 1\n\n: ping\n\n"));
    expect(frames).toEqual([{ event: "a", data: "1" }]);
  });

  it("accepts CRLF line endings", async () => {
    expect(await collect(streamOf("event: a\r\ndata: 1\r\n\r\n"))).toEqual([{ event: "a", data: "1" }]);
  });

  it("joins multiple data lines with newlines", async () => {
    expect(await collect(streamOf("data: one\ndata: two\n\n"))).toEqual([
      { event: null, data: "one\ntwo" },
    ]);
  });

  it("discards an unterminated final event", async () => {
    const frames = await collect(streamOf("event: a\ndata: 1\n\nevent: b\ndata: 2\n"));
    expect(frames).toEqual([{ event: "a", data: "1" }]);
  });
});
