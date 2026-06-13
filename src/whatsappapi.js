import express from 'express'
import axios from 'axios'

const API_VERSION = process.env.WHATSAPP_API_VERSION || 'v25.0'
const WHATSAPP_BASE_URL = `https://graph.facebook.com/${API_VERSION}`

function getWhatsAppConfig() {
  return {
    token: process.env.WHATSAPP_TOKEN?.trim(),
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID?.trim(),
  }
}

export function createWhatsAppRouter() {
  const router = express.Router()

  router.get('/', (req, res) => {
    res.json({ ok: true, message: 'WhatsApp API router', version: API_VERSION })
  })

  router.get('/config', (req, res) => {
    const config = getWhatsAppConfig()
    res.json({
      ok: true,
      configured: Boolean(config.token && config.phoneNumberId),
      hasToken: Boolean(config.token),
      hasPhoneNumberId: Boolean(config.phoneNumberId),
      phoneNumberId: config.phoneNumberId || null,
    })
  })

  router.post('/send', async (req, res) => {
    const { token: WHATSAPP_TOKEN, phoneNumberId: PHONE_NUMBER_ID } = getWhatsAppConfig()

    if (!WHATSAPP_TOKEN || !PHONE_NUMBER_ID) {
      return res.status(500).json({
        error: 'missing_whatsapp_configuration',
        message: 'Set WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID in environment variables.',
      })
    }

    const {
      to,
      type,
      templateName,
      languageCode = 'en_US',
      text,
      preview_url = false,
    } = req.body

    if (!to) {
      return res.status(400).json({ error: 'missing_to', message: 'El campo "to" es requerido.' })
    }

    if (!type) {
      return res.status(400).json({
        error: 'missing_type',
        message: 'El campo "type" es requerido. Use "template" o "text".',
      })
    }

    const payload = {
      messaging_product: 'whatsapp',
      to: String(to),
      type,
    }

    if (type === 'template') {
      if (!templateName) {
        return res.status(400).json({
          error: 'missing_templateName',
          message: 'El campo "templateName" es requerido para los mensajes de plantilla.',
        })
      }

      payload.template = {
        name: templateName,
        language: {
          code: languageCode,
        },
      }
    } else if (type === 'text') {
      if (!text) {
        return res.status(400).json({
          error: 'missing_text',
          message: 'El campo "text" es requerido para los mensajes de texto.',
        })
      }

      payload.text = {
        body: String(text),
        preview_url: Boolean(preview_url),
      }
    } else {
      return res.status(400).json({
        error: 'invalid_type',
        message: 'El campo "type" solo puede ser "template" o "text".',
      })
    }

    try {
      const url = `${WHATSAPP_BASE_URL}/${PHONE_NUMBER_ID}/messages`
      const response = await axios.post(url, payload, {
        headers: {
          Authorization: `Bearer ${WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json',
        },
      })

      return res.json({ ok: true, payload, whatsappResponse: response.data })
    } catch (err) {
      const status = err?.response?.status || 500
      const details = err?.response?.data || { message: err.message }
      return res.status(status).json({ error: 'whatsapp_request_failed', details })
    }
  })

  return router
}
