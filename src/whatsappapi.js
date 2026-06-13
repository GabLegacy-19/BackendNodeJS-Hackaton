import express from 'express'

export function createWhatsAppRouter() {
  const router = express.Router()

  router.get('/status', (req, res) => {
    res.json({ ok: true, service: 'whatsapp', message: 'WhatsApp API placeholder listo' })
  })

  router.post('/send', async (req, res) => {
    const { phone, message } = req.body
    if (!phone || !message) {
      return res.status(400).json({ error: 'phone and message are required' })
    }

    // Aquí puedes integrar la API de WhatsApp que elijas, por ejemplo Twilio, Vonage, Telegram, o la API oficial de WhatsApp Business.
    // Por ahora devolvemos un mock que permite extender el módulo sin tocar el index.
    return res.json({ ok: true, phone, message, status: 'queued', note: 'Implementa el proveedor de WhatsApp deseado en src/whatsappapi.js' })
  })

  return router
}
