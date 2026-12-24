import { useEffect, useState } from 'react';
import { api } from '../api.ts';

type Status = { enabled: boolean; model: string };

export function useAiStatus() {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    api<Status>('/ai/status').then(setStatus, () => setStatus(null));
  }, []);
  return status;
}

/** Says whether the AI is on, and what the LLM does compared with plain rules. */
export function AiNotice({ status, llm, rules }: { status: Status | null; llm: string; rules: string }) {
  if (!status) return null;
  return (
    <>
      {!status.enabled && (
        <div className="card notice" role="status">
          <strong>AI features are disabled.</strong> No API key is set. The rest of the portal works normally.
        </div>
      )}
      <p className="muted">
        <strong>LLM ({status.model}):</strong> {llm} <strong>Plain rules:</strong> {rules}
      </p>
    </>
  );
}
