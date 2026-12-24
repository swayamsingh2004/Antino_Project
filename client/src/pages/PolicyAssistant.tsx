import { useState, type FormEvent } from 'react';
import { api } from '../api.ts';
import { AiNotice, useAiStatus } from './AiNotice.tsx';

type Answer = { answer: string; section: string | null; quote: string | null };

export function PolicyAssistant() {
  const status = useAiStatus();
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState<(Answer & { question: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function ask(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setResult(null);
    try {
      setResult({ question, ...(await api<Answer>('/ai/policy', 'POST', { question })) });
    } catch (problem) {
      setError((problem as Error).message);
    }
    setBusy(false);
  }

  return (
    <section>
      <h1>Policy assistant</h1>
      <AiNotice status={status} llm="finds the section and writes the answer."
        rules={'check that the quote is really in that section. If not, the answer is "I don\'t know".'} />
      <form className="card" onSubmit={ask}>
        <label>
          Ask about the leave policy
          <input value={question} maxLength={500} required disabled={!status?.enabled}
            placeholder="How many sick days do I get?" onChange={(e) => setQuestion(e.target.value)} />
        </label>
        <button className="primary" disabled={!status?.enabled || busy}>{busy ? 'Reading the policy…' : 'Ask'}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {result && (
        <div className="card" role="status">
          <p className="muted">{result.question}</p>
          <p><strong>{result.answer}</strong></p>
          {result.section && (
            <>
              <p className="muted">From section {result.section}</p>
              <blockquote>{result.quote}</blockquote>
            </>
          )}
        </div>
      )}
    </section>
  );
}
