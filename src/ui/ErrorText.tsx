/** ErrorText shows a failed request's message. */
export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-red-700">
      {error instanceof Error ? error.message : 'Something went wrong.'}
    </p>
  );
}
