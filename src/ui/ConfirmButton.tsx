import { useState } from 'react';

interface ConfirmButtonProps {
  label: string;
  /** The question asked before acting, for example "Revoke key laptop?". */
  question: string;
  onConfirm: () => void;
  disabled?: boolean;
  /** Green instead of red, for a change that lets something happen rather than ends it. */
  positive?: boolean;
}

/** ConfirmButton asks before a change that cannot be undone. */
export function ConfirmButton({
  label,
  question,
  onConfirm,
  disabled,
  positive = false,
}: ConfirmButtonProps) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setAsking(true);
        }}
        className={`text-sm hover:underline disabled:opacity-50 ${positive ? 'text-emerald-700' : 'text-red-700'}`}
      >
        {label}
      </button>
    );
  }
  return (
    <span role="group" aria-label={question} className="inline-flex items-center gap-2 text-sm">
      <span>{question}</span>
      <button
        type="button"
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
        className={`rounded px-2 py-0.5 text-white ${positive ? 'bg-emerald-700' : 'bg-red-700'}`}
      >
        Confirm
      </button>
      <button
        type="button"
        onClick={() => {
          setAsking(false);
        }}
        className="text-slate-600"
      >
        Cancel
      </button>
    </span>
  );
}
