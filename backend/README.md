# Backend de LukiHub Live

Este backend mantiene sesiones temporales de TikTok. Recibe controles por HTTP y entrega regalos por WebSocket. La web Next asocia una de estas sesiones al enlace permanente de cada cuenta; el registro del backend sigue autorizando con claves temporales y no consulta Supabase.

## Por dónde empezar a leer

| Archivo | Responsabilidad |
| --- | --- |
| [server.mjs](server.mjs) | Arranca la aplicación y atiende las señales de cierre del proceso. |
| [src/app.mjs](src/app.mjs) | Construye las piezas y conecta sus dependencias. Gestiona el arranque y la liberación de recursos. |
| [src/config.mjs](src/config.mjs) | Lee y valida variables de entorno y límites del piloto. |
| [src/http/request-handler.mjs](src/http/request-handler.mjs) | Decide qué operación ejecutar para cada petición HTTP. Aplica CORS y traduce errores a respuestas. |
| [src/http/json.mjs](src/http/json.mjs) | Lee cuerpos JSON con un límite de bytes y escribe respuestas JSON. |
| [src/live/session-registry.mjs](src/live/session-registry.mjs) | Crea identidades anónimas, autoriza claves de control y lectura y libera sesiones abandonadas. |
| [src/live/session.mjs](src/live/session.mjs) | Gestiona la sesión: conectar, desconectar, estado actual y regalo simulado. |
| [src/tiktok/connector.mjs](src/tiktok/connector.mjs) | Adapta las clases y eventos del SDK a una interfaz pequeña y estable. |
| [src/tiktok/normalize-gift.mjs](src/tiktok/normalize-gift.mjs) | Interpreta regalos, espera el final de las rachas, valida cantidades y elimina duplicados. |
| [src/realtime/events-gateway.mjs](src/realtime/events-gateway.mjs) | Acepta fuentes WebSocket y distribuye eventos. Comprueba clientes activos y descarta clientes lentos. |
| [src/errors.mjs](src/errors.mjs) | Define los errores esperados que pueden mostrarse al usuario. |
| [test/](test/) | Pruebas por responsabilidad y una prueba de las piezas conectadas. |

`server.mjs` es el único punto de entrada ejecutable. Importar los módulos no abre puertos ni conecta con TikTok; crear la aplicación prepara sus recursos y `start()` abre el puerto.

## Cómo llega un regalo a la jarra

1. Next crea o recupera la identidad temporal con POST /sessions y la asocia al enlace de la cuenta en Supabase. El panel autenticado obtiene esas credenciales de Next y envia POST /connect al backend con el usuario, X-Session-Id y Authorization: Bearer <controlToken>. HTTP autoriza la peticion y obtiene solo esa sesion.
2. La sesión pide un conector, se suscribe a sus eventos y después inicia la conexión. Ese orden evita perder eventos emitidos durante el inicio.
3. El adaptador recibe el evento del SDK y lo pasa por el normalizador. Las actualizaciones intermedias de una racha no producen regalos adicionales.
4. El adaptador entrega un evento interno `gift` a la sesión. La sesión lo publica solamente si todavía pertenece al intento activo.
5. El registro publica la identidad de la sesión junto con el evento. El gateway envía el evento únicamente a las fuentes autorizadas de esa sesión. La jarra, en `web/`, representa las cantidades recibidas.

El simulador crea el mismo formato interno y lo publica desde la sesión. No necesita cargar el paquete de TikTok ni abrir un live.

## Qué sabe cada parte

- La sesión conoce operaciones `connect`, `disconnect` y `subscribe` de un conector. No conoce clases del SDK, sockets ni objetos de petición HTTP.
- El adaptador conoce el SDK. Sus suscriptores reciben `gift`, `disconnected`, `error` y `ended`; el formato externo queda dentro de `tiktok/`.
- HTTP llama a la sesión, pero no modifica su estado directamente.
- El gateway recibe eventos ya preparados. No cuenta regalos ni inicia conexiones con el proveedor.
- `app.mjs` es el lugar donde se conectan las piezas. La clave de firma solo se entrega al adaptador.

No se añadieron controladores, repositorios o servicios vacíos: cada archivo corresponde a una responsabilidad que ya existe en el MVP.

## API que utiliza la web

| Método y ruta | Entrada | Respuesta |
| --- | --- | --- |
| `POST /sessions` | `{}` | Identificador, controlToken y viewToken nuevos. No necesita clave previa. |
| `GET /status` | Cabeceras de control | Estado actual de esa sesión. |
| `POST /connect` | `{"username":"usuario"}` | Estado al terminar el intento de conexión. |
| `POST /disconnect` | `{}` | Estado desconectado. |
| `POST /simulate` | `{}` | Un regalo simulado, también distribuido por WebSocket. |
| `POST /clear` | `{}` | Vacía los regalos de esa sesión y envía jar-state vacío a sus fuentes. |
| `WS /events?session=<id>&token=<viewToken>` | Identidad y clave de lectura | Estado de TikTok, jar-state con el contenido acumulado y eventos posteriores solo de esa sesión. |

Todos los POST requieren `Content-Type: application/json`. Salvo POST /sessions, las rutas HTTP exigen `X-Session-Id` y `Authorization: Bearer <controlToken>`. Una clave de lectura no puede ejecutar comandos, ni una clave de una sesión autoriza otra. Las respuestas no se cachean. Unas credenciales ausentes, equivocadas o vencidas devuelven 401; el límite de sesiones devuelve 429. Una ruta o método desconocido devuelve 404. Los errores de entrada devuelven 400, 409, 413 o 415; un origen no permitido devuelve 403. Los fallos del proveedor se convierten en un mensaje genérico con estado 502: sus detalles no salen a la web.

Ejemplo de regalo interno:

```json
{
  "type": "gift",
  "id": "message:123",
  "user": "usuario",
  "giftId": "456",
  "count": 3,
  "name": "Rosa",
  "imageUrl": "https://cdn.example.test/gift.png"
}
```

imageUrl es opcional y proviene del evento de TikTok, no de una tabla de imágenes por nombre. El normalizador admite gift.image.urlList, giftDetails.giftImage.url, giftPictureUrl y las listas de extendedGiftInfo.image. Solo transmite URLs HTTPS sin credenciales y de hasta 4096 caracteres. Una imagen ausente o inválida no descarta el regalo. La URL del JSON anterior es ilustrativa.

Se conserva enableExtendedGiftInfo: false: las imágenes incluidas en el evento se pueden usar sin una consulta extra al catálogo que retrase o impida conectar. Si un proveedor ya aporta metadatos extendidos, también se reconocen. El backend no descarga ni sirve de proxy para las imágenes; la fuente web carga la imagen directamente y aplica su respaldo si falla.

El estado tiene `type: "status"`, `username` y `state`: `disconnected`, `connecting`, `connected`, `error` o `ended`.

## Registro de sesiones anónimas

El registro asigna UUID y dos claves aleatorias de 256 bits por sesión. La clave de control permanece en el panel; la jarra solo recibe viewToken. No se elige una sesión por el nombre de TikTok ni se confía en un identificador sin su clave.

Una misma sesión puede tener varios sockets: panel, jarra y copias de esa jarra. Comparten una sola conexión de TikTok. Dos sesiones distintas conservan sus propios conectores, incluso si ingresan el mismo nombre de TikTok. La identidad de sesión nunca se incluye como un evento de regalo ni se publica a los demás clientes.

Al desconectarse el último socket se inicia un período de cinco minutos sin actividad. Las peticiones autorizadas renuevan esa actividad; una fuente conectada mantiene viva la sesión. Una revisión cada minuto retira sesiones vencidas, elimina sus suscripciones y desconecta al proveedor. Retirar la suscripción antes de esperar al proveedor evita publicar eventos tardíos.

El limite de 100 sesiones protege el piloto frente a crecimiento sin limite; no es una medicion de capacidad. Las sesiones se pierden al reiniciar el proceso. Next conserva el enlace permanente en Supabase y puede asociarle una sesion nueva. El backend no consulta esa base ni reconoce todavia sesiones de Google; el punto 4 controlara su revocacion y cierre.

## Compatibilidad de fuentes externas

El gateway admite clientes sin Origin y con Origin: null, siempre que presenten una clave de lectura válida de la sesión. Esta excepción está limitada al WebSocket; HTTP sigue comprobando los orígenes y exigiendo la clave de control para los comandos.

Un enlace vencido o con una clave incorrecta se cierra con 4401 sin enviar datos. Un origen explícito no permitido se cierra con 4403. Las rutas ajenas se rechazan antes del upgrade. Estos códigos permiten que el modo debug=1 de la fuente explique el fallo, en lugar de reintentar silenciosamente.

## Conexiones y cierre

Cada intento conserva su propia identidad. Si se cancela mientras carga el SDK o espera la conexión, un resultado tardío no puede cambiar el estado del intento siguiente. La sesión retira sus suscripciones y el adaptador retira únicamente los listeners que él registró.

`close()` deja de aceptar HTTP y WebSocket, cancela el heartbeat y la revisión de inactividad y libera todas las sesiones. Se puede llamar varias veces sin cerrar los recursos dos veces. Si un cierre falla, se intenta liberar también el resto y se informa del error. El punto de entrada permite hasta 10 segundos al apagar antes de terminar el proceso.

La deduplicación dura 15 minutos y recuerda hasta 5000 identificadores por conexión. La sesión mantiene cantidades e imágenes agregadas por tipo de regalo; no guarda una copia de cada transacción ni posiciones físicas. Cada fuente recibe jar-state al conectar y puede recuperar los regalos acumulados mientras existía esa sesión. Los mensajes nuevos siguen ordenados después de ese estado inicial. El contenido no sobrevive al reinicio del proceso. Estas condiciones del piloto no cambian con la reorganización.

## Convenciones de lectura y formato

Las reglas del backend estan en [AGENTS.md](AGENTS.md). Se usan dos espacios, llaves en condicionales y bucles, una sentencia por linea y separacion entre etapas de una operacion.

- La sesion mantiene su estado en una clase privada. Su metodo connect coordina validacion, cierre anterior, conexion y manejo de fallos; cada etapa tiene un nombre propio.
- El conector y el gateway tambien poseen recursos con ciclo de vida. Sus clases privadas permiten localizar el estado y los metodos que lo modifican.
- Las transformaciones de regalos y la validacion de configuracion siguen siendo funciones. Sus nombres muestran las decisiones sin ternarios anidados.
- Los adaptadores HTTP tienen pasos separados para CORS, rutas, JSON y respuestas de error.
- Las pruebas conservan sus casos y se presentan con bloques y metodos expandidos.

[.prettierrc.json](.prettierrc.json) define el formato automatico y [.editorconfig](.editorconfig) configura la indentacion y finales de linea del editor.

Despues de instalar las dependencias, desde la raiz:

```powershell
npm run format:backend
npm run format:backend:check
npm test
```

Prettier es una dependencia de desarrollo y no se carga al transmitir.

## Configuración y comandos

La configuración está en [`.env.example`](.env.example). El servidor sigue escuchando solo en `127.0.0.1`, puerto 4100 por defecto. `WEB_ORIGIN` debe contener el origen completo de la web, sin rutas. También se admite `http://localhost:3000`.

Desde la raíz `lukihub-live/`:

```powershell
npm run dev:backend
npm run test:backend
npm test
```

Las pruebas de HTTP usan peticiones y respuestas en memoria; las de transporte y SDK usan sustitutos controlados. Cubren el flujo entre módulos sin requerir npm, puertos ni un LIVE. Las pruebas de aislamiento conectan dos identidades con proveedores simulados, verifican regalos separados y rechazan claves cruzadas. No sustituyen una prueba con un LIVE real.
