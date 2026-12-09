# Integración de voces

El catálogo compartido `web/public/shared/chat-voices.mjs` define las voces. Next.js sintetiza; el backend de LIVE autoriza comentarios y entrega tickets firmados; el navegador y Sonidos reproducen clips de audio validados. Las credenciales nunca se incluyen en el catálogo.

## Arquitectura y responsabilidades

```mermaid
flowchart LR
  Catalog["Catálogo compartido: clave, comando, proveedor e ID"] --> Panel["Panel: selector, pruebas y audiencias"]
  Catalog --> Live["Backend LIVE: resolver voz y autorizar audiencia"]
  Catalog --> API["Next.js: resolver voz registrada"]
  Panel --> API
  Live --> Ticket["Ticket firmado por sesión e intento LIVE"]
  Ticket --> Source["Fuente de Sonidos"]
  Source --> API
  API --> Service["Servicio común de síntesis"]
  Service --> Registry["Registro de adaptadores"]
  Registry --> Fish["Adaptador Fish"]
  Registry -. "Punto de extensión" .-> Other["Otro adaptador"]
  Secrets["Credenciales del servidor"] --> Service
  Fish --> External["API externa: audio binario"]
  Other --> External
  External --> Service
  Service --> Clip["Clip validado: formato, tamaño y plazo"]
  Clip --> Playback["Reproducción en panel o Sonidos"]
```

El catálogo decide **qué voz** se solicita; el adaptador decide **cómo llamar** al proveedor. El servicio común aplica los límites y entrega el audio. La fuente y el panel usan el mismo servicio, aunque tienen mecanismos de autorización y entrega distintos.

## Uso: prueba desde el panel

1. Abrir **Panel → Audio → Voces del chat**, elegir una voz del catálogo y escribir una frase sin enlaces.
2. Usar **Escuchar voz** para reproducirla en esa PC, o abrir primero la fuente privada de Sonidos en OBS/LIVE Studio y usar **Probar en la fuente de Sonidos**.
3. Guardar la audiencia de cada comando antes de usarlo en el LIVE. La prueba manual pertenece al propietario autenticado; la audiencia configurada filtra los comentarios del directo.

```mermaid
sequenceDiagram
  actor Owner as Propietario
  participant Panel
  participant API as Next.js
  participant Backend as Backend LIVE
  participant TTS as Servicio y adaptador
  participant Provider as Proveedor externo
  participant Source as Fuente de Sonidos
  Owner->>Panel: Seleccionar voz y escribir frase
  Panel->>API: POST /api/chat-voice/synthesize
  API->>API: Validar origen, texto, voz, sesión y límite
  opt Prueba en Sonidos
    API->>Backend: Comprobar fuente disponible
    Backend-->>API: Identidad del runtime
  end
  API->>TTS: Texto, voz registrada y señal de cancelación
  TTS->>Provider: Petición autenticada del adaptador
  Provider-->>TTS: Audio en el formato del adaptador
  TTS->>TTS: Validar y leer clip completo
  TTS-->>API: Clip validado
  alt Escuchar en el panel
    API-->>Panel: 200 y Content-Type validado
    Panel->>Panel: Reproducir con volumen y velocidad elegidos
  else Probar en Sonidos
    API->>API: Guardar clip temporal ligado al runtime
    API->>Backend: Publicar identificador de clip
    Backend-->>Source: Evento de prueba
    API-->>Panel: 204 enviado
    Source->>API: Recuperar clip con credencial privada
    API-->>Source: Clip de un solo uso
    Source->>Source: Reproducir
  end
```

Un 204 confirma el envío, no que la fuente ya haya terminado de reproducirlo. Ante un fallo de validación, configuración, proveedor o entrega, la ruta devuelve el estado de error descrito en **API y entrega**.

## Uso: comando durante un LIVE

Conectar el LIVE desde **Conexiones** y mantener abierta la fuente de Sonidos o activar la lectura del panel. Un espectador autorizado escribe, por ejemplo, `!vhs Hola`. Cuando hay fuente de Sonidos, el audio se entrega allí; si no la hay, un lector activo del panel puede reproducirlo.

```mermaid
sequenceDiagram
  actor Viewer as Espectador
  participant Live as Backend LIVE
  participant Source as Fuente de Sonidos
  participant Panel as Lector del panel
  participant API as Next.js
  participant TTS as Servicio de síntesis
  Viewer->>Live: Comentario con comando de voz
  Live->>Live: Resolver catálogo y verificar audiencia
  alt Audiencia denegada o sin configuración
    Live->>Live: Descartar síntesis y registrar resultado
  else Audiencia permitida y fuente de Sonidos abierta
    Live-->>Source: Ticket firmado con comentario, sesión e intento LIVE
    Source->>API: Canjear ticket al recibirlo con credencial de la fuente
    API->>API: Validar sesión, firma, caducidad, repetición y pausa entre voces
    API->>TTS: Encolar síntesis del intento LIVE y resolver voz
    TTS-->>API: Audio validado
    API-->>Source: Audio
    Source->>Source: Reproducir
  else Audiencia permitida y lector del panel activo
    Live-->>Panel: Comentario autorizado
    Panel->>API: Solicitar síntesis por clave de voz
    API->>API: Validar sesión del propietario y límite
    API->>TTS: Sintetizar con adaptador registrado
    TTS-->>API: Audio validado
    API-->>Panel: Audio
    Panel->>Panel: Reproducir
  else No hay fuente ni lector activo
    Live->>Live: Omitir entrega
  end
```

`!voz` usa la síntesis del navegador y no llama a un proveedor externo. Los comandos del catálogo usan el flujo anterior. Los fallos del proveedor no provocan un cambio silencioso de voz.

En **Audio → Voces del chat**, las voces se buscan por nombre o comando y cada fila permite editar su audiencia. En **Audio → Lectura en esta PC** están el control de lectura y los ajustes de la voz del navegador. La [guía de Audio del estudio](audio-workspace.md) describe la fuente compartida.

## Agregar una voz de un proveedor existente

Agregar una entrada a `chatVoices`, por ejemplo (Stitch usa el hash de su página de Fish Audio):

Las voces disponibles actualmente son:

| Voz | Comando | Referencia Fish Audio |
| --- | --- | --- |
| Paisana Jacinta | `!vpj` | [Abrir perfil](https://fish.audio/es/app/m/61e907797ce848be99652566fe145125/) |
| Homero Simpson | `!vhs` | [Abrir perfil](https://fish.audio/es/app/m/134d19eda4c64cb0b2a84d93e327be3b/) |
| Stitch | `!vst` | [Abrir perfil](https://fish.audio/es/app/m/b7bf6ab569ee48b4ba9d1e98c3767ab9/) |
| Goku | `!vgk` | [Abrir perfil](https://fish.audio/es/app/m/9f850ee9ada24b20a6866825eaefd3f8/) |
| Mickey Mouse | `!vmm` | [Abrir perfil](https://fish.audio/es/app/m/a73c21076a8b47b7a17883ccb8a3e3a4/) |
| Barney | `!vbn` | [Abrir perfil](https://fish.audio/es/app/m/3c7dc89e37cc4907a7262df3cda01686/) |
| Keiko Fujimori | `!vkf` | [Abrir perfil](https://fish.audio/es/app/m/6def7fecbc9b49da95364466ae696879/) |
| Alberto Fujimori | `!vaf` | [Abrir perfil](https://fish.audio/es/app/m/1c16c9b955c64fd2821d83b35614abd3/) |
| El Chavo | `!vchavo` | [Abrir perfil](https://fish.audio/es/app/m/2b16da21d37b4398add33a2a6d8e420e/) |
| Kiko | `!vkiko` | [Abrir perfil](https://fish.audio/es/app/m/b6c810ebace844ada275e90cf1aab35c/) |
| Bart Simpson | `!vbs` | [Abrir perfil](https://fish.audio/es/app/m/8c367f956a4c426c8382cf1517d9dea4/) |
| Bob Esponja | `!vbe` | [Abrir perfil](https://fish.audio/es/app/m/d7a0824746854b5f894014f1fee7c83f/) |
| Porky | `!vporky` | [Abrir perfil](https://fish.audio/es/app/m/322311dc351c41a098731cd3466dc994/) |
| Pablo · Backyardigans | `!vpb` | [Abrir perfil](https://fish.audio/es/app/m/d4d6eb46bce24ae58d247739d01f609a/) |
| Bad Bunny | `!vbb` | [Abrir perfil](https://fish.audio/es/app/m/157fdeace1564ef59edfdceea2529e7d/) |
| Bad Bunny Música | `!vbbm` | [Abrir perfil](https://fish.audio/es/app/m/6b95e07214b745f68086b82f1a817315/) |
| Minions | `!vmn` | [Abrir perfil](https://fish.audio/es/app/m/1869128dc05a4e238980400fbdc6dbfb/) |
| Colombiana | `!vmc` | [Abrir perfil](https://fish.audio/es/app/m/36aa57efa60844bbaacb3e71ce322640/) |
| Susy Díaz | `!vsd` | [Abrir perfil](https://fish.audio/es/app/m/bbd4e6b4f3af48bd9297c0f9cb0559ae/) |
| Bebé | `!vbebe` | [Abrir perfil](https://fish.audio/es/app/m/3c6210107c2b4c2c82c7b236253a96e5/) |
| Melcochita | `!vmel` | [Abrir perfil](https://fish.audio/es/app/m/f5a97f9b5a3f4a2f8b8c1f6fefe410ad/) |
| Wendy Guevara | `!vwg` | [Abrir perfil](https://fish.audio/es/app/m/5a48b199c5af4b6c87d34a536c4813f0/) |

Cada voz usa el hash de su página de Fish Audio como `voiceId`. No requiere una ruta, adaptador ni variable de entorno nuevos.

Cada voz usa el hash de su página de Fish Audio como `voiceId`. No requiere una ruta, adaptador ni variable de entorno nuevos.

Cada voz usa el hash de su página de Fish Audio como `voiceId`. No requiere una ruta, adaptador ni variable de entorno nuevos.

```js
{ key: 'nueva_voz', command: 'vnueva', label: 'Nueva voz', provider: 'fish', voiceId: 'ID_O_HASH_DEL_PROVEEDOR' },
```

`key` es la identidad estable de la voz y de su audiencia: conservarla al cambiar el ID del proveedor. `command` no lleva `!`; debe ser único, en minúsculas, y no puede ser `voz`. El ID es opaco y lo interpreta el adaptador.

El comando, selector de prueba, formulario de audiencia, tickets y síntesis usan esa entrada automáticamente. No se necesitan columnas ni migraciones por personaje. Una voz nueva empieza con la audiencia restringida predeterminada (moderadores o suscriptores). Publicar web y backend con el mismo catálogo.

## Agregar un proveedor

```mermaid
flowchart TD
  Start["Quiero agregar una voz"] --> Exists{"¿Su proveedor está registrado?"}
  Exists -->|Sí| Entry["Agregar entrada al catálogo con clave estable, comando e ID"]
  Exists -->|No| Adapter["Implementar contrato VoiceProvider"]
  Adapter --> Register["Registrar adaptador y configurar credencial del servidor"]
  Register --> Entry
  Entry --> Checks["Verificar catálogo, audiencias, pruebas y compilación"]
  Checks --> Publish["Publicar web y backend con el mismo catálogo"]
  Publish --> Test["Probar la voz en panel y fuente de Sonidos"]
```

1. Crear un adaptador en `web/src/features/chat-voice/providers/` que implemente `VoiceProvider`.
2. Registrarlo una vez en `providers/registry.ts` bajo una clave como `otro`.
3. Configurar en el servidor la variable indicada por `apiKeyEnv`.
4. Agregar las voces al catálogo con `provider: 'otro'` y sus respectivos IDs.

El adaptador construye la URL fija, autenticación, cuerpo y parámetros propios de la API. El contrato usa una solicitud HTTP que devuelve audio binario. Cada adaptador declara el MIME esperado en `contentType` (por ejemplo, `audio/mpeg` o `audio/wav`) y solicita ese formato al proveedor. El servicio verifica que la respuesta coincida y conserva ese tipo en el clip; las rutas del panel, LIVE y pruebas en Sonidos lo propagan sin convertirlo a MP3. Fish solicita MP3. El formato elegido debe ser reproducible por el navegador de destino. Una API que devuelva JSON o jobs asíncronos requiere ampliar el adaptador y su contrato de respuesta; no basta con cambiar una URL.

El servicio común controla credenciales, cancelación, 15 segundos para la solicitud y lectura completa, tamaño máximo de 1 MiB, tipo MIME y errores. No reintenta automáticamente: un reintento podría duplicar consumo y un ticket LIVE se canjea una sola vez. Se prueba un segundo adaptador simulado para verificar la independencia del servicio.

## Configuración de Fish

```dotenv
FISH_AUDIO_API_KEY=...
FISH_AUDIO_MODEL=s3-pro-free
```

La clave permanece en el servidor. El modelo se puede cambiar por entorno; si no se define, se usa `s3-pro-free`. Los IDs están en el catálogo. No se acepta desde el cliente una URL, una credencial o un ID arbitrario: solo claves y comandos registrados.

## API y entrega

`POST /api/chat-voice/synthesize` recibe `{ text, voice: 'nueva_voz', source?: true }`. Requiere origen permitido y una sesión activa. Valida el texto (máximo 140 caracteres Unicode, sin enlaces) y coloca la síntesis en una cola independiente por live. Cada cola procesa un audio a la vez y admite hasta 50 mensajes pendientes. El audio se devuelve con el `Content-Type` validado por el adaptador, o 204 cuando se envía a Sonidos. Respuestas: 400 entrada inválida, 401 sesión ausente, 403 origen inválido, 409 fuente no disponible, 429 cola llena, 503 configuración ausente, 502 fallo de síntesis o entrega.

La fuente canjea cada ticket al recibirlo, antes de reproducirlo, para que la espera de audio no venza el ticket de 30 segundos. Voces y stickers comparten una cola de reproducción FIFO de 50 pendientes, además del clip activo. No se reemplaza un pendiente ni se descarta por esperar ocho segundos; cuando la cola está llena se rechaza el evento nuevo y el sticker rechazado no activa su cooldown. El audio de voz preparado se libera al reproducirlo o cancelar la fuente. La síntesis LIVE usa una cola independiente por `sessionId` e intento de TikTok, también con 50 pendientes. El panel conserva su cola por sesión de login. El lector local conserva hasta 50 mensajes sin descartar por usuario o texto repetido. Si la cola de síntesis alcanza su límite, el servidor registra `synthesis queue full` y rechaza la solicitud.

Cada conexión a TikTok crea un UUID de intento. El ticket firmado contiene ese UUID y el backend lo incluye en `POST /api/internal/live-ended`, firmado con `LIVE_CONTROL_SECRET`, al terminar o desconectar. El endpoint cancela solo la cola de `sessionId:intento`; una cancelación tardía del intento anterior no alcanza la cola del LIVE nuevo aunque llegue después de `PATCH /api/chat-voice/session`. Esa reapertura del navegador sigue habilitando la cola del panel ligada al login. `stopLiveSession` cubre además el cierre de la cuenta. Si el login es reemplazado, el cierre del socket (`4401`) activa el endpoint de sesión para cancelar su cola. Los pendientes del intento cerrado se rechazan y se aborta su síntesis activa. Una síntesis ya aceptada por Fish Audio solo puede detenerse mediante su señal de cancelación.

```mermaid
flowchart LR
  A[Live A] --> QA[Cola A · 50 pendientes]
  B[Live B] --> QB[Cola B · 50 pendientes]
  C[Live C] --> QC[Cola C · 50 pendientes]
  QA --> FA[Fish Audio]
  QB --> FB[Fish Audio]
  QC --> FC[Fish Audio]
```

La API exige una clave explícita en `voice`: una clave ausente o desconocida devuelve 400. El único endpoint de síntesis es `/api/chat-voice/synthesize`.

El protocolo usa `X-Lukihub-Voice-Trace` para correlación, `X-Lukihub-Voice-Clip` para solicitar clips, y los eventos `audio-voice-live`, `audio-voice-preview` y `audio-voice-diagnostic`. El control firmado `voice-preview` comprueba o envía una prueba a la fuente. Los prefijos `voice-live:` y `voice-preview:` se declaran en el módulo compartido para que la fuente y el servidor usen la misma definición. La firma de tickets usa el prefijo LIVE como dominio y liga el comentario a la sesión y al intento LIVE.

No hay alias para el protocolo anterior. Desplegar web y backend juntos y recargar todas las fuentes abiertas; tickets y clientes de la versión anterior no son compatibles. Los enlaces privados de las fuentes conservan su URL.

Los tickets LIVE incluyen el comentario firmado y están ligados a una sesión, con caducidad y protección frente a repetición. La voz se resuelve contra el catálogo en el servidor. Las trazas contienen etapas y resultados, sin claves, texto ni cuerpos de errores del proveedor.

## Audiencias y migración

```mermaid
sequenceDiagram
  actor Owner as Propietario
  participant Form as Formulario de audiencia
  participant Action as Server Action
  participant DB as Supabase
  participant Live as Backend LIVE
  Owner->>Form: Guardar audiencia de una voz
  Form->>Action: Clave de voz y regla
  Action->>Action: Comprobar sesión y validar catálogo y regla
  Action->>DB: RPC set_live_chat_voice_rule
  DB->>DB: auth.uid(), RLS y actualización atómica de una clave
  DB-->>Action: Configuración con revisión incrementada
  Action->>Live: Sincronizar configuración por control firmado
  alt Backend disponible
    Live->>Live: Aplicar revisión más reciente
    Action-->>Form: Audiencia guardada
  else Sincronización fallida
    Action-->>Form: Guardada; volver a activar lectura para aplicarla
  end
```

Aplicar en orden `supabase/migrations/20261206145635_generalize_chat_voice_rules.sql` y `supabase/migrations/20261206145706_retire_character_voice_settings.sql` antes de desplegar el nuevo código. Añade `voice_rules` y la RPC `set_live_chat_voice_rule`. La RPC deriva el propietario de `auth.uid()`, respeta RLS, actualiza una clave de forma atómica y usa la revisión existente para sincronizar el backend. Dos formularios guardando distintas voces no sobrescriben sus reglas.

La segunda migración copia las reglas de las antiguas columnas de personajes a `voice_rules`, conserva las reglas JSON que ya se hubieran guardado y después elimina esas columnas. Ese mapeo histórico existe solo en SQL de migración: el código de ejecución consulta y escribe exclusivamente reglas por clave del catálogo. Una voz sin regla guardada recibe la audiencia restringida predeterminada. Volver al código anterior requiere restaurar el esquema y sincronizar los permisos; no basta con revertir los binarios.

Los clips de prueba y los límites de solicitudes/tickets siguen en memoria del proceso. El despliegue actual requiere una instancia de web o afinidad para recuperar clips; varias réplicas requerirán almacenamiento y límites compartidos. Esta refactorización no añade almacenamiento distribuido.

### Aplicación verificada el 6 de diciembre de 2026

Las dos migraciones se aplicaron al proyecto de pruebas conectado `22jair's Project` (`axjegukjwfiiyfgbnhza`). Los archivos usan las versiones registradas por Supabase:

| Versión | Migración | Resultado |
| --- | --- | --- |
| `20261206145635` | `generalize_chat_voice_rules` | Aplicada: mapa de reglas, validación y RPC |
| `20261206145706` | `retire_character_voice_settings` | Aplicada: conversión de permisos y retiro de columnas |

Se verificó que las dos configuraciones existentes conservan exactamente sus audiencias y niveles: la huella agregada de permisos anterior y posterior coincide. Las cuatro columnas antiguas ya no existen y RLS continúa activo. No quedaron fixtures de las pruebas en la base.

La prueba de conversión `live_voice_settings_migration.sql` pasó en PostgreSQL 17 temporal con datos de prueba, incluido el caso de reglas JSON previamente guardadas. `live_chat_voice_settings.sql` y `live_voice_rules.sql` pasaron tanto allí como en el proyecto Supabase, con rollback de sus fixtures. El servidor temporal se detuvo al finalizar.

La aplicación del esquema no despliega web ni backend. Sigue siendo necesario publicar ambas partes del protocolo genérico y recargar las fuentes abiertas. Para otro entorno, comprobar su historial y aplicar las migraciones que falten antes de desplegar.

## Verificación

Para verificar la conversión de permisos, ejecutar `supabase/tests/live_voice_settings_migration.sql` con `psql -v ON_ERROR_STOP=1 -f` en una base desechable migrada hasta `20261206145635`. La prueba aplica la migración siguiente dentro de una transacción, verifica que las reglas previas se copian sin sobrescribir el JSON existente y que las columnas de personajes se eliminan, y revierte todo al finalizar.

`web/test/voice-delivery-types.test.cjs` comprueba con proveedores simulados MP3 y WAV que el panel, la fuente LIVE y la prueba manual en Sonidos conservan tanto el MIME declarado por el adaptador como los bytes del clip. La validación del servicio sigue rechazando formatos distintos del declarado.

Ejecutar `npm run typecheck:web`, `npm test` y `npm run build`. Las pruebas cubren catálogo, adaptador alternativo, credenciales ausentes, selección explícita de voz, errores HTTP, formato, tamaño, cancelación, generación del panel y reglas nuevas con datos anteriores. Ejecutar además `supabase/tests/live_voice_rules.sql` y `supabase/tests/live_chat_voice_settings.sql` en una base de pruebas con las migraciones aplicadas. Para comprobar voces reales, probar cada voz en el panel y después en la fuente de Sonidos con las credenciales del entorno.
