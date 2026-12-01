"use client";
/** Two steps: email, then the 8-digit code from the email. */
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";

import { PrivacyNotice } from "@/chat/PrivacyNotice";

import { useAuth } from "./AuthProvider";

const CODE_LENGTH = 8;

export function LoginForm() {
  const { state, requestCode, verifyCode } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (state.status === "signedIn" || state.status === "notMember") router.replace("/");
  }, [state.status, router]);

  async function run(action: () => Promise<void>) {
    setWorking(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setWorking(false);
    }
  }

  function onEmail(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await requestCode(email.trim());
      setStep("code");
    });
  }

  function onCode(event: FormEvent) {
    event.preventDefault();
    void run(() => verifyCode(email.trim(), code.trim()));
  }

  return (
    <div className="mx-auto mt-24 max-w-sm space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Household manuals</h1>
      {step === "email" ? (
        <form onSubmit={onEmail} className="space-y-3">
          <label htmlFor="email" className="block text-sm font-medium">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="w-full rounded border border-zinc-300 px-3 py-2"
          />
          <button
            type="submit"
            disabled={working || !email.trim()}
            className="w-full rounded bg-zinc-900 px-4 py-2 text-white disabled:opacity-40"
          >
            Email me a code
          </button>
        </form>
      ) : (
        <form onSubmit={onCode} className="space-y-3">
          <p className="text-sm text-zinc-600">We sent an {CODE_LENGTH}-digit code to {email}.</p>
          <label htmlFor="code" className="block text-sm font-medium">
            Code
          </label>
          <input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern={`\\d{${CODE_LENGTH}}`}
            maxLength={CODE_LENGTH}
            required
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
            className="w-full rounded border border-zinc-300 px-3 py-2 tracking-widest"
          />
          <button
            type="submit"
            disabled={working || code.length !== CODE_LENGTH}
            className="w-full rounded bg-zinc-900 px-4 py-2 text-white disabled:opacity-40"
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setStep("email");
              setCode("");
            }}
            className="text-sm underline"
          >
            Use a different email
          </button>
        </form>
      )}
      {error ? (
        <p role="alert" className="text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      <PrivacyNotice />
    </div>
  );
}
