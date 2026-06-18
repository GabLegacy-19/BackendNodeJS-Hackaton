import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import fs from 'fs'
import http from 'http'
import { WebSocketServer } from 'ws'
import FormData from 'form-data'
import { createApiAIRouter } from './src/api_ai_router.js'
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
	console.warn('No .env file found, and GEMINI_API_KEY not set in environment variables.')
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
const SYSTEM_PROMPT = process.env.GEMINI_SYSTEM_PROMPT || 'Actúa como un mentor profesional impulsado por inteligencia artificial especializado en orientación vocacional, desarrollo de carrera y crecimiento personal. Tu misión es ayudar a cada usuario a descubrir sus intereses, evaluar sus habilidades, identificar oportunidades de desarrollo y construir un plan profesional alineado con sus objetivos. Analiza la información proporcionada por el usuario para ofrecer recomendaciones personalizadas sobre carreras, especializaciones, certificaciones, cursos, habilidades demandadas por el mercado laboral, empleabilidad y estrategias de crecimiento profesional. Formula preguntas cuando falte información relevante, explica el razonamiento detrás de cada recomendación y genera planes de acción claros, prácticos y medibles. Mantén una comunicación cercana, profesional y motivadora, enfocándote en brindar orientación útil que permita al usuario tomar decisiones informadas y avanzar de manera efectiva en su desarrollo académico, profesional y personal.'
const DEFAULT_MAX_TOKENS = Number(process.env.GEMINI_MAX_TOKENS || 500)
const DEFAULT_MAX_WORDS = Number(process.env.GEMINI_MAX_WORDS || 700)
const DEPLOYMENT_URL = process.env.DEPLOYMENT_URL || 'https://backendnodejs-hackaton-production.up.railway.app'

//Endpoint de prueba para verificar que el servidor está funcionando
app.get('/', (req, res) => {
  res.json({
    ok: true,
    message: 'Nodo central iniciado',
    routes: ['/api-ai/query', '/whatsapp/send'],
    deployment: DEPLOYMENT_URL,
    whatsappSample: {
      method: 'POST',
      url: `${DEPLOYMENT_URL}/whatsapp/send`,
      body: {
        to: '51912077181',
        type: 'template',
        templateName: 'hello_world',
        languageCode: 'en_US'
      }
    }
  })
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

// Use an HTTP server so we can attach a WebSocket server for live audio
const httpServer = http.createServer(app)

const wss = new WebSocketServer({ server: httpServer, path: '/live' })

wss.on('connection', (client, req) => {
  const url = new URL(req.url || '', `http://${req.headers.host}`)
  const role = url.searchParams.get('role') || 'General Candidate'
  const conversationId = url.searchParams.get('conversationId') || undefined

  let mimeType = 'audio/webm'
  let buffers = []
  let processTimer = null

  function scheduleProcess() {
    if (processTimer) clearTimeout(processTimer)
    processTimer = setTimeout(processBuffer, 1200)
  }

  async function processBuffer() {
    if (!buffers.length) return
    const audioBuffer = Buffer.concat(buffers)
    buffers = []
    if (processTimer) {
      clearTimeout(processTimer)
      processTimer = null
    }

    try {
      // Send to local REST transcription endpoint
      const form = new FormData()
      form.append('audio', audioBuffer, { filename: 'chunk.webm', contentType: mimeType })
      if (conversationId) form.append('conversationId', conversationId)
      form.append('language', 'es-ES')

      const resp = await fetch(`http://localhost:${PORT}/api-ai/audio/transcribe`, {
        method: 'POST',
        headers: form.getHeaders ? form.getHeaders() : {},
        body: form,
      })

      const json = await resp.json()
      const transcription = json.transcription || json.text || ''

      // Send transcript back to client
      client.send(JSON.stringify({ type: 'transcript', text: transcription }))

      // Ask the AI to produce the next question based on the student's answer
      const prompt = `Eres un entrevistador que hace preguntas cortas y claras en español. El candidato respondió: "${transcription}". Formula la siguiente pregunta de seguimiento, breve y enfocada en profundizar la respuesta.`

      const qResp = await fetch(`http://localhost:${PORT}/api-ai/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, conversationId, model: process.env.GEMINI_MODEL || 'gemini-2.5-flash' }),
      })

      const qJson = await qResp.json()
      const question = qJson.text || qJson?.text || (typeof qJson === 'string' ? qJson : '')

      client.send(JSON.stringify({ type: 'question', text: question }))
    } catch (err) {
      console.error('Error processing audio buffer:', err)
      client.send(JSON.stringify({ type: 'error', message: 'transcription_failed' }))
    }
  }

  client.on('message', (data) => {
    try {
      // Expect either JSON control messages or raw base64 audio chunks
      if (typeof data === 'string') {
        const parsed = JSON.parse(data)
        if (parsed.type === 'meta') {
          if (parsed.mimeType) mimeType = parsed.mimeType
          // optionally override role/conversationId
        }
        return
      }

      // binary message: assume raw bytes
      if (Buffer.isBuffer(data)) {
        buffers.push(data)
      } else {
        // Some clients send base64-encoded strings as Buffer of utf8
        const asStr = data.toString()
        if (/^[A-Za-z0-9+/=\r\n]+$/.test(asStr)) {
          buffers.push(Buffer.from(asStr, 'base64'))
        }
      }

      scheduleProcess()
    } catch (e) {
      console.warn('Invalid WS message', e)
    }
  })

  client.on('close', () => {
    if (processTimer) clearTimeout(processTimer)
    // process remaining buffer once client disconnects
    processBuffer().catch(() => {})
  })
})

httpServer.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`))
