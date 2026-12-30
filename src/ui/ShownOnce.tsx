import { useState } from 'react';

interface ShownOnceProps {
  title: string;
  /** What to copy: a key or a link that cannot be shown again. */
  secret: string;
  onDismiss: () => void;
}

/** ShownOnce shows a new secret until its reader says they have saved it. */
export function ShownOnce({ title, secret, onDismiss }: ShownOnceProps) {
  const [copied, setCopied] = useState(false);
  return (
    <div role="status" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-4">
      <p className="font-medium">{title}</p>
      <code className="block rounded bg-white px-3 py-2 font-mono text-sm break-all">{secret}</code>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(secret).then(() => {
              setCopied(true);
            });
          }}
          className="rounded bg-slate-900 px-3 py-1.5 text-white"
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
        <button type="button" onClick={onDismiss} className="rounded px-3 py-1.5 text-slate-700">
          I have saved it
        </button>
      </div>
    </div>
  );
}
