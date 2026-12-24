import OpenAI from 'openai';
import { z } from 'zod';
import { HttpError } from '../errors.ts';

// The only file that talks to an LLM. Groq offers the same API as OpenAI, so the OpenAI
// library works with it. Another provider needs only different environment values.

export const aiEnabled = () => Boolean(process.env.GROQ_API_KEY);
export const aiModel = () => process.env.AI_MODEL || 'openai/gpt-oss-120b';

/**
 * Sends fixed instructions plus untrusted data, and returns an answer in the given shape.
 * The two are separate messages, so text from a user or a PDF never joins our instructions.
 */
export async function askForJson<T>(instructions: string, data: object, shape: z.ZodType<T>): Promise<T> {
  if (!aiEnabled()) throw new HttpError(503, 'AI features are disabled because no API key is set');
  const client = new OpenAI({
    apiKey: process.env.GROQ_API_KEY,
    baseURL: process.env.AI_BASE_URL || 'https://api.groq.com/openai/v1',
    timeout: 30_000,
    maxRetries: 2, // waits and tries again when the service is busy
  });

  try {
    const response = await client.chat.completions.create({
      model: aiModel(),
      temperature: 0, // the most repeatable answers
      reasoning_effort: 'medium',
      messages: [
        { role: 'system', content: instructions },
        { role: 'user', content: JSON.stringify(data) },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'answer', strict: true, schema: z.toJSONSchema(shape) },
      },
    });
    return shape.parse(JSON.parse(response.choices[0]?.message.content ?? ''));
  } catch (error) {
    console.error('AI request failed:', (error as Error).message);
    if (error instanceof OpenAI.RateLimitError) {
      throw new HttpError(503, 'The AI service is busy. Please try again in a minute');
    }
    throw new HttpError(502, 'The AI service did not give a usable answer. Please try again');
  }
}
