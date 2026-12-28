import { GoogleGenAI, ThinkingLevel } from '@google/genai'
import { createClient } from '@supabase/supabase-js'
import { firstAnswer } from './_models.js'
import { buildPrompt, type Prompt } from './_prompt.js'
import { readReply, replyJsonSchema, requestSchema } from './_schema.js'

const MAX_BODY = 4 * 1024 * 1024

interface Services {
  /** The email of the signed-in person, or null when the token is not valid. */
  verify(token: string): Promise<string | null>
  ask(prompt: Prompt): Promise<string>
  /** Emails that may use the AI, separated by commas. */
  allowed(): string
}

const json = (status: number, body: object) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
const parse = (raw: string): unknown => {
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function createHandler({ verify, ask, allowed }: Services) {
  return async function POST(request: Request): Promise<Response> {
    if (Number(request.headers.get('content-length')) > MAX_BODY) return json(413, { error: 'too_large' })

    const token = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1]
    const email = token ? await verify(token).catch(() => null) : null
    if (email === null) return json(401, { error: 'signed_out' })
    const guests = allowed().split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
    if (!guests.includes(email.toLowerCase())) return json(403, { error: 'not_allowed' })

    const raw = await request.text()
    if (raw.length > MAX_BODY) return json(413, { error: 'too_large' })
    const body = requestSchema.safeParse(parse(raw))
    if (!body.success) return json(400, { error: 'bad_request' })

    try {
      return json(200, readReply(await ask(buildPrompt(body.data)), body.data))
    } catch (error) {
      // The reason only: what the person said stays out of the logs.
      const { name, status } = error as { name?: string; status?: number }
      console.error('interpret failed', name, status ?? '')
      return json(502, { error: 'ai_unavailable' })
    }
  }
}

async function verify(token: string): Promise<string | null> {
  const supabase = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await supabase.auth.getUser(token)
  return error ? null : (data.user.email ?? '')
}

export async function askGemini({ system, context, text, audio }: Prompt): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! })
  const ask = async (model: string, abortSignal: AbortSignal) => (await ai.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: [
          { text: `Context:\n${context}` },
          ...(text ? [{ text: `What the person said:\n${text}` }] : []),
          ...(audio ? [{ text: 'What the person said, as audio:' }, { inlineData: { mimeType: audio.mime, data: audio.base64 } }] : []),
        ],
      },
    ],
    config: {
      systemInstruction: system,
      responseMimeType: 'application/json',
      responseJsonSchema: replyJsonSchema,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      abortSignal,
    },
  })).text ?? ''
  return firstAnswer(process.env.GEMINI_MODEL ?? '', ask)
}

export const POST = createHandler({ verify, ask: askGemini, allowed: () => process.env.ALLOWED_EMAILS ?? '' })
