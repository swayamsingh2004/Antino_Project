import { useEffect, useState } from 'react';
import { api } from '../api.ts';
import { AiNotice, useAiStatus } from './AiNotice.tsx';

type Result = { requirement: string; supported: boolean; quote: string | null };
type Files = { requirements: string[]; resumes: { file: string; name: string }[] };

export function ResumeScreening() {
  const status = useAiStatus();
  const [files, setFiles] = useState<Files | null>(null);
  const [results, setResults] = useState<Record<string, Result[]>>({}); // by file name
  const [busy, setBusy] = useState(''); // the file being screened
  const [error, setError] = useState('');

  useEffect(() => {
    api<Files>('/ai/resumes').then(setFiles, (problem) => setError(problem.message));
  }, []);

  async function screen(file: string) {
    setBusy(file);
    setError('');
    try {
      const result = await api<Result[]>(`/ai/resumes/${encodeURIComponent(file)}/screen`, 'POST');
      setResults((old) => ({ ...old, [file]: result }));
    } catch (problem) {
      setError((problem as Error).message);
    }
    setBusy('');
  }

  return (
    <section>
      <h1>Resume screening</h1>
      <AiNotice status={status} llm="compares each resume with the job requirements and picks a quote."
        rules="read the PDFs and check that every quote is really in the resume. If not, the requirement is marked not supported." />
      <p className="muted">This is a reading aid. Read the quotes before deciding. Results are not saved.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {files && (
        <div className="card">
          <h2>Job requirements</h2>
          <ol>{files.requirements.map((text) => <li key={text}>{text}</li>)}</ol>
        </div>
      )}
      {files?.resumes.map(({ file, name }) => {
        const result = results[file];
        return (
          <div className="card scroll" key={file}>
            <div className="row">
              <h2>{name}</h2>
              {result && <span>{result.filter((r) => r.supported).length} of {result.length} supported</span>}
              <button disabled={!status?.enabled || busy !== ''} onClick={() => screen(file)}>
                {busy === file ? 'Reading…' : result ? 'Screen again' : 'Screen'}
              </button>
            </div>
            {result && (
              <table>
                <thead><tr><th>Requirement</th><th>Result</th><th>Quote from the resume</th></tr></thead>
                <tbody>
                  {result.map((r) => (
                    <tr key={r.requirement}>
                      <td className="wrap">{r.requirement}</td>
                      <td><span className={`tag ${r.supported ? 'approved' : ''}`}>{r.supported ? 'Supported' : 'Not supported'}</span></td>
                      <td className="wrap">{r.quote}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        );
      })}
    </section>
  );
}
