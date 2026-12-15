# Audio del estudio

La sección **Audio** reúne la salida compartida de LIVE Studio u OBS y separa las tareas de configuración. La fuente privada existente reproduce MP3 de stickers y regalos, además de voces del catálogo; la lectura con la voz del navegador ocurre en la PC que tiene abierta esa página.

## Dónde se configura cada cosa

| Vista | Tarea |
| --- | --- |
| **Fuente de audio** (`/panel/audio`) | Copiar el único enlace privado, comprobar si hay una fuente conectada y abrir una prueba en navegador. |
| **Mis audios** (`/panel/audio/mis-audios`) | Subir MP3 de hasta 2 MB y escucharlos desde una biblioteca compartida. |
| **Stickers** (`/panel/audio/stickers`) | Sincronizar stickers, elegir un MP3 de Mis audios, ajustar volumen, espera y audiencia; probar en la fuente. |
| **Regalos** (`/panel/audio/regalos`) | Buscar un regalo, asignarle un MP3 de Mis audios, ajustar volumen, espera y audiencia, pausar y probar el sonido. |
| **Voces del chat** (`/panel/audio/voces`) | Buscar por nombre o comando, probar una voz aquí o en la fuente y editar su audiencia. |
| **Lectura en esta PC** (`/panel/audio/lectura`) | Activar `!voz` o la lectura del chat con la síntesis del navegador y ajustar voz, volumen y velocidad locales. |

El estado de la fuente aparece en las seis vistas. La URL privada completa se muestra únicamente en **Fuente de audio**. Las direcciones anteriores `/panel/sonidos` y `/panel/chat-voz` redirigen a **Stickers** y **Lectura en esta PC**.

En **Mis audios**, pulsa **Subir MP3** y elige un archivo de hasta 2 MB. El archivo aparece en la biblioteca y **Escuchar** permite comprobarlo en esta PC. Después, abre **Stickers**, selecciona uno y elige el archivo en **Audio de mi biblioteca**; el volumen, la espera y la audiencia pertenecen a esa asignación. Los archivos ya existentes aparecen en la nueva pantalla sin volver a subirlos. La biblioteca requiere una sesión vigente, pero no un LIVE conectado ni una fuente de audio abierta. No necesita configuración ni migraciones adicionales.

Si la biblioteca no carga, muestra un error con **Reintentar**. Una carga con extensión, contenido o tamaño inválidos se rechaza sin guardar el archivo. Si falla la escucha, se muestra el error; si el navegador impide reproducir automáticamente, utiliza el control de audio. En esta primera separación se mantienen la subida y la escucha; renombrar y eliminar archivos quedan fuera de este cambio.

Cada voz del catálogo muestra un avatar pequeño en `web/public/voice-avatars/`. La ruta se declara junto a la `key`, el comando y el proveedor en `web/public/shared/chat-voices.mjs`, por lo que la imagen conserva la misma identidad que usa el sintetizador y la configuración de audiencia.
Para añadir un avatar propio, guarda un archivo WebP con la clave de la voz como nombre y declara su ruta en la entrada del catálogo. Wendy Guevara usa wendy_guevara.webp. Si una voz no declara avatar, el catálogo le asigna la imagen predeterminada default.png de la misma carpeta.

## Recorrido durante un LIVE

```mermaid
flowchart LR
  Viewer[Comentario, sticker o regalo en TikTok] --> Live[Backend LIVE]
  Live -->|Sticker permitido| Source[Fuente de audio en OBS o LIVE Studio]
  Live -->|Incrementos del combo de regalos| Source
  Live -->|Comando de voz permitido| Source
  Live -->|Sin fuente y lector activo| Browser[Lectura en esta PC]
  Settings[Stickers y Voces del chat] -->|Reglas independientes| Live
```

La fuente conserva un solo enlace privado y una conexión de eventos, con dos reproductores internos: uno para regalos y otro para stickers y voces. Los regalos conservan sus reglas en `live_gift_sounds`; los stickers conservan sus reglas en `live_emote_sounds`; las voces conservan sus audiencias en `live_chat_voice_settings`. Los MP3 se gestionan por separado en `live_audio_assets`. La pantalla Mis audios usa `/api/audio-library` y no inicializa el reproductor ni sincroniza stickers. Stickers consulta la biblioteca actualizada fuera de su caché de reglas. La ampliación para regalos requiere la migración `20261215072019_add_live_gift_sounds.sql`, que añade sus reglas y permite a la fuente privada leer sus MP3. Conserva las reglas existentes de stickers. El estado compartido se consulta sin descargar la biblioteca de MP3 ni las reglas de stickers.

Para escuchar una voz, elige **Escuchar voz** en el panel o **Probar en la fuente de Sonidos** con la fuente conectada. El volumen y la velocidad de **Lectura en esta PC** afectan a la síntesis local; la fuente de Sonidos tiene su propia reproducción. Mantén abierta **Lectura en esta PC** durante el directo. Su enlace hacia Voces del chat abre otra pestaña para que puedas configurar el catálogo sin detener el lector local.

Si la fuente no aparece conectada, abre el enlace privado en LIVE Studio u OBS y verifica que el audio esté habilitado. Una pestaña de prueba puede ocupar el reproductor; ciérrala para que tome el turno la fuente de la transmisión. Si no cargan las reglas, revisa las migraciones existentes y la conexión a Supabase antes de guardar cambios.


## Regalos con audio

Abre **Audio → Regalos**, pulsa **Añadir regalo** y busca por nombre o ID en el selector visual. El filtro **Sin configurar** muestra los regalos que aún no tienen una asignación. El selector se cierra con Escape o con su botón de cierre y devuelve el foco a la pantalla de configuración. También puedes entrar desde **Configurar sonido** en una tarjeta del catálogo de Regalos; el enlace abre directamente su editor. Selecciona un MP3 de **Mis audios**, ajusta volumen (0–100 %), espera (0–30 s) y quién puede activar el sonido, y pulsa **Asignar sonido**. Para editar una asignación existente, usa **Guardar cambios**. Puedes asignar el mismo MP3 a varios regalos y stickers; cada asignación conserva sus ajustes y audiencia. La primera versión configura los regalos globales del catálogo existente.

**Tus regalos** reúne las asignaciones en una lista lateral con imagen, archivo, audiencia e indicador de estado. El editor muestra el regalo seleccionado y agrupa audio, reproducción, audiencia y activación. En pantallas pequeñas la lista pasa encima del editor. Las acciones de escucha quedan junto al audio y el guardado tiene su propio pie; quitar una regla es una acción separada. Desmarca **Sonido activo** para pausarlo conservando la asignación, o usa **Quitar sonido** para eliminar solo la regla; el MP3 permanece en la biblioteca. **Escuchar aquí** usa la configuración guardada y **Probar en la fuente** envía únicamente audio: no agrega regalos a la jarra ni activa la galleta. Guarda los cambios antes de probarlos. **Abrir biblioteca** abre Mis audios en otra pestaña para conservar el regalo que estás configurando; al volver se actualizan los archivos disponibles.

Las audiencias siguen exactamente el patrón de Stickers: **Moderadores**, **Suscriptores**, **Quiéreme** con nivel mínimo, o **Público**. Basta con cumplir una opción marcada; Público permite a cualquier espectador y desactiva las otras casillas. Las nuevas asignaciones comienzan con Moderadores y Suscriptores. Las asignaciones anteriores a la migración de audiencias conservan Público para mantener su comportamiento hasta que se editen.

El editor (`AudienceFields`), el lector de formularios (`readAudienceForm`), las etiquetas (`audienceLabel`) y el evaluador (`allowsAudience`) son compartidos con Stickers. Cada regla de regalo almacena únicamente `audience` y `minimum_fan_level`; los grupos, sus nombres y su lógica siguen definidos en `live-audience.mjs`. Los roles del espectador se leen de las insignias del evento de TikTok y viajan solo en el evento de audio; no se guardan en la regla ni en la biblioteca. El nivel de Quiéreme vinculado a otro creador no concede acceso al sonido de este LIVE.

La fuente evalúa la audiencia antes de deduplicar o aplicar la espera: un espectador sin permisos no consume el turno de otro que sí los tiene. Las pruebas manuales del propietario permiten escuchar una regla guardada sin simular la audiencia de un espectador, igual que en Stickers.

Al recibir un regalo individual, la fuente reproduce su MP3 una vez. En un combo de ocho rosas, encola ocho reproducciones, una por rosa, sin superponerlas. El normalizador incremental compartido con la galleta resta el acumulado anterior: una secuencia `1 → 3 → 8` aporta `1 + 2 + 5` reproducciones. Los duplicados, retrocesos y el cierre con la misma cantidad no vuelven a sumar. Si solo llega el cierre, se utiliza toda su cantidad; sin un identificador de combo se espera ese cierre para evitar sumar acumulados sin poder distinguirlos. La jarra sigue recibiendo únicamente el total final. Este tratamiento coincide con los [contadores acumulados del conector de TikTok](https://ttlc.docs.isaackogan.com/events/gifts-and-goals/).

La espera se aplica entre combos o regalos independientes del mismo tipo para toda la cuenta, independientemente del espectador; los incrementos de un combo ya aceptado no se descartan por esa espera. Para escuchar también todos los envíos independientes consecutivos, configura la espera en cero. El identificador del combo incluye el intento de conexión para no mezclar reconexiones. Los eventos sin una fuente conectada no se acumulan para más tarde. Los MP3 sin asignación, las reglas pausadas, el volumen cero y los espectadores fuera de la audiencia no reproducen audio.

Los regalos tienen su propio reproductor y cola FIFO, independientes de stickers y voces. Un regalo puede sonar mientras se reproduce una voz o un sticker, sin esperar a que termine ni interrumpirlo. Dentro del canal de regalos se reproduce un clip a la vez, por lo que las unidades del combo conservan el orden. Stickers y voces siguen compartiendo su cola original. Cada canal admite un clip activo, hasta 50 pendientes y ocho segundos por clip; llenar uno no ocupa espacio en el otro. Si un incremento de regalos supera el espacio libre de su canal, se encolan las reproducciones que caben y se descarta el resto; la prueba de la fuente avisa que el combo se encoló parcialmente o que la cola está llena. El panel también indica este límite. Los identificadores recordados se limitan a 512 entregas por reproductor y 512 combos en el de regalos.

Ambos reproductores reutilizan el mismo motor `createPlayback`, la biblioteca y una caché privada de cuatro MP3. Si necesitan el mismo archivo a la vez, comparten su descarga; cancelar uno no la aborta mientras el otro la necesite. La fuente conserva una sola lectura de configuración por actualización y un WebSocket. Cambiar reglas de regalos detiene solo su canal; cambiar reglas de stickers detiene solo stickers y voces. Desconectar el LIVE, perder la fuente activa, reconectar o cerrar la página cancela los dos canales. El botón **Reintentar audio** recupera los canales bloqueados por el navegador. Esta separación no requiere migraciones ni cambiar el enlace de OBS o LIVE Studio; recarga la fuente tras publicar la nueva versión. Reduce la espera causada por el otro canal, pero no elimina el tiempo de llegada desde TikTok ni la primera descarga del MP3.

```mermaid
flowchart LR
  Panel[Audio: Regalos] -->|MP3 de Mis audios| Rules[Reglas por cuenta]
  Rules -->|Configuración y URLs temporales| Source
  subgraph Source[Una fuente privada y un WebSocket]
    Cache[Caché compartida de MP3] --> Gifts[Reproductor y cola de regalos]
    Cache --> Chat[Reproductor y cola de stickers y voces]
  end
  TikTok[Regalo de TikTok] --> Normalize[Incrementos y deduplicación compartidos]
  Normalize -->|audio-live-gift| Gifts
  Test[Probar en la fuente] -->|audio-gift de prueba| Gifts
  Events[Stickers y voces] --> Chat
```

Al actualizar las reglas, se conserva la aceptación de los combos asociados a regalos que siguen activos y con volumen. Cambiar otro regalo no hace que sus incrementos vuelvan a caer en la espera entre combos. Cada incremento continúa evaluando los permisos actuales; pausar, silenciar o quitar la regla elimina su aceptación, y desconectar limpia todos los combos aceptados. La actualización mantiene el comportamiento existente de cancelar la reproducción y los pendientes del canal modificado.

Si el navegador bloquea un MP3, el reintento vuelve a resolver su archivo en la caché: reutiliza la URL vigente o descarga el MP3 otra vez si el otro canal lo expulsó. No guarda una URL revocada para reutilizarla. Las voces preparadas mantienen su recurso propio hasta reproducirse o cancelarse; reintentarlas no vuelve a canjear su ticket.

La migración `20261215073102_add_gift_sound_audiences.sql` amplía las reglas existentes con audiencia y nivel mínimo, valida ambos campos y los incluye en `giftRules` de la fuente. No copia los MP3 ni crea catálogos adicionales.

La configuración se guarda mediante `/api/gift-sounds`, con sesión vigente, origen válido y acceso por propietario. `live_gift_sounds` referencia la biblioteca mediante una clave compuesta por cuenta y archivo. La fuente obtiene `giftRules` junto a las reglas de stickers y solo puede firmar archivos asignados a esa misma cuenta con runtime activo. El enlace de OBS o LIVE Studio se conserva.

Si falla la carga, corrige la conexión o aplica la migración y pulsa **Reintentar**; el editor no guarda datos vacíos sobre una configuración que no pudo leerse. Si el backend no responde después de guardar, la regla se conserva y se avisa que la fuente actualizará al reconectar; una fuente conectada también consulta cambios cada minuto. Si falta la fuente al probar, abre el enlace privado y habilita su audio. La biblioteca y las reglas pueden consultarse sin un LIVE conectado; el panel intenta preparar el runtime para la fuente al abrirse.

Durante la conexión, el SDK puede entregar regalos mientras sigue pendiente la consulta complementaria del creador. Si la fuente está abierta, el intento vigente conserva todos los incrementos de audio en memoria, sin un tope de cantidad durante esta etapa, y los publica en orden después del estado `connected`, aplicando entonces la audiencia al creador identificado. Así, `1 → 3` durante la conexión y un cierre posterior en `8` aportan `1 + 2 + 5`, sin perder las tres primeras unidades. La cola provisional se descarta si el intento se cancela, falla o termina; si la fuente ya no está disponible al conectar, tampoco se reproduce. Los eventos recibidos sin fuente no se guardan. La galleta procesa cada incremento una sola vez; vaciar la cola provisional solo publica audio. Este comportamiento corresponde a la cola temporal del backend; la cola de reproducción de la fuente conserva el límite descrito arriba.

## Comprobaciones

Ejecutar `npm run typecheck:web`, `npm test` y `npm run build`. Comprobar manualmente las seis vistas en escritorio y móvil, la redirección de los enlaces anteriores, el estado de fuente conectada y desconectada, la subida y escucha de un MP3 en Mis audios, su asignación a un sticker y un regalo, las pruebas de regalo y voz en la fuente y una racha real con espectadores permitidos y restringidos, además de la lectura local en una pestaña separada.

Las pruebas automatizadas de regalos están en `backend/test/gift-audio.test.mjs`, `web/test/gift-sounds.test.cjs` y `web/test/emote-playback.test.cjs`. `supabase/tests/gift-sounds.sql` verifica RLS, validaciones y lectura por fuente en una transacción que termina en `ROLLBACK`; puede ejecutarse con `execute_sql` sobre el proyecto después de aplicar la migración.
