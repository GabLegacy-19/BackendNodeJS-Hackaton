import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import fs from 'fs'
import { createApiAIRouter } from './src/api_ai.js'
import { createWhatsAppRouter } from './src/whatsappapi.js'

dotenv.config()

function loadDotEnvFallback() {
  if (process.env.GEMINI_API_KEY) return
  try {
    const raw = fs.readFileSync('.env', 'utf8')
    raw.split(/\r?\n/).forEach((line) => {
      const l = line.trim()
      if (!l || l.startsWith('#')) return
      const m = line.match(/^([^=:#]+)\s*[:=]\s*(.*)$/)
      if (m) {
        const k = m[1].trim()
        const v = m[2].trim()
        if (!process.env[k]) process.env[k] = v
      }
    })
  } catch (e) {
    // ignore missing .env file
  }
}

loadDotEnvFallback()

const app = express()
app.use(cors())
app.use(express.json())

const PORT = Number(process.env.PORT || 3000)
const API_KEY = process.env.GEMINI_API_KEY
const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash'
const PROVIDER = (process.env.GEMINI_PROVIDER || (API_KEY?.startsWith('AQ.') ? 'google' : 'openai')).toLowerCase()
const API_URL = process.env.GEMINI_API_URL || null
const SYSTEM_PROMPT = process.env.GEMINI_SYSTEM_PROMPT || 'Eres un asistente técnico que responde únicamente a preguntas relacionadas con sistemas, programación y desarrollo. Si la pregunta no encaja en ese contexto, indica que no puedes ayudar con eso.'
const DEFAULT_MAX_TOKENS = Number(process.env.GEMINI_MAX_TOKENS || 200)
const DEFAULT_MAX_WORDS = Number(process.env.GEMINI_MAX_WORDS || 0)

app.get('/', (req, res) => {
  res.json({ ok: true, message: 'Nodo central iniciado', routes: ['/api-ai/query', '/whatsapp/send'] })
})

app.use('/api-ai', createApiAIRouter({
  apiKey: API_KEY,
  model: DEFAULT_MODEL,
  provider: PROVIDER,
  apiUrl: API_URL,
  systemPrompt: SYSTEM_PROMPT,
  defaultMaxTokens: DEFAULT_MAX_TOKENS,
  defaultMaxWords: DEFAULT_MAX_WORDS,
}))

app.use('/whatsapp', createWhatsAppRouter())

app.listen(PORT, () => console.log(`Server listening on port ${PORT}`))
