import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import axios from 'axios'
import fs from 'fs'

dotenv.config()

// If dotenv didn't parse keys (e.g. .env uses ':'), do a small fallback parser.
function loadDotEnvFallback() {
	if (process.env.GEMINI_API_KEY) return
	try {
		const raw = fs.readFileSync('.env', 'utf8')
		raw.split(/\r?\n/).forEach((line) => {
			const l = line.trim()
			if (!l || l.startsWith('#')) return
			const m = l.match(/^([^=:#]+)\s*[:=]\s*(.*)$/)
			if (m) {
				const k = m[1].trim()
				const v = m[2].trim()
				if (!process.env[k]) process.env[k] = v
			}
		})
	} catch (e) {
		// ignore if no .env or unreadable
	}
}

loadDotEnvFallback()

const app = express()
app.use(cors())
app.use(express.json())

const PORT = process.env.PORT || 3000
const API_KEY = process.env.GEMINI_API_KEY
const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash'
const PROVIDER = (process.env.GEMINI_PROVIDER || (API_KEY?.startsWith('AQ.') ? 'google' : 'openai')).toLowerCase()
const API_URL = process.env.GEMINI_API_URL || null
const SYSTEM_PROMPT = process.env.GEMINI_SYSTEM_PROMPT || 'Eres un asistente técnico que responde únicamente a preguntas relacionadas con sistemas, programación y desarrollo. Si la pregunta no encaja en ese contexto, indica que no puedes ayudar con eso.'
const DEFAULT_MAX_TOKENS = Number(process.env.GEMINI_MAX_TOKENS || 200)
const DEFAULT_MAX_WORDS = Number(process.env.GEMINI_MAX_WORDS || 0)

app.get('/', (req, res) => res.json({ ok: true, provider: PROVIDER }))

app.post('/query', async (req, res) => {
	const prompt = req.body.prompt || req.query.prompt
	const model = req.body.model || req.query.model || DEFAULT_MODEL
	const max_tokens = Number(req.body.max_tokens || req.body.maxTokens || DEFAULT_MAX_TOKENS)
	const max_words = Number(req.body.max_words || req.body.maxWords || DEFAULT_MAX_WORDS)

	if (!prompt) return res.status(400).json({ error: 'missing prompt' })
	if (!API_KEY) return res.status(500).json({ error: 'missing GEMINI_API_KEY in environment' })

	const lengthInstruction = max_words > 0
		? `Por favor, responde en no más de ${max_words} palabras.`
		: max_tokens > 0
		? `Por favor, mantén la respuesta concisa y usa aproximadamente ${max_tokens} tokens.`
		: ''
	const finalPrompt = `${SYSTEM_PROMPT}\n\n${lengthInstruction}\n\n${prompt}`.trim()

	try {
		if (PROVIDER === 'google') {
			const url = API_URL || `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`
			const headers = {
				'Content-Type': 'application/json',
				'X-goog-api-key': API_KEY,
			}
			const body = {
				contents: [
					{
						parts: [{ text: finalPrompt }],
					},
				],
			}
			const resp = await axios.post(url, body, { headers })
			const data = resp.data
			const candidate = data?.candidates?.[0]
			let text = ''
			if (Array.isArray(candidate?.content)) {
				text = candidate.content.map((item) => item?.text || '').join('')
			} else if (candidate?.content?.parts) {
				text = candidate.content.parts.map((item) => item?.text || '').join('')
			} else if (typeof candidate?.content === 'string') {
				text = candidate.content
			} else if (candidate?.output) {
				text = candidate.output
			} else if (data?.output) {
				text = data.output
			} else if (data?.text) {
				text = data.text
			} else {
				text = JSON.stringify(data)
			}
			return res.json({ text })
		}

		const url = API_URL || 'https://api.openai.com/v1/chat/completions'
		const payload = {
			model,
			messages: [
				{ role: 'system', content: SYSTEM_PROMPT },
				{ role: 'user', content: prompt },
			],
			max_tokens,
		}
		const resp = await axios.post(url, payload, {
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${API_KEY}`,
			},
		})

		const data = resp.data
		const text = data?.choices?.[0]?.message?.content || data?.choices?.[0]?.text || data?.result || ''
		return res.json({ text })
	} catch (err) {
		const status = err?.response?.status || 500
		const data = err?.response?.data || { message: err.message }
		return res.status(status).json({ error: 'request-failed', details: data })
	}
})

app.listen(PORT, () => console.log(`Server listening on port ${PORT}`))
