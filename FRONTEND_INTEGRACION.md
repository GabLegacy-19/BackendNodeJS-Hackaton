# Integración Frontend ↔ Backend — Estado y tareas pendientes

> Documento para coordinar lo que falta del lado del frontend
> para que la integración con el backend quede completa y funcional.

---

## 1. Estado actual por endpoint

| Endpoint | Backend | Types (types.ts) | UI / Componente | Estado |
|----------|:-------:|:----------------:|:---------------:|:------:|
| `POST /api-ai/cv/text` | ✅ Listo | ⚠️ Falta `extractedProfile` | ⚠️ Falta auto-completar wizard | **Pendiente** |
| `POST /api-ai/cv/upload` | ✅ Listo | ⚠️ Falta `extractedProfile` | ❌ No implementado ("aún no en UI") | **Pendiente** |
| `GET /api-ai/cv/:cvId` | ✅ Listo | ⚠️ Falta `extractedProfile` | 🟡 Mock funcional, falta integración real | **Pendiente** |
| `GET /api-ai/cv` | ✅ Listo | ✅ No requiere | ❌ No implementado | **Baja** |
| `POST /api-ai/query` | ✅ Listo | ✅ Básico presente | ❌ No integrado en UI | **Media** |
| `GET /whatsapp/config` | ✅ Listo | ✅ Presente | ✅ WhatsAppPreview ok | **Listo** |
| `POST /whatsapp/send` | ✅ Listo | ✅ Presente | ✅ WhatsAppPreview ok | **Listo** |

---

## 2. Tareas pendientes

### 🔴 Tarea 1: Actualizar `src/api/types.ts`

Agregar el tipo `ExtractedProfile` y actualizar las interfaces de respuesta.

<details>
<summary><b>Código necesario</b></summary>

```typescript
// ─── Perfil extraído del CV ───────────────────────────────────────

export interface PersonalInfo {
  fullName: string
  email: string
  phone: string
  location: string
  linkedIn: string
  summary: string
}

export interface Education {
  institution: string
  degree: string
  field: string
  startDate: string
  endDate: string
}

export interface Experience {
  company: string
  position: string
  startDate: string
  endDate: string
  description: string
}

export interface Certification {
  name: string
  issuer: string
}

export interface Language {
  language: string
  level: string
}

export interface ExtractedProfile {
  personalInfo: PersonalInfo
  education: Education[]
  experience: Experience[]
  skills: string[]
  certifications: Certification[]
  languages: Language[]
}

// ─── Contexto completo del CV ──────────────────────────────────────

export interface CvContext {
  id: string
  fileName: string
  fileType: string
  mimeType: string
  targetRole: string
  studentId?: string
  extractedText: string
  extractedProfile: ExtractedProfile  // ← NUEVO
  analysis: CvAnalysis
  createdAt: string
}

export interface CvAnalysis {
  score: number
  strengths: string[]
  weaknesses: string[]
  keywordsFound: string[]
  keywordsMissing: string[]
  generalFeedback: string
  atsFormattedCvAdvice: string
}

// ─── Respuestas actualizadas ───────────────────────────────────────

export interface CvTextResponse {
  ok: boolean
  cvId: string
  context: CvContext
}

export interface CvDetailResponse {
  ok: boolean
  context: CvContext
}
```

> **Nota:** El backend siempre devuelve arrays vacíos (`[]`) u objeto vacío (`{}`)
> cuando no encuentra datos. Nunca devuelve `null`. Esto permite iterar sin
> validaciones extra en el frontend.
</details>

---

### 🔴 Tarea 2: Auto-completar formulario en `DiagnosticoWizard`

Cuando el usuario carga o pega su CV, el backend devuelve `extractedProfile`.
El wizard debe mapear esos datos a los campos del formulario.

<details>
<summary><b>Flujo recomendado</b></summary>

```
1. Usuario completa formulario de diagnóstico
   └── Opcional: pega su CV o sube archivo

2. Se llama a POST /api-ai/cv/text (o /cv/upload)
   └── Backend devuelve { cvId, context: { extractedProfile, analysis } }

3. Mapear extractedProfile a los campos del formulario:
   - extractedProfile.personalInfo.fullName  →  campo nombre
   - extractedProfile.personalInfo.email      →  campo email
   - extractedProfile.skills                  →  campo habilidades
   - extractedProfile.education               →  sección educación
   - extractedProfile.experience              →  sección experiencia
   - extractedProfile.languages               →  campo idiomas

4. Usuario revisa y confirma los datos auto-completados
```

**Código de ejemplo:**

```typescript
import { analyzeCvText } from '../api/cv'
import type { ExtractedProfile } from '../api/types'

async function handleCvText(cvText: string) {
  const { context } = await analyzeCvText(cvText, {
    targetRole: 'Desarrollador Backend',
    studentId: 'alumno123',
  })

  const profile: ExtractedProfile = context.extractedProfile

  // Auto-completar formulario
  setFormValues({
    name: profile.personalInfo.fullName,
    email: profile.personalInfo.email,
    skills: profile.skills,
    education: profile.education.map(e => ({
      institution: e.institution,
      degree: e.degree,
      startYear: e.startDate,
      endYear: e.endDate,
    })),
    experience: profile.experience.map(e => ({
      company: e.company,
      position: e.position,
      description: e.description,
    })),
    languages: profile.languages.map(l => ({
      name: l.language,
      level: l.level,
    })),
  })
}
```

**Consideraciones:**
- Si `extractedProfile` llega vacío (CV muy corto o sin datos claros), el formulario se queda como está.
- Mostrar un indicador visual tipo _"Datos extraídos de tu CV → Revisa y confirma"_.
- No sobrescribir campos que el usuario ya llenó manualmente.
</details>

---

### 🟡 Tarea 3: Mostrar perfil extraído en `CvAnalyzerPanel`

Además del análisis (score, fortalezas, etc.), mostrar los datos estructurados
del CV una vez analizado.

<details>
<summary><b>Qué mostrar</b></summary>

| Sección | Dato | Componente sugerido |
|---------|------|-------------------|
| 👤 Datos personales | Nombre, email, teléfono, ubicación | Tarjeta resumen |
| 🎓 Educación | Institución, carrera, fechas | Timeline / lista |
| 💼 Experiencia | Empresa, cargo, fechas, descripción | Timeline / lista |
| 🛠 Habilidades | Skills técnicas | Tags / badges |
| 📜 Certificaciones | Nombre, emisor | Lista simple |
| 🌐 Idiomas | Idioma, nivel | Badges o barras |

```typescript
// Ejemplo de render condicional
function ProfileSection({ profile }: { profile: ExtractedProfile }) {
  const hasData = profile.skills.length > 0 || profile.education.length > 0

  if (!hasData) return null // No mostrar sección vacía

  return (
    <div>
      {profile.personalInfo.fullName && (
        <h2>{profile.personalInfo.fullName}</h2>
      )}
      {profile.skills.length > 0 && (
        <div>
          <h3>Habilidades</h3>
          {profile.skills.map(skill => (
            <span key={skill}>{skill}</span>
          ))}
        </div>
      )}
      {/* similar para education, experience, etc. */}
    </div>
  )
}
```
</details>

---

### 🟡 Tarea 4: Integrar upload de archivo en UI

Actualmente el frontend documenta que el upload de PDF/DOCX por `FormData`
"aún no está implementado en la UI". Si se quiere soportar:

<details>
<summary><b>Implementación en cv.ts</b></summary>

```typescript
export async function analyzeCvFile(
  file: File,
  options?: { targetRole?: string; studentId?: string }
): Promise<CvTextResponse> {
  const formData = new FormData()
  formData.append('file', file)
  if (options?.targetRole) formData.append('targetRole', options.targetRole)
  if (options?.studentId) formData.append('studentId', options.studentId)

  return apiFetch<CvTextResponse>('/api-ai/cv/upload', {
    method: 'POST',
    body: formData,
    // No setear Content-Type — el navegador lo pone solo con boundary
  })
}
```

```typescript
// En el componente
async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
  const file = e.target.files?.[0]
  if (!file) return
  const res = await analyzeCvFile(file, { targetRole })
  setCvId(res.cvId)
  setProfile(res.context.extractedProfile)
  setAnalysis(res.context.analysis)
}
```
</details>

---

### 🟡 Tarea 5: Integrar `POST /api-ai/query` en UI

Actualmente el frontend tiene el servicio en `ai.ts` pero no hay un componente
de chat que lo use. Si se planea tener un mentor chat:

<details>
<summary><b>Componente sugerido</b></summary>

```typescript
import { queryAi } from '../api/ai'

interface ChatMentorProps {
  cvId?: string // opcional, para preguntas contextuales
}

function ChatMentor({ cvId }: ChatMentorProps) {
  const [messages, setMessages] = useState<{role: string; text: string}[]>([])
  const [input, setInput] = useState('')

  async function send() {
    const msg = input.trim()
    if (!msg) return

    setMessages(prev => [...prev, { role: 'user', text: msg }])
    setInput('')

    const res = await queryAi(msg, {
      cvId,
      maxWords: 300,
    })

    setMessages(prev => [...prev, { role: 'assistant', text: res.text }])
  }

  return (
    <div>
      {messages.map((m, i) => (
        <div key={i} className={m.role}>{m.text}</div>
      ))}
      <input value={input} onChange={e => setInput(e.target.value)} />
      <button onClick={send}>Enviar</button>
    </div>
  )
}
```
</details>

---

## 3. Checklist de verificación

Marquen estos pasos cuando prueben la integración real (no mock):

- [ ] `POST /api-ai/cv/text` → devuelve `extractedProfile` con datos reales
- [ ] `extractedProfile.personalInfo.fullName` coincide con el nombre del CV
- [ ] `extractedProfile.skills` contiene las habilidades del CV
- [ ] `extractedProfile.education` tiene al menos un registro
- [ ] `extractedProfile.experience` tiene al menos un registro
- [ ] `extractedProfile.languages` tiene al menos el idioma nativo
- [ ] `GET /api-ai/cv/:cvId` devuelve el mismo `extractedProfile`
- [ ] `POST /api-ai/cv/upload` con PDF/DOCX funciona y extrae texto correctamente
- [ ] `POST /api-ai/query` con `cvId` responde en contexto del CV
- [ ] Los campos vacíos llegan como `[]` / `{}`, no como `null`

---

## 4. Resumen visual del flujo completo

```
[Usuario pega CV o sube archivo]
         │
         ▼
┌─────────────────────────────────────┐
│  POST /api-ai/cv/text              │
│  ────────────────────────────────  │
│  Response:                         │
│  {                                  │
│    cvId: "uuid",                    │
│    context: {                       │
│      extractedProfile: {    ───┐   │
│        personalInfo: {...},    │   │
│        skills: [...],          │   │
│        education: [...],       │   │
│        experience: [...],      ├┐  │
│        certifications: [...],  ||  │
│        languages: [...]        ││  │
│      },                        ┘│  │
│      analysis: {     ──────────┘│  │
│        score: 78,               │  │
│        strengths: [...],        │  │
│        ...                      │  │
│      }                          │  │
│    }                            │  │
│  }                              │  │
└──────┬──────────────────────────┘  │
       │                             │
       ▼                             ▼
┌──────────────┐          ┌──────────────────┐
│ Auto-completar│         │ Mostrar análisis │
│ formulario    │         │ + perfil extraído│
│ Diagnóstico   │         │ CvAnalyzerPanel  │
└──────────────┘          └──────────────────┘
```

---

## 5. Historial de cambios del backend

| Fecha | Cambio | Commit |
|-------|--------|--------|
| Jun 2026 | Prompt unificado: `extractedProfile` + `analysis` en un solo llamado IA. Aumento de tokens 450→800 y límite 14k→20k. | `3c061da` |
| Jun 2026 | Fix `findJsonObject`: limpieza de markdown fences (` ```json`) y backticks simples (`` ` ``). Regex de fallback sin `$`. | `7bbbd26` (pendiente push) |
| Jun 2026 | Aumento tokens análisis CV: 800→3000. Prompt optimizado para respuestas más concisas. | `441c2fe` (pendiente push) |

## 6. Enlaces útiles

- [`API.md`](./API.md) — Documentación completa del backend
- [`src/api_ai_router.js`](./src/api_ai_router.js) — Código del backend (análisis y extracción)
- Frontend: `src/api/types.ts` — Actualizar tipos
- Frontend: `src/api/cv.ts` — Servicio de CV
- Frontend: `src/api/ai.ts` — Servicio de chat mentor
