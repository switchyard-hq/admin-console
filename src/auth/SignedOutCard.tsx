import type { ReactNode } from 'react';

interface SignedOutCardProps {
  title: string;
  /** Good news, such as "your password is set". */
  notice?: string | undefined;
  problem?: string | undefined;
  children: ReactNode;
}

/** SignedOutCard is the frame of the pages shown before anyone is signed in. */
export function SignedOutCard({ title, notice, problem, children }: SignedOutCardProps) {
  return (
    <main className="mx-auto mt-24 max-w-sm space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-lg font-semibold">{title}</h1>
      {notice && (
        <p role="status" className="text-sm text-emerald-700">
          {notice}
        </p>
      )}
      {problem && (
        <p role="alert" className="text-sm text-red-700">
          {problem}
        </p>
      )}
      {children}
    </main>
  );
}

/** SubmitButton sends the form of a SignedOutCard. */
export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="w-full rounded bg-slate-900 px-3 py-2 text-white disabled:opacity-50"
    >
      {children}
    </button>
  );
}
