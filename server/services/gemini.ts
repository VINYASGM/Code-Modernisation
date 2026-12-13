import { GoogleGenAI } from '@google/genai';
import type { ServerConfig } from '../config.ts';

export function createGeminiClient(config: ServerConfig): GoogleGenAI | null {
  if (!config.geminiApiKey) return null;
  return new GoogleGenAI({ apiKey: config.geminiApiKey });
}

export async function generateGeminiJson<T>(params: {
  config: ServerConfig;
  systemInstruction: string;
  prompt: string;
}): Promise<T | null> {
  const client = createGeminiClient(params.config);
  if (!client) return null;

  const response = await client.models.generateContent({
    model: params.config.geminiModel,
    contents: params.prompt,
    config: {
      systemInstruction: params.systemInstruction,
      responseMimeType: 'application/json',
      temperature: 0.1,
    },
  });

  const text = response.text?.trim();
  if (!text) return null;

  // Strip optional markdown code fences if returned despite responseMimeType
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  return JSON.parse(cleaned) as T;
}

export async function generateGeminiText(params: {
  config: ServerConfig;
  systemInstruction: string;
  prompt: string;
}): Promise<string | null> {
  const client = createGeminiClient(params.config);
  if (!client) return null;

  const response = await client.models.generateContent({
    model: params.config.geminiModel,
    contents: params.prompt,
    config: {
      systemInstruction: params.systemInstruction,
      temperature: 0.1,
    },
  });

  const text = response.text?.trim();
  if (!text) return null;

  return text
    .replace(/^```(?:go)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}
