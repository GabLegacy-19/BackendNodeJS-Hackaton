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

    if (!GEMINI_API_KEY) {
      return res.status(500).json({
        success: false,
        error: "API Key de Gemini no configurada"
      });
    }

    const response = await axios.post(
      `${GEMINI_API_URL}?key=${GEMINI_API_KEY}`,
      {
        contents: [
          {
            parts: [{ text: prompt }]
          }
        ]
      }
    );

    const result =
      response.data.candidates?.[0]?.content?.parts?.[0]?.text ||
      "No se recibió respuesta del modelo.";

    res.json({
      success: true,
      output: result
    });

  } catch (error) {
    console.error("Error Gemini:", error?.response?.data || error.message);
    res.status(500).json({
      success: false,
      error: error?.response?.data || error.message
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

    res.json({
      success: true,
      data: response.data
    });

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
    }
  });
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});