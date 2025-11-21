import express from "express";
import axios from "axios";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3001;
const RENIEC_API_TOKEN = process.env.RENIEC_API_TOKEN;

app.get('/api/reniec/:dni', async (req, res) => {
  try {
    const { dni } = req.params;

    if (!dni || dni.length !== 8 || !/^\d+$/.test(dni)) {
      return res.status(400).json({
        success: false,
        error: "El DNI debe contener exactamente 8 dígitos"
      });
    }

    if (!RENIEC_API_TOKEN) {
      return res.status(500).json({
        success: false,
        error: "Token de RENIEC no configurado"
      });
    }

    console.log(`Consultando DNI: ${dni}`);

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

    console.log("Consulta RENIEC exitosa");

    res.json({
      success: true,
      data: response.data
    });

  } catch (err) {
    console.error('Error consultando RENIEC:', err.message);
    
    if (err.response?.status === 401 || err.response?.status === 403) {
      return res.status(403).json({
        success: false,
        error: 'Token de RENIEC inválido o sin permisos'
      });
    }

    if (err.response?.status === 404) {
      return res.status(404).json({
        success: false,
        error: 'DNI no encontrado en la base de datos'
      });
    }

    res.status(500).json({
      success: false,
      error: 'Error consultando la API de RENIEC',
      details: err.message
    });
  }
});

app.get('/', (req, res) => {
  res.json({
    message: 'API RENIEC funcionando correctamente ✅',
    timestamp: new Date().toISOString(),
    endpoints: {
      reniec: 'GET /api/reniec/:dni'
    },
    status: {
      reniec_configured: !!RENIEC_API_TOKEN
    }
  });
});

app.listen(PORT, () => {
  console.log(`\n🚀 Servidor RENIEC corriendo en puerto ${PORT}`);
  console.log(`📍 URL: http://localhost:${PORT}`);
  console.log(`🆔 RENIEC configurado: ${!!RENIEC_API_TOKEN ? '✅' : '❌'}\n`);
});