# Backend de LukiHub Live

Un proceso Node mantiene una conexión TikTok por cuenta activa y distribuye sus eventos por WebSocket. Supabase decide qué login está vigente; Next comprueba esa decisión y firma las órdenes. Node no necesita acceso directo a Supabase ni carga el SDK de TikTok para simular.

## Mapa de archivos

| Archivo                         | Responsabilidad                                                              |
| ------------------------------- | ---------------------------------------------------------------------------- |
| server.mjs                      | Entrada ejecutable y señales de apagado.                                     |
| src/app.mjs                     | Construye dependencias, conecta eventos y libera recursos.                   |
| src/config.mjs                  | Variables y límites; exige LIVE_CONTROL_SECRET válido.                       |
| src/http/request-handler.mjs    | API interna, CORS, errores y JSON limitado.                                  |
| src/security/control-proof.mjs  | HMAC del cuerpo, ruta y timestamp; compara firmas en tiempo constante.       |
| src/live/account-controller.mjs | Cuenta, login y versión vigentes; retira runtimes anteriores.                |
| src/live/session-registry.mjs   | Credenciales temporales, autorización de lectura y limpieza por inactividad. |
| src/live/session.mjs            | Conexión al proveedor, eventos, simulación y acumulado temporal.             |
| src/tiktok/connector.mjs        | Adaptador del SDK y sus listeners.                                           |
| src/tiktok/normalize-gift.mjs   | Cantidades, imágenes, final de rachas y deduplicación.                       |
| src/realtime/events-gateway.mjs | Lectura autorizada, distribución, revocación y clientes lentos.              |
| test/                           | Pruebas de cuentas, transporte, seguridad, SDK y ciclo de vida.              |

Las sesiones, el gateway y el adaptador poseen recursos y usan clases con estado privado. Las validaciones y transformaciones puras siguen siendo funciones. Importar un módulo no abre puertos.

## API interna

| Ruta                                      | Entrada                                               | Uso                                                                                               |
| ----------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| POST /control                             | Sobre firmado con action, account y username opcional | Solo Next; acciones activate, deactivate, session, status, connect, disconnect, simulate y clear. |
| WS /events?session=...&token=...&replay=0 | UUID y clave de lectura                               | Estado inicial y eventos nuevos, sin historial.                                                   |

Las antiguas rutas HTTP /sessions, /connect, /status, etc. devuelven 404. Un bearer temporal no autoriza controles.

El sobre incluye userId, sessionId del login de Supabase y version. La firma es HMAC-SHA256 sobre timestamp, método/ruta y JSON; solo se acepta dentro de 30 segundos. El secreto es compartido con Next y no se entrega al navegador. Las versiones anteriores se rechazan con LIVE_SESSION_REPLACED, incluso si llegaron tarde tras un cierre. No usar múltiples procesos Node sin diseñar un registro compartido y enrutamiento de conexiones.

Los errores del proveedor devuelven un mensaje genérico; sus detalles no se exponen al navegador. El límite de cuerpo, CORS y respuestas sin caché siguen vigentes.

## Flujo de regalos

1. Next autoriza el login y publica su runtime mediante bind_live_runtime.
2. Una orden connect firmada solicita al controlador conectar esa cuenta. El controlador comparte un runtime entre pestañas del mismo login.
3. La sesión crea el adaptador, se suscribe a sus eventos y después conecta.
4. La jarra recibe rachas completas; la galleta consume incrementos nuevos de los combos identificados. Ambos caminos deduplican eventos.
5. El registro etiqueta el evento con el runtime; el gateway solo lo entrega a sus lectores.

Si otro login reemplaza la cuenta, se elimina la suscripción anterior antes de esperar al proveedor y se cierran los lectores con 4401. Un resultado tardío no puede reactivar el runtime ni entregar regalos. Cerrar desde un login antiguo no puede detener una versión nueva.

El evento interno gift contiene id, user, giftId, count, name e imageUrl opcional. Se admiten hasta 10000 regalos por paquete; las imágenes deben usar HTTPS sin credenciales y tener como máximo 4096 caracteres. La jarra valida y utiliza esas imágenes; el normalizador incremental de la galleta no las extrae. Las deduplicaciones son independientes. La fuente descarga las imágenes; Node no las sirve como proxy.

`enableExtendedGiftInfo` permanece en `false`: el catálogo no condiciona la conexión LIVE. Con la galleta activada se carga en segundo plano tras conectar; el selector comparte la consulta pendiente o completada por conector, y puede reintentar una consulta fallida. El aviso `Failed to fetch room gifts.` del SDK se trata como fallo de metadatos; los errores del WebSocket siguen notificándose. La galleta compara el nombre configurado (por ejemplo, Doughnut), usando el catálogo cargado o los nombres del evento como alternativa; la jarra conserva su prioridad anterior. Si faltan ambos nombres, la regla por nombre no puede coincidir. No hay consultas adicionales por regalo ni conexiones adicionales a TikTok.

## Memoria y transporte

La sesión conserva cantidades agregadas por regalo e imagen, sin transacciones ni posiciones físicas. Los clientes nuevos usan replay=0: el getter jarState no se evalúa al conectarse y no se envía el acumulado. Los clientes antiguos sin ese parámetro mantienen el protocolo anterior por compatibilidad. clear publica un estado vacío a todas las fuentes de ese runtime.

La deduplicación del proveedor dura 15 minutos con un máximo de 5000 identificadores por conexión. El registro limita a 100 runtimes y retira los que llevan cinco minutos sin sockets ni actividad, comprobados cada minuto. El controlador recuerda la última versión por cuenta hasta reiniciar el proceso. No se ha medido capacidad de producción.

El gateway admite Origin ausente o null únicamente con credenciales de lectura válidas. Un origen explícito debe estar autorizado. Cierra con 4401 por credenciales inválidas/revocadas y 4403 por origen inválido. Heartbeat, límites de buffer y limpieza evitan que una fuente lenta bloquee las demás.

## Ejecutar y comprobar

Desde la raíz:

```powershell
npm run setup:live
npm run dev:backend
npm run format:backend
npm run format:backend:check
npm test
```

Las variables están en .env.example. El servidor escucha en 127.0.0.1:4100; WEB_ORIGIN define los orígenes web permitidos. El secreto local se configura también en web/.env.local. Reiniciar ambos procesos si cambia.

Las reglas de formato están en AGENTS.md y .prettierrc.json. Se usan dos espacios, llaves, una sentencia por línea y separación entre validación, preparación y efectos.

Las pruebas usan proveedores y transportes controlados. Verifican reemplazo, logout, resultados tardíos, aislamiento, firmas y ausencia de replay. No sustituyen Google, TikTok o LIVE Studio reales. El flujo completo y los fallos parciales están en [../docs/live-session-control.md](../docs/live-session-control.md).

## Galleta de la suerte

La [guía de la galleta](../docs/fortune-cookie.md) describe la activación por
regalo del catálogo real, el canal `fortune` y la cola en memoria por cuenta.
La galleta consume incrementos nuevos de combos identificados; la jarra sigue
recibiendo combos completos. Ambas reutilizan el mismo proveedor de TikTok.

Las acciones firmadas `fortune-settings` y `fortune-source` cargan la regla;
`gift-catalog` consulta regalos en la conexión existente. El canal `fortune`
solo recibe su estado y no entrega regalos de jarra, audio o chat. La fuente
recibe una instantánea al abrirse y conserva 20 segundos de lectura por turno.

Cerrar todas las fuentes pausa la cola. Los pendientes sobreviven a recargas
y cambios de login mientras viva el proceso Node; reiniciarlo los elimina.
Un runtime que captura regalos de la galleta o conserva pendientes no expira
por ausencia de lectores. No se añaden escrituras a BD por donita.
