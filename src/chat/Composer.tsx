"use client";
import { type FormEvent, type KeyboardEvent, useState } from "react";

const MAX_CHARS = 8000;

export function Composer({
  disabled,
  onSend,
}: {
  disabled: boolean;
  onSend: (text: string) => void;
}) {
  const [text, setText] = useState("");

  function submit() {
    const message = text.trim();
    if (disabled || !message) return;
    setText("");
    onSend(message);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    submit();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex gap-2 border-t border-zinc-200 bg-white p-3">
      <label htmlFor="composer" className="sr-only">
        Message
      </label>
      <textarea
        id="composer"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        disabled={disabled}
        maxLength={MAX_CHARS}
        rows={2}
        placeholder="Ask about one of your manuals…"
        className="flex-1 resize-none rounded border border-zinc-300 px-3 py-2 disabled:bg-zinc-100"
      />
      <button
        type="submit"
        disabled={disabled || !text.trim()}
        className="rounded bg-zinc-900 px-4 py-2 text-white disabled:opacity-40"
      >
        Send
      </button>
    </form>
  );
}
