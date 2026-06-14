import express from 'express';
import multer from 'multer';
import { transcribirAudio } from '../controllers/audioController.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// Endpoint que recibe el archivo bajo el campo 'audio'
router.post('/transcribir', upload.single('audio'), transcribirAudio);

export default router;

// Para el controlador de transcripción, se asume que se está utilizando la biblioteca oficial de Google GenAI para Node.js, y que se ha configurado correctamente con las credenciales necesarias para acceder a la API de Gemini.
const ai = new GoogleGenAI();

export const transcribirAudio = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No se proporcionó ningún archivo de audio.' });
    }

    // Convertir el buffer del archivo a formato Base64
    const audioBase64 = req.file.buffer.toString('base64');

    // Llamada a la API usando Gemini 2.5 Flash
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        {
          inlineData: {
            mimeType: req.file.mimetype, // Ejemplo: 'audio/mp3', 'audio/wav', 'audio/webm'
            data: audioBase64
          }
        },
        { text: 'Transcribe este audio a texto de forma literal y exacta.' }
      ]
    });

    res.status(200).json({ transcripcion: response.text });
  } catch (error) {
    console.error('Error al transcribir:', error);
    res.status(500).json({ error: 'Error interno al procesar el audio.' });
  }
};