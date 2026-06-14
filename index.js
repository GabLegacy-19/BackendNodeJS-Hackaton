import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import fs from 'fs'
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

app.listen(PORT, () => console.log(`Server listening on port ${PORT}`))
