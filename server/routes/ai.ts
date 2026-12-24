import { Router } from 'express';
import { z } from 'zod';
import { requireHr } from '../access.ts';
import { aiEnabled, aiModel } from '../ai/client.ts';
import { answerPolicyQuestion } from '../ai/policy.ts';
import { getRequirements, listResumes, screenResume } from '../ai/resumes.ts';

export const aiRoutes = Router();

const questionBody = z.object({
  question: z.string('Enter a question').trim().min(1, 'Enter a question')
    .max(500, 'The question can be at most 500 characters'),
});

aiRoutes.get('/status', (_req, res) => {
  res.json({ enabled: aiEnabled(), model: aiModel() });
});

aiRoutes.post('/policy', async (req, res) => {
  const { question } = questionBody.parse(req.body);
  res.json(await answerPolicyQuestion(question));
});

aiRoutes.get('/resumes', requireHr, async (_req, res) => {
  res.json({ requirements: await getRequirements(), resumes: await listResumes() });
});

aiRoutes.post('/resumes/:file/screen', requireHr, async (req, res) => {
  res.json(await screenResume(String(req.params.file)));
});
