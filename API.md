# API Documentation — BackendNodeJS-Hackaton

> Backend del MVP para mejorar la empleabilidad de alumnos UTP.
> Mentor IA profesional + análisis de CV + notificaciones WhatsApp.

---

## Base URL

```
https://backendnodejs-hackaton-production.up.railway.app
```

En desarrollo local:

```
http://localhost:3000
```

## Headers generales

| Header | Valor | ¿Obligatorio? |
|--------|-------|:------------:|
| `Content-Type` | `application/json` (excepto upload de CV) | Sí |
| `Accept` | `application/json` | No |

> No requiere autenticación vía headers. La API Key de Gemini/OpenAI va en variable de entorno del servidor.

## Formato de respuestas

**Éxito:**
```json
{
  "ok": true,
  "...": "..."
}
```

**Error:**
```json
{
  "error": "codigo_error",
  "message": "Descripción legible",
  "details": {}
}
```

Errores HTTP comunes: `400` (bad request), `404` (not found), `415` (unsupported media), `500` (server error).

---

## Endpoints

---
 
### 1. Health Check

```
GET /
```

Devuelve el estado del servidor y las rutas disponibles.

**Response `200`:**

```json
{
  "ok": true,
  "message": "Nodo central iniciado",
  "routes": [
    "/api-ai/query",
    "/whatsapp/send"
  ],
  "deployment": "https://backendnodejs-hackaton-production.up.railway.app",
  "whatsappSample": {
    "method": "POST",
    "url": "https://backendnodejs-hackaton-production.up.railway.app/whatsapp/send",
    "body": {
      "to": "51912077181",
      "type": "template",
      "templateName": "hello_world",
      "languageCode": "en_US"
    }
  }
}
```

---

## Router: `/api-ai`

Todas las rutas bajo este prefijo interactúan con el modelo de IA (Gemini / OpenAI).

---

### 2. Info del provider

```
GET /api-ai
```

**Response `200`:**

```json
{
  "ok": true,
  "provider": "google",
  "model": "gemini-2.5-flash"
}
```

---

### 3. Chat con mentor IA

```
POST /api-ai/query
```

Envía un prompt al mentor IA. Soporta adjuntar contexto de un CV previamente analizado mediante `cvId`.

#### Body (JSON)

| Campo | Tipo | Requerido | Default | Descripción |
|-------|------|:---------:|---------|-------------|
| `prompt` | `string` | **Sí** | — | Texto de la consulta para la IA |
| `model` | `string` | No | `gemini-2.5-flash` | Modelo a usar (según provider) |
| `max_tokens` | `number` | No | `500` | Máximo de tokens en la respuesta |
| `maxTokens` | `number` | No | `500` | Alias de `max_tokens` |
| `max_words` | `number` | No | `700` | Máximo de palabras (tiene prioridad sobre `max_tokens`) |
| `maxWords` | `number` | No | `700` | Alias de `max_words` |
| `cvId` | `string` | No | — | ID de un CV analizado previamente para inyectar contexto |

> También acepta `prompt`, `model`, `cvId`, `max_tokens`, `max_words` como **query params** (para GET no aplica; solo POST).

#### Comportamiento con `cvId`

Si se envía un `cvId` válido, el prompt se enriquece automáticamente con:
- Resumen del análisis (`generalFeedback`)
- Recomendación ATS (`atsFormattedCvAdvice`)
- Extracto del CV (primeros ~1200 caracteres)

Esto permite hacer preguntas contextuales como _"¿Qué habilidades debería reforzar según mi CV?"_.

#### Ejemplo de request

```bash
curl -X POST https://.../api-ai/query \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "¿Qué habilidades técnicas me recomiendas aprender para destacar como desarrollador backend?",
    "max_words": 300
  }'
```

**Response `200`:**

```json
{
  "text": "Como mentor profesional, te recomiendo enfocarte en... [respuesta de la IA]"
}
```

**Errores:**

| Código | HTTP | Causa |
|--------|:----:|-------|
| `missing prompt` | 400 | No se envió `prompt` |
| `missing GEMINI_API_KEY in environment` | 500 | API Key no configurada en el servidor |
| `request-failed` | 500 | Error al llamar al modelo de IA |

---

### 4. Transcribir audio a texto

```
POST /api-ai/audio/transcribe
```

Envía un archivo de audio para transcripción y opcionalmente conserva el contexto de la conversación.

#### Content-Type

```
multipart/form-data
```

#### Campos del formulario

| Campo | Tipo | Requerido | Descripción |
|-------|------|:---------:|-------------|
| `audio` | `file` | **Sí** | Archivo de audio a transcribir (mp3, wav, webm, ogg, flac) |
| `conversationId` | `string` | No | Id de conversación para conservar el historial entre audio y texto |
| `language` | `string` | No | Código de idioma para la transcripción (ej: `es-ES`, `en-US`) |
| `model` | `string` | No | Modelo de transcripción (ej: `whisper-1` para OpenAI) |

**Response `200`:**

```json
{
  "ok": true,
  "transcription": "Texto transcrito del audio...",
  "conversationId": "uuid-de-conversacion",
  "fileName": "voz.mp3",
  "mimeType": "audio/mp3"
}
```

**Errores:**

| Código | HTTP | Causa |
|--------|:----:|-------|
| `missing_audio` | 400 | No se envió archivo en el campo `audio` |
| `transcription_failed` | 500 | No se pudo generar la transcripción |
| `unsupported_provider` | 400 | El proveedor actual no soporta transcripción de audio |

---

### 5. Entrevista de voz en tiempo real (WebSocket)

```
WebSocket: ws://<HOST>/live
```

Conexión en tiempo real para conducir una entrevista hablada sin pasos manuales de "enviar". El cliente envía fragmentos de audio al servidor; el backend los agrupa (ventana ~1.2s), llama internamente a `POST /api-ai/audio/transcribe` para obtener la transcripción y luego solicita al modelo la siguiente pregunta vía `POST /api-ai/query`. El servidor reenvía transcripciones y preguntas al cliente por WebSocket.

Query params (opcional):
- `role`: string — nombre del rol o contexto (ej: `Entrevistador`).
- `conversationId`: string — id para mantener contexto entre mensajes.

Mensajes desde el cliente:
- `meta` (JSON): { "type": "meta", "mimeType": "audio/webm" } — configura metadata opcional.
- audio chunks: enviar como mensajes binarios (raw bytes) o como strings base64 con el contenido del audio.

Mensajes enviados por el servidor (JSON):
- `{ "type": "transcript", "text": "..." }` — transcripción parcial/final del fragmento.
- `{ "type": "question", "text": "..." }` — pregunta generada por la IA para que el estudiante responda.
- `{ "type": "error", "message": "..." }` — errores (transcripción/AI).

Comportamiento y recomendaciones:
- El servidor agrupa y procesa fragmentos en ventanas cortas (~1.2s) para balancear latencia y calidad. Esto introduce una latencia típica de 1–2s por fragmento.
- La transcripción se realiza usando el endpoint `POST /api-ai/audio/transcribe` con `multipart/form-data` (campo `audio`).
- `conversationId` se usa para mantener historial de conversación e inyectarlo en prompts cuando corresponda.
- Requiere `GEMINI_API_KEY` y configuración del proveedor para que la generación y transcripción funcionen.

Ejemplo mínimo (browser):

```javascript
// conectar
const ws = new WebSocket('ws://localhost:3000/live?conversationId=test1')
ws.addEventListener('message', e => {
  const msg = JSON.parse(e.data)
  if (msg.type === 'transcript') console.log('transcript', msg.text)
  if (msg.type === 'question') console.log('question', msg.text)
})

ws.addEventListener('open', () => {
  // opcional: indicar tipo de audio
  ws.send(JSON.stringify({ type: 'meta', mimeType: 'audio/webm' }))

  navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
    const mr = new MediaRecorder(stream, { mimeType: 'audio/webm' })
    mr.ondataavailable = ev => {
      if (ev.data && ev.data.size) {
        ev.data.arrayBuffer().then(buf => ws.send(buf))
      }
    }
    mr.start(250) // enviar fragmentos cada 250ms
  })
})
```


### 6. Subir y analizar CV (archivo)

```
POST /api-ai/cv/upload
```

Sube un archivo de CV en formato PDF, DOCX o TXT y lo analiza con IA. El texto se extrae automáticamente.

#### Content-Type

```
multipart/form-data
```

#### Campos del formulario

| Campo | Tipo | Requerido | Descripción |
|-------|------|:---------:|-------------|
| `file` | `file` | **Sí** | Archivo del CV (PDF, DOCX o TXT, máx. 15 MB) |
| `targetRole` | `string` | No | Puesto al que aspira el candidato (ej: "Backend Developer") |
| `studentId` | `string` | No | Identificador del alumno (para filtrar CVs después) |

**Response `200`:**

```json
{
  "ok": true,
  "cvId": "uuid-del-cv",
  "context": {
    "id": "uuid-del-cv",
    "fileName": "cv_juan.pdf",
    "fileType": "pdf",
    "mimeType": "application/pdf",
    "targetRole": "Backend Developer",
    "studentId": "alumno123",
    "extractedText": "Texto completo extraído del CV...",
    "extractedProfile": {
      "personalInfo": {
        "fullName": "Juan Pérez",
        "email": "juan@email.com",
        "phone": "+51912345678",
        "location": "Lima, Perú",
        "linkedIn": "linkedin.com/in/juanperez",
        "summary": "Desarrollador backend con 3 años de experiencia..."
      },
      "education": [
        { "institution": "UTP", "degree": "Ingeniería de Sistemas", "field": "Sistemas", "startDate": "2020", "endDate": "2024" }
      ],
      "experience": [
        { "company": "TechCorp", "position": "Backend Developer", "startDate": "2023", "endDate": "2026", "description": "Desarrollo de APIs REST..." }
      ],
      "skills": ["Node.js", "JavaScript", "PostgreSQL", "Docker"],
      "certifications": [],
      "languages": [{ "language": "Español", "level": "Nativo" }, { "language": "Inglés", "level": "Intermedio" }]
    },
    "analysis": {
      "score": 78,
      "strengths": [
        "Experiencia en Node.js",
        "Manejo de bases de datos SQL",
        "Trabajo en equipo"
      ],
      "weaknesses": [
        "Falta experiencia con cloud (AWS/GCP)",
        "No menciona metodologías ágiles",
        "CV sin palabras clave del sector"
      ],
      "keywordsFound": [
        "Node.js",
        "JavaScript",
        "PostgreSQL"
      ],
      "keywordsMissing": [
        "Docker",
        "CI/CD",
        "TypeScript",
        "REST API"
      ],
      "generalFeedback": "El CV muestra una base sólida en desarrollo backend...",
      "atsFormattedCvAdvice": "Incluye habilidades como Docker y CI/CD para mejorar el puntaje ATS..."
    },
    "createdAt": "2026-06-13T20:30:00.000Z"
  }
}
```

**Errores:**

| Código | HTTP | Causa |
|--------|:----:|-------|
| `missing_file` | 400 | No se envió archivo en el campo `file` |
| `unsupported_file_type` | 415 | Formato no soportado (solo PDF, DOCX, TXT) |
| `error_processing_cv` | 500 | Error al procesar el archivo o al analizar con IA |

---

### 5. Analizar CV desde texto plano

```
POST /api-ai/cv/text
```

Envía el contenido del CV como texto directamente, sin necesidad de subir un archivo.

#### Body (JSON)

| Campo | Tipo | Requerido | Descripción |
|-------|------|:---------:|-------------|
| `text` | `string` | **Sí** (o `cvText`) | Contenido del CV en texto plano |
| `cvText` | `string` | **Sí** (o `text`) | Alias de `text` |
| `targetRole` | `string` | No | Puesto al que aspira |
| `studentId` | `string` | No | Identificador del alumno |
| `fileName` | `string` | No | Nombre descriptivo (default: `cv-text.txt`) |

**Response `200`:**

```json
{
  "ok": true,
  "cvId": "uuid-del-cv",
  "context": {
    "id": "uuid-del-cv",
    "fileName": "cv-text.txt",
    "fileType": "text",
    "mimeType": "text/plain",
    "targetRole": "",
    "studentId": "",
    "extractedText": "Texto del CV...",
    "extractedProfile": {
      "personalInfo": { "fullName": "", "email": "", "phone": "", "location": "", "linkedIn": "", "summary": "" },
      "education": [],
      "experience": [],
      "skills": [],
      "certifications": [],
      "languages": []
    },
    "analysis": {
      "score": 78,
      "strengths": [],
      "weaknesses": [],
      "keywordsFound": [],
      "keywordsMissing": [],
      "generalFeedback": "...",
      "atsFormattedCvAdvice": "..."
    },
    "createdAt": "2026-06-13T20:30:00.000Z"
  }
}
```

**Errores:**

| Código | HTTP | Causa |
|--------|:----:|-------|
| `missing_text` | 400 | No se envió `text` ni `cvText` |
| `error_processing_cv` | 500 | Error al analizar con IA |

---

### 6. Obtener análisis de CV por ID

```
GET /api-ai/cv/:cvId
```

Recupera el análisis completo de un CV previamente subido.

**Response `200`:**

```json
{
  "ok": true,
  "context": {
    "id": "uuid-del-cv",
    "fileName": "cv_juan.pdf",
    "fileType": "pdf",
    "mimeType": "application/pdf",
    "targetRole": "Backend Developer",
    "studentId": "alumno123",
    "extractedText": "...",
    "analysis": { "...": "..." },
    "createdAt": "2026-06-13T20:30:00.000Z"
  }
}
```

**Errores:**

| Código | HTTP | Causa |
|--------|:----:|-------|
| `cv_not_found` | 404 | El `cvId` no existe o expiró |

---

### 7. Listar CVs analizados

```
GET /api-ai/cv
```

Obtiene el listado de CVs subidos. Opcionalmente filtrados por alumno.

#### Query params

| Parámetro | Tipo | Requerido | Descripción |
|-----------|------|:---------:|-------------|
| `studentId` | `string` | No | Filtra CVs de un alumno específico |

**Response `200`:**

```json
{
  "ok": true,
  "cvs": [
    {
      "id": "uuid-1",
      "fileName": "cv_juan.pdf",
      "fileType": "pdf",
      "targetRole": "Backend Developer",
      "createdAt": "2026-06-13T20:30:00.000Z"
    },
    {
      "id": "uuid-2",
      "fileName": "cv_maria.txt",
      "fileType": "text",
      "targetRole": "Frontend Developer",
      "createdAt": "2026-06-13T21:00:00.000Z"
    }
  ]
}
```

> Nota: este endpoint solo devuelve metadatos, no el análisis completo. Usar `GET /api-ai/cv/:cvId` para obtener el detalle.

---

## Router: `/whatsapp`

Todas las rutas bajo este prefijo interactúan con la API de WhatsApp Cloud (Meta).

---

### 8. Info router WhatsApp

```
GET /whatsapp
```

**Response `200`:**

```json
{
  "ok": true,
  "message": "WhatsApp API router",
  "version": "v25.0"
}
```

---

### 9. Verificar configuración de WhatsApp

```
GET /whatsapp/config
```

Indica si las credenciales de WhatsApp están configuradas en el servidor.

**Response `200`:**

```json
{
  "ok": true,
  "configured": true,
  "hasToken": true,
  "hasPhoneNumberId": true,
  "phoneNumberId": "123456789"
}
```

---

### 10. Enviar mensaje WhatsApp

```
POST /whatsapp/send
```

Envía un mensaje a un número de WhatsApp. Soporta mensajes de tipo **plantilla** (`template`) y **texto libre** (`text`).

#### Body (JSON)

| Campo | Tipo | Requerido | Default | Descripción |
|-------|------|:---------:|---------|-------------|
| `to` | `string` | **Sí** | — | Número de destino (código país + número, ej: `51912077181`) |
| `type` | `string` | **Sí** | — | Tipo de mensaje: `"template"` o `"text"` |
| `templateName` | `string` | **Sí** (si `type: "template"`) | — | Nombre de la plantilla aprobada en Meta |
| `languageCode` | `string` | No | `"en_US"` | Código de idioma de la plantilla |
| `text` | `string` | **Sí** (si `type: "text"`) | — | Contenido del mensaje de texto |
| `preview_url` | `boolean` | No | `false` | Vista previa de enlaces en el mensaje |

#### Ejemplo: enviar plantilla

```bash
curl -X POST https://.../whatsapp/send \
  -H "Content-Type: application/json" \
  -d '{
    "to": "51912077181",
    "type": "template",
    "templateName": "hello_world",
    "languageCode": "en_US"
  }'
```

#### Ejemplo: enviar texto

```bash
curl -X POST https://.../whatsapp/send \
  -H "Content-Type: application/json" \
  -d '{
    "to": "51912077181",
    "type": "text",
    "text": "¡Hola! Tu CV ha sido analizado. Revisa los resultados en nuestra plataforma."
  }'
```

**Response `200`:**

```json
{
  "ok": true,
  "payload": {
    "messaging_product": "whatsapp",
    "to": "51912077181",
    "type": "text",
    "text": {
      "body": "¡Hola! Tu CV ha sido analizado...",
      "preview_url": false
    }
  },
  "whatsappResponse": {
    "messaging_product": "whatsapp",
    "contacts": [...],
    "messages": [{ "id": "wamid.abc123" }]
  }
}
```

**Errores:**

| Código | HTTP | Causa |
|--------|:----:|-------|
| `missing_whatsapp_configuration` | 500 | Token o Phone Number ID no configurados |
| `missing_to` | 400 | No se envió el campo `to` |
| `missing_type` | 400 | No se envió el campo `type` |
| `missing_templateName` | 400 | `type: "template"` sin `templateName` |
| `missing_text` | 400 | `type: "text"` sin `text` |
| `invalid_type` | 400 | `type` no es `"template"` ni `"text"` |
| `whatsapp_request_failed` | 500 | Error en la llamada a WhatsApp Cloud API |

---

## Variables de Entorno

| Variable | Obligatoria | Default | Descripción |
|----------|:-----------:|---------|-------------|
| `GEMINI_API_KEY` | **Sí** | — | API key de Google Gemini o OpenAI (si empieza con `sk-` se detecta como OpenAI) |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Modelo a usar |
| `GEMINI_PROVIDER` | No | `google` (u `openai` si key empieza con `AQ.`) | `google` o `openai` |
| `GEMINI_API_URL` | No | — | URL personalizada del API (útil para proxies o proveedores compatibles) |
| `GEMINI_SYSTEM_PROMPT` | No | *(ver código)* | Prompt de sistema para el mentor IA |
| `GEMINI_MAX_TOKENS` | No | `500` | Tokens máximos por defecto |
| `GEMINI_MAX_WORDS` | No | `700` | Palabras máximas por defecto |
| `PORT` | No | `3000` | Puerto del servidor |
| `WHATSAPP_TOKEN` | Sí (para WhatsApp) | — | Token de acceso de WhatsApp Cloud API |
| `WHATSAPP_PHONE_NUMBER_ID` | Sí (para WhatsApp) | — | ID del número de teléfono en Meta Business |
| `WHATSAPP_API_VERSION` | No | `v25.0` | Versión de la API de WhatsApp |
| `DEPLOYMENT_URL` | No | *(URL de Railway)* | URL pública del deploy |

---

## Notas importantes

### Datos extraídos del CV (`extractedProfile`)

Además del análisis de compatibilidad, el backend extrae **datos estructurados** del CV que el frontend puede usar para **auto-completar formularios** (nombre, email, educación, experiencia, skills, etc.).

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `personalInfo` | `{ fullName, email, phone, location, linkedIn, summary }` | Datos personales |
| `education` | `[{ institution, degree, field, startDate, endDate }]` | Formación académica |
| `experience` | `[{ company, position, startDate, endDate, description }]` | Experiencia laboral |
| `skills` | `string[]` | Habilidades técnicas y blandas |
| `certifications` | `[{ name, issuer }]` | Certificaciones |
| `languages` | `[{ language, level }]` | Idiomas |

> Los campos vacíos se devuelven como arrays vacíos (`[]`) u objeto vacío (`{}`), no como `null`. Esto permite al frontend iterar sin validaciones extra.

### Almacenamiento en memoria (volátil)

Los CVs analizados se guardan en **memoria RAM** (`Map` de Node.js). Esto significa:

- **Se pierden al reiniciar el servidor.**
- No persisten entre deploys.
- El frontend debería guardar los `cvId` y análisis que necesite conservar.
- Útil para sesiones cortas o prototipado.

### Límite de texto en CV

El texto extraído del CV se trunca a **20,000 caracteres** antes de enviarlo a la IA para análisis. Si el CV es más extenso, solo se analizarán los primeros 20,000 caracteres.

### Flujo típico recomendado

```
1. POST /api-ai/cv/upload   →  Subir CV, obtener cvId + análisis
2. GET  /api-ai/cv/:cvId    →  (opcional) Recuperar análisis completo
3. POST /api-ai/query       →  Hacer preguntas contextuales con cvId incluido
4. POST /whatsapp/send      →  Notificar al alumno vía WhatsApp
```

### Archivos soportados para CV

- **PDF** (`.pdf`) — `application/pdf`
- **Word** (`.docx`) — `application/vnd.openxmlformats-officedocument.wordprocessingml.document`
- **Texto plano** (`.txt`) — `text/plain`

Tamaño máximo: **15 MB**.

---

### Historial de cambios del backend

| Fecha | Cambio | Commit |
|-------|--------|--------|
| Jun 2026 | Prompt unificado para extraer `extractedProfile` + `analysis` en un solo llamado. Aumento de tokens 450→800 y límite de caracteres 14k→20k. | `3c061da` |
| Jun 2026 | Fix `findJsonObject`: limpieza de markdown fences (` ```json`) y backticks simples (`` ` ``). Regex de fallback sin `$` para capturar `{...}` aunque tenga caracteres después. | `7bbbd26` |
| Jun 2026 | Aumento tokens de análisis CV: 800→3000. Prompt optimizado para respuestas más concisas. | `441c2fe` |
