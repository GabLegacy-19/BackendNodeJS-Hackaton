import express from 'express'
import axios from 'axios'
import multer from 'multer'
import pdf from 'pdf-parse'
import mammoth from 'mammoth'
import { randomUUID } from 'crypto'

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } })

export function createApiAIRouter(options = {}) {
  const {
    apiKey,
    model,
    provider,
    apiUrl,
    systemPrompt,
    defaultMaxTokens,
    defaultMaxWords,
  } = options

  const router = express.Router()
  const cvContextStore = new Map()

  async function extractTextFromFile(file) {
    const type = file.mimetype || ''
    const buffer = file.buffer

    if (type === 'application/pdf' || file.originalname?.toLowerCase().endsWith('.pdf')) {
      const data = await pdf(buffer)
      return { text: data.text.trim(), fileType: 'pdf' }
    }

    if (
      type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      file.originalname?.toLowerCase().endsWith('.docx')
    ) {
      const result = await mammoth.extractRawText({ buffer })
      return { text: result.value.trim(), fileType: 'docx' }
    }

    if (type === 'text/plain' || file.originalname?.toLowerCase().endsWith('.txt')) {
      return { text: buffer.toString('utf8').trim(), fileType: 'txt' }
    }

    throw new Error('unsupported_file_type')
  }

  function findJsonObject(raw) {
    const trimmed = raw.trim()
    const cleaned = trimmed
      .replace(/^```(?:json)?\s*\n?/i, '')
      .replace(/\n?```\s*$/, '')
      .replace(/^`|`$/g, '')
      .trim()
    try {
      return JSON.parse(cleaned)
    } catch (err) {
      const match = cleaned.match(/\{[\s\S]*\}/)
      if (match) {
        return JSON.parse(match[0])
      }
      throw err
    }
  }

  async function callLanguageModel(prompt, chosenModel, max_tokens) {
    if (!apiKey) throw new Error('missing_api_key')

    if (provider === 'google') {
      const url = apiUrl || `https://generativelanguage.googleapis.com/v1beta/models/${chosenModel}:generateContent`
      const headers = {
        'Content-Type': 'application/json',
        'X-goog-api-key': apiKey,
      }

      const body = {
        contents: [
          {
            parts: [
              { text: prompt }
            ]
          }
        ],
        generationConfig: {
          maxOutputTokens: max_tokens
        }
      }

      const resp = await axios.post(url, body, { headers })
      const data = resp.data
      const candidate = data?.candidates?.[0]
      let text = ''

      if (Array.isArray(candidate?.content?.parts)) {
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

      return text
    }

    const openAiUrl = apiUrl || 'https://api.openai.com/v1/chat/completions'
    const payload = {
      model: chosenModel,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt },
      ],
      max_tokens,
    }

    const resp = await axios.post(openAiUrl, payload, {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
    })

    const data = resp.data
    return data?.choices?.[0]?.message?.content || data?.choices?.[0]?.text || data?.result || ''
  }

  function extractProfileField(source, field, fallback) {
    const val = source?.[field]
    if (field === 'personalInfo') return (typeof val === 'object' && val !== null && !Array.isArray(val)) ? val : {}
    return Array.isArray(val) ? val : (fallback || [])
  }

  async function analyzeCvText(cvText, targetRole) {
    const truncatedText = cvText.length > 20000 ? cvText.slice(0, 20000) : cvText
    const targetContext = targetRole ? `El candidato busca el puesto: ${targetRole}.\n` : ''
    const prompt = `Eres un asistente experto en orientación profesional y análisis de currículums. Analiza el siguiente texto del CV y genera un JSON válido con DOS secciones:

1. "extractedProfile": datos estructurados extraídos del CV (deja arrays vacíos si no encuentras datos):
   - personalInfo: { fullName, email, phone, location, linkedIn, summary }
   - education: [{ institution, degree, field, startDate, endDate }]
   - experience: [{ company, position, startDate, endDate, description }]
   - skills: [string]
   - certifications: [{ name, issuer }]
   - languages: [{ language, level }]

2. "analysis": análisis de compatibilidad:
   - score: número entre 0 y 100
   - strengths: lista de 3 a 5 fortalezas detectadas
   - weaknesses: lista de 3 a 5 aspectos a mejorar
   - keywordsFound: lista de palabras clave presentes
   - keywordsMissing: lista de palabras clave relevantes que deberían incluirse
   - generalFeedback: retroalimentación general breve en español
   - atsFormattedCvAdvice: consejo concreto para mejorar el CV y pasar filtros ATS

${targetContext}
Texto del CV:
${truncatedText}

Responde SOLO con el JSON sin comentarios ni explicaciones adicionales.`

    const responseText = await callLanguageModel(prompt, model, 800)
    const parsed = findJsonObject(responseText)

    const hasNewFormat = parsed.extractedProfile && parsed.analysis
    const profile = hasNewFormat ? parsed.extractedProfile : {}
    const analysisData = hasNewFormat ? parsed.analysis : parsed

    return {
      extractedProfile: {
        personalInfo: extractProfileField(profile, 'personalInfo'),
        education: extractProfileField(profile, 'education'),
        experience: extractProfileField(profile, 'experience'),
        skills: extractProfileField(profile, 'skills'),
        certifications: extractProfileField(profile, 'certifications'),
        languages: extractProfileField(profile, 'languages'),
      },
      analysis: {
        score: Number(analysisData.score) || 0,
        strengths: Array.isArray(analysisData.strengths) ? analysisData.strengths : [],
        weaknesses: Array.isArray(analysisData.weaknesses) ? analysisData.weaknesses : [],
        keywordsFound: Array.isArray(analysisData.keywordsFound) ? analysisData.keywordsFound : [],
        keywordsMissing: Array.isArray(analysisData.keywordsMissing) ? analysisData.keywordsMissing : [],
        generalFeedback: String(analysisData.generalFeedback || '').trim(),
        atsFormattedCvAdvice: String(analysisData.atsFormattedCvAdvice || '').trim(),
      },
    }
  }

  router.get('/', (req, res) => {
    res.json({ ok: true, provider, model })
  })

  router.post('/query', async (req, res) => {
    let prompt = req.body.prompt || req.query.prompt
    const chosenModel = req.body.model || req.query.model || model
    const max_tokens = Number(req.body.max_tokens || req.body.maxTokens || defaultMaxTokens)
    const max_words = Number(req.body.max_words || req.body.maxWords || defaultMaxWords)
    const cvId = req.body.cvId || req.query.cvId

    if (!prompt) return res.status(400).json({ error: 'missing prompt' })
    if (!apiKey) return res.status(500).json({ error: 'missing GEMINI_API_KEY in environment' })

    if (cvId && cvContextStore.has(cvId)) {
      const cvContext = cvContextStore.get(cvId)
      const summary = cvContext?.analysis?.generalFeedback
      const advice = cvContext?.analysis?.atsFormattedCvAdvice
      const partialText = cvContext?.extractedText

      const contextChunks = [
        'Contexto del CV del candidato:',
        summary ? `Resumen: ${summary}` : null,
        advice ? `Recomendación ATS: ${advice}` : null,
        partialText ? `Extracto del CV: ${partialText.slice(0, 1200)}` : null,
      ].filter(Boolean).join('\n')

      if (contextChunks) {
        prompt = `${contextChunks}\n\n${prompt}`
      }
    }

    const lengthInstruction = max_words > 0
      ? `Por favor, responde en no más de ${max_words} palabras.`
      : max_tokens > 0
      ? `Por favor, mantén la respuesta concisa y usa aproximadamente ${max_tokens} tokens.`
      : ''

    const finalPrompt = `${systemPrompt}\n\n${lengthInstruction}\n\n${prompt}`.trim()

    try {
      const text = await callLanguageModel(finalPrompt, chosenModel, max_tokens)
      return res.json({ text })
    } catch (err) {
      const status = err?.response?.status || 500
      const data = err?.response?.data || { message: err.message }
      return res.status(status).json({ error: 'request-failed', details: data })
    }
  })

  router.post('/cv/upload', upload.single('file'), async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'missing_file', message: 'Se requiere un archivo CV para procesar.' })
    }

    try {
      const extracted = await extractTextFromFile(req.file)
      const targetRole = String(req.body.targetRole || '')
      const studentId = String(req.body.studentId || '') || undefined
      const { extractedProfile, analysis } = await analyzeCvText(extracted.text, targetRole)
      const cvId = randomUUID()
      const contextEntry = {
        id: cvId,
        fileName: req.file.originalname,
        fileType: extracted.fileType,
        mimeType: req.file.mimetype,
        targetRole,
        studentId,
        extractedText: extracted.text,
        extractedProfile,
        analysis,
        createdAt: new Date().toISOString(),
      }

      cvContextStore.set(cvId, contextEntry)

      return res.json({ ok: true, cvId, context: contextEntry })
    } catch (err) {
      if (err.message === 'unsupported_file_type') {
        return res.status(415).json({ error: 'unsupported_file_type', message: 'Tipo de archivo no soportado. Usa PDF, DOCX o TXT.' })
      }
      const message = err?.message || 'error_processing_cv'
      return res.status(500).json({ error: message, details: err?.response?.data || String(err) })
    }
  })

  router.post('/cv/text', async (req, res) => {
    const rawText = String(req.body.text || req.body.cvText || '').trim()
    if (!rawText) {
      return res.status(400).json({ error: 'missing_text', message: 'Se requiere el texto del CV para procesar.' })
    }

    try {
      const targetRole = String(req.body.targetRole || '')
      const studentId = String(req.body.studentId || '') || undefined
      const { extractedProfile, analysis } = await analyzeCvText(rawText, targetRole)
      const cvId = randomUUID()
      const contextEntry = {
        id: cvId,
        fileName: String(req.body.fileName || 'cv-text.txt'),
        fileType: 'text',
        mimeType: 'text/plain',
        targetRole,
        studentId,
        extractedText: rawText,
        extractedProfile,
        analysis,
        createdAt: new Date().toISOString(),
      }

      cvContextStore.set(cvId, contextEntry)

      return res.json({ ok: true, cvId, context: contextEntry })
    } catch (err) {
      const message = err?.message || 'error_processing_cv'
      return res.status(500).json({ error: message, details: err?.response?.data || String(err) })
    }
  })

  router.get('/cv/:cvId', (req, res) => {
    const cvId = req.params.cvId
    const context = cvContextStore.get(cvId)
    if (!context) {
      return res.status(404).json({ error: 'cv_not_found', message: 'No se encontró el CV en el contexto en memoria.' })
    }
    return res.json({ ok: true, context })
  })

  router.get('/cv', (req, res) => {
    const studentId = req.query.studentId
    const entries = Array.from(cvContextStore.values())
      .filter((entry) => !studentId || entry.studentId === studentId)
      .map((entry) => ({
        id: entry.id,
        fileName: entry.fileName,
        fileType: entry.fileType,
        targetRole: entry.targetRole,
        createdAt: entry.createdAt,
      }))

    return res.json({ ok: true, cvs: entries })
  })

  return router
}
