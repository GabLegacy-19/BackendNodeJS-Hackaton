import express from "express";
import axios from "axios";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3001;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent";
const RENIEC_API_TOKEN = process.env.RENIEC_API_TOKEN;

// Ruta para Gemini
app.post("/api/gemini", async (req, res) => {
  try {
    const { prompt } = req.body;

    // Validación del prompt
    if (!prompt || typeof prompt !== 'string' || prompt.trim() === '') {
      return res.status(400).json({
        success: false,
        error: "El campo 'prompt' es requerido y debe ser un texto válido"
      });
    }

    if (!GEMINI_API_KEY) {
      console.error("API Key de Gemini no configurada");
      return res.status(500).json({
        success: false,
        error: "API Key de Gemini no configurada en el servidor"
      });
    }

    console.log("Consultando Gemini con prompt:", prompt.substring(0, 100) + "...");

    const response = await axios.post(
      `${GEMINI_API_URL}?key=${GEMINI_API_KEY}`,
      {
        contents: [
          {
            parts: [{ text: prompt }]
          }
        ]
      },
      {
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );

    const result =
      response.data.candidates?.[0]?.content?.parts?.[0]?.text ||
      "No se recibió respuesta del modelo.";

    console.log("Respuesta de Gemini recibida exitosamente");

    res.json({
      success: true,
      output: result
    });

  } catch (error) {
    console.error("Error completo de Gemini:", error?.response?.data || error.message);
    
    // Manejo de errores específicos
    if (error?.response?.status === 400) {
      return res.status(400).json({
        success: false,
        error: "Solicitud inválida a Gemini API",
        details: error?.response?.data
      });
    }

    if (error?.response?.status === 403) {
      return res.status(403).json({
        success: false,
        error: "API Key de Gemini inválida o sin permisos"
      });
    }

    res.status(500).json({
      success: false,
      error: "Error al procesar la consulta con Gemini",
      details: error?.message
    });
  }
});

// Ruta para RENIEC
app.get('/api/reniec/:dni', async (req, res) => {
  try {
    const { dni } = req.params;

    if (!RENIEC_API_TOKEN) {
      return res.status(500).json({
        success: false,
        error: "Token de RENIEC no configurado"
      });
    }

    const response = await axios.get(
      `https://api.decolecta.com/v1/reniec/dni`,
      {
        params: { numero: dni },
        headers: {
          'Authorization': `Bearer ${RENIEC_API_TOKEN}`,
          'Content-Type': 'application/json'
        }
      }
    );

    res.json(response.data);

  } catch (err) {
    console.error('Error consultando RENIEC:', err.message);
    res.status(500).json({
      success: false,
      error: 'Error consultando la API de RENIEC'
    });
  }
});

// Ruta de prueba
app.get('/', (req, res) => {
  res.json({
    message: 'API funcionando correctamente',
    endpoints: {
      gemini: 'POST /api/gemini',
      reniec: 'GET /api/reniec/:dni'
    },
    status: {
      gemini_configured: !!GEMINI_API_KEY,
      reniec_configured: !!RENIEC_API_TOKEN
    }
  });
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en puerto ${PORT}`);
  console.log(`Gemini configurado: ${!!GEMINI_API_KEY}`);
  console.log(`RENIEC configurado: ${!!RENIEC_API_TOKEN}`);
});