const express = require('express');
const axios = require('axios');
const cors = require('cors');

// Inicialización
const app = express();
app.use(cors());

// Puerto dinámico para Railway
const PORT = process.env.PORT || 3001;

// Endpoint
app.get('/api/reniec/:dni', async (req, res) => {
  try {
    const { dni } = req.params;

    const response = await axios.get(
      `https://api.decolecta.com/v1/reniec/dni`,
      {
        params: { numero: dni },
        headers: {
          'Authorization': 'Bearer sk_11672.tJB7XRDDqLcHnrOMFEORNnhKJQV7amwz',
          'Content-Type': 'application/json'
        }
      }
    );

    res.json(response.data);
  } catch (err) {
    console.error('Error consultando la API:', err.message);
    res.status(500).json({ error: 'Error consultando la API' });
  }
});

// Iniciar servidor
app.listen(PORT, () => {
  console.log(`Servidor corriendo en puerto ${PORT}`);
});
