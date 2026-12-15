# Audio del estudio

La sección **Audio** reúne la salida compartida de LIVE Studio u OBS y separa las tareas de configuración. La fuente privada existente reproduce tanto MP3 de stickers como voces del catálogo; la lectura con la voz del navegador ocurre en la PC que tiene abierta esa página.

## Dónde se configura cada cosa

| Vista | Tarea |
| --- | --- |
| **Fuente de audio** (`/panel/audio`) | Copiar el único enlace privado, comprobar si hay una fuente conectada y abrir una prueba en navegador. |
| **Mis audios** (`/panel/audio/mis-audios`) | Subir MP3 de hasta 2 MB y escucharlos desde una biblioteca compartida. |
| **Stickers** (`/panel/audio/stickers`) | Sincronizar stickers, elegir un MP3 de Mis audios, ajustar volumen, espera y audiencia; probar en la fuente. |
| **Voces del chat** (`/panel/audio/voces`) | Buscar por nombre o comando, probar una voz aquí o en la fuente y editar su audiencia. |
| **Lectura en esta PC** (`/panel/audio/lectura`) | Activar `!voz` o la lectura del chat con la síntesis del navegador y ajustar voz, volumen y velocidad locales. |

El estado de la fuente aparece en las cinco vistas. La URL privada completa se muestra únicamente en **Fuente de audio**. Las direcciones anteriores `/panel/sonidos` y `/panel/chat-voz` redirigen a **Stickers** y **Lectura en esta PC**.

En **Mis audios**, pulsa **Subir MP3** y elige un archivo de hasta 2 MB. El archivo aparece en la biblioteca y **Escuchar** permite comprobarlo en esta PC. Después, abre **Stickers**, selecciona uno y elige el archivo en **Audio de mi biblioteca**; el volumen, la espera y la audiencia pertenecen a esa asignación. Los archivos ya existentes aparecen en la nueva pantalla sin volver a subirlos. La biblioteca requiere una sesión vigente, pero no un LIVE conectado ni una fuente de audio abierta. No necesita configuración ni migraciones adicionales.

Si la biblioteca no carga, muestra un error con **Reintentar**. Una carga con extensión, contenido o tamaño inválidos se rechaza sin guardar el archivo. Si falla la escucha, se muestra el error; si el navegador impide reproducir automáticamente, utiliza el control de audio. En esta primera separación se mantienen la subida y la escucha; renombrar, eliminar archivos y configurar audio para regalos quedan fuera de este cambio.

Cada voz del catálogo muestra un avatar pequeño en `web/public/voice-avatars/`. La ruta se declara junto a la `key`, el comando y el proveedor en `web/public/shared/chat-voices.mjs`, por lo que la imagen conserva la misma identidad que usa el sintetizador y la configuración de audiencia.
Para añadir un avatar propio, guarda un archivo WebP con la clave de la voz como nombre y declara su ruta en la entrada del catálogo. Wendy Guevara usa wendy_guevara.webp. Si una voz no declara avatar, el catálogo le asigna la imagen predeterminada default.png de la misma carpeta.

## Recorrido durante un LIVE

```mermaid
flowchart LR
  Viewer[Comentario o sticker en TikTok] --> Live[Backend LIVE]
  Live -->|Sticker permitido| Source[Fuente de audio en OBS o LIVE Studio]
  Live -->|Comando de voz permitido| Source
  Live -->|Sin fuente y lector activo| Browser[Lectura en esta PC]
  Settings[Stickers y Voces del chat] -->|Reglas independientes| Live
```

La fuente sigue siendo un único reproductor: el enlace y las credenciales no cambian por mover los controles. Los stickers conservan sus reglas en `live_emote_sounds`; las voces conservan sus audiencias en `live_chat_voice_settings`. Los MP3 se gestionan por separado en `live_audio_assets`. La pantalla Mis audios usa `/api/audio-library` y no inicializa el reproductor ni sincroniza stickers. Stickers consulta la biblioteca actualizada fuera de su caché de reglas. No se combinan datos ni se requiere una migración. El estado compartido se consulta sin descargar la biblioteca de MP3 ni las reglas de stickers.

Para escuchar una voz, elige **Escuchar voz** en el panel o **Probar en la fuente de Sonidos** con la fuente conectada. El volumen y la velocidad de **Lectura en esta PC** afectan a la síntesis local; la fuente de Sonidos tiene su propia reproducción. Mantén abierta **Lectura en esta PC** durante el directo. Su enlace hacia Voces del chat abre otra pestaña para que puedas configurar el catálogo sin detener el lector local.

Si la fuente no aparece conectada, abre el enlace privado en LIVE Studio u OBS y verifica que el audio esté habilitado. Una pestaña de prueba puede ocupar el reproductor; ciérrala para que tome el turno la fuente de la transmisión. Si no cargan las reglas, revisa las migraciones existentes y la conexión a Supabase antes de guardar cambios.

## Comprobaciones

Ejecutar `npm run typecheck:web`, `npm test` y `npm run build`. Comprobar manualmente las cinco vistas en escritorio y móvil, la redirección de los enlaces anteriores, el estado de fuente conectada y desconectada, la subida y escucha de un MP3 en Mis audios, su asignación a un sticker y la prueba de una voz en la fuente, además de la lectura local en una pestaña separada.
