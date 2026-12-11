---
name: lightweight-overlays
description: Diseñar, crear o revisar overlays de LukiHub Live para OBS y LIVE Studio con carga mínima, configuración separada y recursos limitados. Usar al añadir fuentes, juegos activados por regalos o evaluar consumo de un overlay.
---

# Overlays ligeros de LukiHub Live

## Prioridad del producto

El usuario quiere evitar que las fuentes sobrecarguen la PC y consuman tráfico o servicios innecesarios. Evaluar tanto el costo por fuente abierta como el costo por evento. Más frases o categorías de texto no justifican más páginas, conexiones ni motores.

Distinguir memoria, CPU/GPU y red de la PC del costo del servidor o de servicios externos. Una URL no determina por sí sola un importe monetario. Cada instancia de fuente puede cargar su propio documento, ejecutar scripts y abrir conexiones; recibir un regalo no debe navegar ni recargar el documento.

## Contexto que revisar

- Leer `web/AGENTS.md`, `web/README.md` y los archivos del overlay afectado antes de implementar.
- Las fuentes viven como documentos autónomos en `web/public/overlays/`. El panel y catálogo viven en `web/src/features/` y `web/src/app/`.
- Revisar `web/src/features/catalog/overlays.ts`, `web/src/features/live/runtime.ts` y las rutas de resolución de fuentes antes de integrar enlaces.
- El enlace de jarra y la publicación del runtime están acoplados actualmente al tipo `gift-jar` en `web/src/features/live/links-repository.ts`. No asumir que un nuevo tipo ya está autorizado ni copiar sus credenciales sin revisar el flujo.
- `web/public/shared/README.md` contiene referencias históricas: comprobar archivos y consumidores reales antes de reutilizar un módulo.

## Separar edición y reproducción

- Usar React y los componentes del panel para editar configuración. La fuente de transmisión carga solo HTML, CSS, JS y recursos que necesita su escena.
- No cargar navegación, formularios, sesión de Google, catálogos completos ni bundles del panel en la fuente. No añadir un iframe por frase, categoría o participante.
- Mantener una URL estable por fuente necesaria. Categorías, filtros y variaciones se resuelven como datos dentro del mismo documento.
- Si se solicita agrupar varios overlays para reducir instancias, valorar una escena con módulos activables que cargue solo los elegidos. No migrar todos los overlays ni introducir un compositor como requisito de un juego pequeño.
- Las vistas previas públicas usan datos de muestra y no abren conexiones reales ni generan consumo de proveedores. Montarlas al necesitarse y detenerlas al dejar de usarse.

## Contenido y configuración

- Guardar las frases predeterminadas como un recurso de texto compartido y versionado. Separar los cambios por cuenta del contenido base para evitar copiar toda la colección por usuario.
- Una frase predefinida necesita identificador estable, categoría y texto. Añadir estado activo y personalización solo cuando el alcance lo requiera. Usar claves distintas para frases base y personalizadas. La edición o desactivación de una frase base puede guardarse como una modificación por identificador; permitir restaurarla.
- Guardar por cuenta solo configuración; añadir modificaciones y frases propias únicamente si se solicita edición. Definir límites explícitos de longitud y cantidad, validar en el servidor y renderizar texto como texto, nunca como HTML.
- Cargar la configuración efectiva al abrir la fuente. Resolver credenciales y configuración juntas cuando el flujo lo permita. Recibir cambios por una notificación con versión y actualizar una vez; evitar sondeos periódicos por defecto y agrupar cambios consecutivos.
- Cachear recursos públicos versionados. No compartir respuestas privadas entre cuentas ni cachear credenciales como si fueran recursos públicos.
- Elegir frases desde una bolsa mezclada en memoria y agotarla antes de mezclar de nuevo. Aplicar filtros de categorías antes de formar la bolsa; manejar un conjunto vacío sin bloquear la cola.
- El control de repeticiones por persona, si se solicita, tiene límites y caducidad. No crear historiales ilimitados ni escrituras por cada regalo para evitar una repetición.
- Aclarar el alcance de la aleatoriedad: en memoria se reinicia al recargar y dos fuentes independientes pueden diferir. Solo añadir coordinación en backend si se requiere que compartan exactamente la misma lectura.

## Transporte y eventos

- Reutilizar el runtime LIVE y la conexión al proveedor de la cuenta. Un nuevo overlay no inicia otra conexión a TikTok.
- Usar como máximo un WebSocket de eventos por instancia de la fuente para este juego. No prometer compartirlo entre URLs o procesos del navegador; los módulos de una escena compuesta sí pueden usar su mismo transporte.
- Filtrar los eventos necesarios y mantener pequeños los mensajes. No hacer peticiones HTTP, lecturas de configuración, consultas de base de datos ni llamadas a IA por regalo cuando basta procesarlo en memoria.
- Activar por `giftId`, no por nombre traducido o precio supuesto. Confirmar el identificador real antes de habilitar la regla.
- Aprovechar la normalización y deduplicación existentes. Definir cómo se trata un combo finalizado y no contar sus actualizaciones como regalos nuevos.
- Limitar colas y conjuntos de eventos recordados. Documentar qué ocurre al saturarse la cola y comunicarlo en el panel; no descartar participaciones silenciosamente ni prometer una cola infinita.
- Reconectar con espera creciente y variación aleatoria, sin sockets paralelos. Cancelar solicitudes, temporizadores, listeners y animaciones al destruir la instancia y cerrar el socket. Evitar reactivar una instancia destruida con una respuesta tardía.

## Animación y recursos

- Para una galleta que se abre, preferir CSS o Web Animations con `transform` y `opacity` y pocos nodos. No incorporar física, WebGL, video continuo ni bibliotecas grandes sin una necesidad visual concreta.
- Mantener el motor de animación en reposo entre participaciones; no dejar bucles JavaScript, partículas o temporizadores de efectos ejecutándose sin trabajo.
- Reutilizar los nodos de galleta, papel y texto. Eliminar elementos y referencias temporales al terminar o fallar cada efecto.
- Cargar recursos locales optimizados y fuentes del sistema por defecto. Evitar descargar imágenes por participante si el diseño solo necesita su nombre.
- No depender de que el panel permanezca abierto. Tratar la descarga o suspensión de una fuente según las señales reales del host; no asumir que estar oculta en OBS o LIVE Studio siempre cierra sus conexiones.

## Verificación proporcional

- En cambios de ejecución, comprobar apertura, reposo, una participación, ráfaga o combo, reconexión, configuración cambiada y cierre. Verificar que una repetición del evento no activa dos lecturas y que una configuración vacía tiene salida definida.
- Inspeccionar red: sin navegación por regalo, sin polling añadido por defecto, sin descargas repetidas del banco de frases y sin sockets duplicados. Las comprobaciones de salud o renovación necesarias se justifican por separado.
- Medir tamaño transferido, solicitudes, sockets y memoria/CPU en reposo y durante una ráfaga con el mismo entorno y configuración. Buscar crecimiento sostenido tras varios ciclos; no presentar estimaciones como mediciones ni prometer consumo cero.
- Probar en OBS o LIVE Studio cuando estén disponibles; si solo se probó en un navegador, declarar ese límite. Ejecutar los checks exigidos por los archivos AGENTS aplicables cuando se modifica código.
- Para una propuesta o cambio solo documental, revisar coherencia y enlaces; no ejecutar toda la suite de la aplicación sin motivo.

## Alcance vigente de la galleta de la suerte

La primera fase es una demostración visual local en `/galleta`, también disponible desde `/panel/overlays/galleta`. Usar 180 predicciones a futuro: 30 de amor, Navidad, humor, buena suerte, motivación y amistad, en un único `phrases.mjs`. El panel permite leerlas, elegir categorías, introducir un nombre y simular una donita de ejemplo de 30 puntos. Mostrar la animación dentro de esa misma página con React/CSS, sin iframe ni navegación por cada prueba. Las preferencias viven en memoria y se reinician al recargar.

No añadir conexión a TikTok, WebSocket, API de la galleta, base de datos, migraciones, enlaces privados, credenciales, almacenamiento local, bancos versionados ni políticas de caché especiales en esta fase. La integración y persistencia vendrán después, únicamente cuando el usuario las solicite. El catálogo puede conservar una muestra estática ligera. El listado es de solo lectura; no se editan ni agregan frases. Cada mensaje debe anticipar un pequeño suceso personal, manteniendo el tono de su categoría; evitar consejos o reflexiones genéricas.
