export const PRIVACY_TEXT =
  "Your conversations are private: other household members can't see them. " +
  "The person who runs this app can review conversation traces to improve it.";

export function PrivacyNotice({ className = "" }: { className?: string }) {
  return (
    <p role="note" className={`text-xs leading-relaxed text-zinc-500 ${className}`}>
      {PRIVACY_TEXT}
    </p>
  );
}
