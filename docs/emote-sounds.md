# Sonidos de emotes

El formulario está en `/panel/audio/stickers`. El enlace privado compartido con las voces del catálogo está en `/panel/audio` y usa la conexión a TikTok del panel `/panel/configuracion/conexiones`. La fuente reproduce audio en un documento HTML independiente.

## Prueba en local

1. Comprueba que el Supabase configurado en `web/.env.local` tenga [la migración de sonidos](../supabase/migrations/20261204160915_create_emote_sounds.sql). Aplica también [la migración de biblioteca](../supabase/migrations/20261204205109_create_live_audio_library.sql), que incorpora los archivos ya asociados. Si es un proyecto nuevo, aplica primero las migraciones anteriores. La migración agrega las tablas y el bucket privado. Usa tu clave publishable y los mismos ajustes de Google que ya usa la app.
2. Desde la raíz, corre `npm run dev:backend` y `npm run dev:web` en dos terminales. Entra con Google y abre `/panel/audio/stickers` en el origen de `APP_URL`.
3. Sube un MP3 de hasta 2 MB a **Mis audios**. En **Mis stickers**, selecciona **Sticker de prueba**, elige el archivo de tu biblioteca y guarda. Puedes asignar el mismo archivo a varios stickers. Eliminar una regla conserva el MP3. **Escuchar aquí** permite revisar el volumen en el panel.
4. Usa **Abrir prueba en navegador** y espera a que la fuente aparezca conectada. Pulsa **Probar audio guardado** en la fuente para oír un clip, o **Probar en la fuente** en el panel para elegir el sticker exacto. Si el navegador bloquea el sonido, pulsa **Reintentar audio** en la fuente.
5. Abre una segunda copia. Comprueba que muestre **En espera** y que solo suene la primera. Cierra la primera copia y repite el envío para probar el relevo.
6. Para probar con TikTok, conecta la cuenta en `/panel/configuracion/conexiones` y pulsa **Sincronizar stickers** en **Audio → Stickers**. Pide a un espectador que envíe el sticker. Cuando aparezca en la lista, asígnale un clip y elige **Quién puede activar el sonido**. Detén la sincronización y prueba el mismo sticker con espectadores que cumplan y que queden fuera de la regla. La pestaña de prueba muestra el último ID recibido y el resultado de aplicar la regla.

En TikTok LIVE Studio añade la URL de **Copiar enlace** como fuente **Enlace** con audio habilitado. En OBS usa **Fuente de navegador** y comprueba la salida del mezclador. Cierra primero la copia de prueba del navegador para liberar el reproductor. Para probar en la PC que emite, la URL local tiene que ser accesible desde esa misma PC.

## Datos y reproducción

En **Mis stickers**, selecciona uno y pulsa **Quitar sticker** para sacarlo del catálogo. La aplicación recuerda la decisión aunque el sticker vuelva a aparecer en un LIVE. Si tenía un sonido asignado, elimina esa regla y conserva el MP3 en **Mis audios**. Usa **Eliminar regla** para quitar solo el sonido y dejar el sticker disponible.

Para quitar varios, marca las casillas individuales o la de la cabecera y pulsa **Quitar seleccionados**. Seleccionar todos incluye los stickers de la lista y excluye el sticker de prueba.

La sincronización empieza apagada. Mientras está activa, el panel consulta stickers nuevos cada siete segundos si la pestaña está visible. Se detiene al pulsar **Detener sincronización**, al desconectar TikTok o unos segundos después de cerrar u ocultar la pestaña. Los sonidos configurados siguen reproduciéndose en la fuente activa.

Cada sticker tiene su propia audiencia. Por defecto están marcadas las casillas Moderadores y Suscriptores. Puedes combinarlas con Quiéreme o elegir solo Quiéreme y fijar el nivel mínimo del Club de fans. Basta con cumplir una de las casillas marcadas. Un nivel mínimo de 20 incluye el nivel 20 y los superiores. Público desactiva las demás casillas y admite a cualquier espectador. La sincronización y las pruebas manuales funcionan con todas las reglas.

El backend lee los roles y niveles de los eventos de TikTok. La fuente aplica la regla de cada sticker antes de poner el audio en cola. Al desplegar, aplica la migración de audiencia, actualiza web y backend juntos y recarga la fuente de audio en LIVE Studio u OBS.

- Un emote se identifica por ID del creador e ID del emote. El conector recoge emotes estructurados tanto en mensajes de emotes como dentro de comentarios. Si TikTok no entrega el ID del propietario, el formulario muestra el estado y evita asociar un emote a otro creador por error.
- Node mantiene un catálogo reciente de hasta 80 emotes por sesión. El formulario guarda los nuevos emotes al consultarlo. Supabase guarda las reglas por cuenta y los MP3 en un bucket privado. El servidor web conserva temporalmente hasta 32 catálogos de cuenta durante un minuto, con invalidación al editar y al detectar stickers nuevos. La fuente conserva hasta cuatro MP3 reproducidos (8 MiB de archivos como máximo) hasta su relevo o desconexión. La fuente resuelve la configuración con su enlace y obtiene URLs de audio de 45 segundos. Una migración SQL transaccional de prueba verifica aislamiento y revocación.
- Esperan hasta cuatro clips, con ocho segundos de vigencia. Cada clip puede sonar hasta ocho segundos. La espera por emote es configurable. Cada sesión activa tiene un solo reproductor y el relevo comienza con la cola vacía.
- En un despliegue posterior, el proxy HTTP debe aceptar solicitudes multipart algo mayores de 2 MB para permitir archivos de ese tamaño.
