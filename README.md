 # Backend NodeJS – Hackatón

API backend para una aplicación que consulta información de DNI. El servidor actúa como intermediario entre el cliente y el servicio de consulta de DNI, evitando que las credenciales del proveedor externo queden expuestas en el frontend. El backend está desplegado en [Railway](https://railway.app/).

> **Importante:** No se incluye aquí una URL pública ni rutas concretas porque deben copiarse desde la configuración real del proyecto y de Railway. Revisa el código y las variables configuradas antes de publicar esos datos.

## Propuesta

Ofrecer una API sencilla para recibir una solicitud de consulta, validar los datos de entrada y comunicarse con el servicio de DNI configurado. Centralizar esta integración en el backend permite controlar errores y proteger las credenciales del proveedor.

## Funcionalidad

- Recibe solicitudes del cliente a través de la API del backend.
- Integra la consulta con el servicio de DNI configurado.
- Devuelve al cliente la respuesta o un error controlado.
- Permite desplegar el servicio en Railway.

Las rutas, los campos requeridos y el formato exacto de la respuesta dependen de la implementación. Consulta el código fuente para conocer el contrato vigente; no se deben asumir rutas ni formatos que no estén implementados.

## Tecnologías y servicios

- **Node.js** para ejecutar el backend.
- **JavaScript** (y el framework o librerías definidos en `package.json`).
- **Railway** para el despliegue del backend.
- Servicio externo de consulta de DNI, configurado mediante los datos de acceso correspondientes.

## Ejecución local

### Requisitos

- Node.js y npm instalados.
- Credenciales y URL del servicio de DNI, si el proveedor las requiere.

### Pasos

```bash
git clone <URL_DEL_REPOSITORIO>
cd BackendNodeJS-Hackaton
npm install
```

Configura las variables de entorno requeridas por el proyecto. Como referencia, podrían incluir el puerto y la URL o credencial del proveedor; **usa los nombres exactos que lea la implementación** y no publiques valores secretos. Después, ejecuta el comando disponible en `package.json`, por ejemplo:

```bash
npm run dev
# o, si el proyecto no define modo desarrollo:
npm start
```

## Despliegue en Railway

1. Conecta el repositorio del backend a un servicio de Railway.
2. Verifica que el comando de inicio coincida con el definido en `package.json`.
3. Configura en **Variables** las credenciales y demás valores requeridos por el código.
4. Despliega y comprueba los registros y la respuesta del servicio.
5. Comparte la URL pública únicamente junto con las rutas y métodos que realmente estén implementados.

No incluyas tokens, claves privadas ni datos de prueba reales en el repositorio o en este README. Railway debe proporcionar la configuración sensible mediante variables de entorno.

## Seguridad y privacidad

- Mantén las credenciales del servicio externo únicamente en el backend.
- Valida los datos recibidos y limita las consultas para reducir abuso y consumo no autorizado.
- No registres ni almacenes números de DNI o respuestas con datos personales sin una necesidad justificada y medidas de protección adecuadas.
- Usa HTTPS en las comunicaciones desplegadas y limita CORS a los orígenes que necesite la aplicación.
- Gestiona errores sin devolver secretos, trazas internas ni información personal innecesaria.
- Protege las variables de entorno y rota las credenciales si se exponen.

La aplicación que use esta API debe tratar la información de DNI como dato personal y cumplir la normativa de privacidad aplicable.

## Alcances y limitaciones

Este proyecto cubre la integración backend con un servicio externo de consulta de DNI y su despliegue. La disponibilidad, exactitud, límites de uso y condiciones de acceso dependen del proveedor. El backend no puede garantizar respuestas cuando el servicio externo o Railway no estén disponibles.

La autenticación de usuarios, autorización, persistencia, monitoreo, límites de solicitudes y pruebas automatizadas solo están cubiertos si aparecen implementados en el código. Antes de usarlo en producción, verifica esos aspectos, documenta las rutas reales y añade pruebas y controles acordes al uso previsto.

## Uso responsable

Utiliza el servicio únicamente con autorización y para fines legítimos. No consultes, compartas ni conserves datos personales de terceros sin base legal y consentimiento cuando corresponda.

Este proyecto está bajo la Licencia MIT - mira el archivo [LICENSE](LICENSE) para más detalles.

Atentamente, equipo Idea.exe