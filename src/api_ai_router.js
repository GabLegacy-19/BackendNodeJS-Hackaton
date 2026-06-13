import express from 'express'
import axios from 'axios'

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

  router.get('/', (req, res) => {
    res.json({ ok: true, provider, model })
  })

  router.post('/query', async (req, res) => {
    const prompt = req.body.prompt || req.query.prompt
    const chosenModel = req.body.model || req.query.model || model
    const max_tokens = Number(req.body.max_tokens || req.body.maxTokens || defaultMaxTokens)
    const max_words = Number(req.body.max_words || req.body.maxWords || defaultMaxWords)

    if (!prompt) return res.status(400).json({ error: 'missing prompt' })
    if (!apiKey) return res.status(500).json({ error: 'missing GEMINI_API_KEY in environment' })

    const lengthInstruction = max_words > 0
      ? `Por favor, responde en no más de ${max_words} palabras.`
      : max_tokens > 0
      ? `Por favor, mantén la respuesta concisa y usa aproximadamente ${max_tokens} tokens.`
      : ''

    const finalPrompt = `${systemPrompt}\n\n${lengthInstruction}\n\n${prompt}`.trim()

    try {
      if (provider === 'google') {
        const url = apiUrl || `https://generativelanguage.googleapis.com/v1beta/models/${chosenModel}:generateContent`
        const headers = {
          'Content-Type': 'application/json',
          'X-goog-api-key': apiKey,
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
      const text = data?.choices?.[0]?.message?.content || data?.choices?.[0]?.text || data?.result || ''
      return res.json({ text })
    } catch (err) {
      const status = err?.response?.status || 500
      const data = err?.response?.data || { message: err.message }
      return res.status(status).json({ error: 'request-failed', details: data })
    }
  })

  return router
}
