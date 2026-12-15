# Galleta de la suerte: LIVE y demo local

La demostración está en `/galleta` y también en la pantalla del catálogo
`/panel/overlays/galleta`. En `/galleta` se puede probar directamente sin iniciar
sesión ni preparar el backend LIVE.

En la misma página se eligen categorías, se escribe un nombre de muestra y se
pulsa **Simular donita de 30 puntos**. La galleta se abre y revela una predicción. El
mensaje permanece visible durante 15 segundos con una barra de tiempo. Después
abre el siguiente turno o vuelve al diseño cerrado. Se puede simular una cantidad
de donitas y reiniciar la cola local. La donita y sus 30 puntos son únicamente un ejemplo para la demo.

Las seis categorías contienen 30 predicciones cada una: amor, Navidad, humor,
buena suerte, motivación y amistad. El listado de las 180 frases es de solo lectura.

## Configuración y activación del LIVE

En `/panel/overlays/galleta` se inicia sesión, se recuperan el estilo, el fondo y las
categorías guardados y se ofrece **Guardar configuración**. Solo se guarda esa
configuración por cuenta; el nombre y los resultados de la demo no se persisten.
`/galleta` sigue siendo una demo pública local que se reinicia al recargar.

1. Abre `/panel/overlays/galleta`, elige **Doughnut** y pulsa **Guardar
   configuración**. El selector usa el mismo catálogo local de `/panel/regalos`:
   **ID `5879`, 30 monedas**. No necesitas conectar el LIVE para elegirlo.
   Si un regalo guardado tiene un nombre anterior, el selector lo actualiza por ID
   al abrir el panel; los regalos guardados que no estén en el catálogo se conservan.
2. Conecta el LIVE desde `/panel/configuracion/conexiones` usando la conexión
   existente de la cuenta.
3. Copia el enlace privado y ábrelo como fuente de navegador de 360 × 400 en
   OBS o LIVE Studio. La clave está en `#key=...`; no compartir el enlace.
4. Recarga esa fuente después de guardar cambios de estilo, fondo, categorías
   o regalo. La configuración visual se carga al abrirse, sin notificaciones
   automáticas ni consultas por cada participación.

Sin regalo seleccionado, las donitas reales no activan la galleta. La demo
pública continúa funcionando sin iniciar sesión ni conectar un LIVE.
**Simular donita de 30 puntos** y el campo de cantidad prueban la misma cola
solo en la vista del panel; no envían regalos a OBS.

La cola acepta el ID del regalo configurado, aunque el evento no incluya nombre,
y también admite una coincidencia por nombre, ignorando mayúsculas y espacios
externos. El precio no se usa para activar. Al normalizar se elige el primer
nombre de texto que no esté vacío después de aplicar `trim()`.

Se reutiliza `web/src/features/gifts/data/catalog.json`; el servidor envía al panel
solo IDs y nombres. No se copia el catálogo ni sus imágenes a la fuente OBS.
Se retiraron la consulta de regalos a TikTok, el botón de carga y su API/control
interno. No hay espera de metadatos ni cola adicional de identificación: los
regalos con el ID elegido se encolan desde el primer evento, incluso sin nombre.
El SDK conserva `enableExtendedGiftInfo: false`; jarra, chat y audio no dependen
del catálogo. Para actualizar sus datos, seguir el importador documentado en el
[README de la web](../web/README.md#catálogo-de-regalos).

## Flujo entre componentes

```mermaid
sequenceDiagram
  participant Panel
  participant Next
  participant DB as Configuración
  participant Node as Runtime y cola
  participant TikTok
  participant OBS
  Panel->>Next: Conectar LIVE
  Next->>DB: Leer regla guardada
  Next->>Node: Configurar y conectar (control firmado)
  Node->>TikTok: Una conexión por cuenta
  OBS->>Next: Resolver enlace privado
  Next->>DB: Validar clave y leer configuración/runtime
  Next->>Node: Aplicar revisión vigente
  Next-->>OBS: Configuración y credenciales de lectura
  OBS->>Node: WebSocket canal fortune
  TikTok-->>Node: Regalo o incremento de combo
  Node->>Node: Sumar cantidad y alternar personas
  Node-->>OBS: Apertura y predicción
  Node-->>OBS: Lectura de 15 segundos con barra
  Node-->>OBS: Siguiente turno o galleta cerrada
```

## Cola y tiempo de lectura

Cada unidad del regalo configurado genera un turno: 1,3 segundos de apertura
más **15 segundos completos de lectura**. La barra disminuye durante esa lectura.
La barra indica «Siguiente galleta» si hay turnos pendientes y «Volviendo a la
galleta» al finalizar la cola. Recibir más regalos actualiza esa indicación sin
reiniciar la lectura ni su barra.
Con movimiento reducido, disminuye en pasos de un segundo, sin movimiento
continuo. La apertura y la nieve siguen desactivadas; el contador no añade
temporizadores JavaScript y conserva el tiempo restante al reconectar.
No se interrumpe la predicción actual al recibir otro regalo. Después se abre
el siguiente turno; si no quedan pendientes, vuelve a la galleta cerrada.

Se acumulan cantidades por persona en memoria, sin crear un objeto por donita.
Los turnos alternan entre personas. Si Pepito manda 5 y Ana manda 2 durante el
primer turno, el orden es Pepito, Ana, Pepito, Ana, Pepito, Pepito, Pepito.
La bolsa estática se agota antes de repetir frases de las categorías activas.

Para los combos identificados se cuentan únicamente los incrementos nuevos de
`repeatCount`; ni las actualizaciones duplicadas, los retrocesos ni el cierre
`repeatEnd` vuelven a sumar unidades. La jarra conserva su normalización previa
de combos completos. [Referencia del conector sobre combos](https://ttlc.docs.isaackogan.com/guides/gifts/). Se reutiliza una sola conexión a TikTok por cuenta.

La cola pertenece a la cuenta en el servidor. Al cerrar todas sus fuentes se
pausa el reloj; al abrir una de nuevo, retoma la lectura y los pendientes.
El runtime no expira por falta de lectores mientras la galleta capture un LIVE
conectado o conserve turnos pendientes. Varias
fuentes de la misma cuenta comparten el mismo turno, sin consumirlo dos veces.
Recargar OBS y volver a iniciar sesión conservan la cola mientras siga vivo el
mismo proceso del backend. **Reiniciar el backend pierde esa cola**, según el
alcance acordado: no se guarda en BD ni se promete recuperar eventos que TikTok
no haya entregado. Solo se conservan los turnos pendientes, sin historial ilimitado.

El canal WebSocket `fortune` está aislado de jarra, audio, chat y otras cuentas.
La fuente recibe una instantánea al conectar y eventos al cambiar la cola o fase;
no hace sondeo HTTP. Una caída del socket reintenta con espera creciente hasta
30 segundos más variación. La misma recuperación funciona si la carga inicial
falla por un error de red, un timeout o un 503, incluso después de reiniciar el
backend: cuando el runtime vuelva a estar disponible, la fuente se recupera
sin recargarla manualmente. Los enlaces inválidos (401, 403 o 404) detienen los
reintentos y muestran un aviso. Al reconectar vuelve a resolver el vínculo de cuenta,
recupera el turno y no navega la página. Cerrar limpia socket, peticiones, timers,
listeners y copos. No se consulta BD por regalo ni por cada paso de la barra.

## Fondo y persistencia

El fondo queda limitado al cuadro redondeado; el exterior sigue transparente.
El color inicial corresponde al diseño del estilo: `#463929` en Clásico y
`#2d5140` en Navideño. El color personalizado conserva un degradado radial y
**Transparente para OBS** deshabilita el selector de color.
También oculta el borde y las sombras del cuadro, conservando su tamaño y la
decoración del estilo. Este comportamiento se aplica en el panel y en OBS.

Se guardan estilo, fondo, categorías y el ID/nombre del regalo elegido. No se
guardan nombres de participantes, resultados ni cola. La tabla
`live_fortune_settings` usa RLS por propietario. Las migraciones de fondo y
`20261215044156_configure_fortune_live_gift.sql` amplían su validación conservando
las configuraciones anteriores; no añaden una tabla para participaciones.
La RPC privada verifica el enlace de cuenta. La fuente recibe configuración y
credenciales de lectura del runtime, nunca la clave de control interno.
Las órdenes Next → Node están firmadas y el guardado exige origen y login vigentes.
Las cuatro migraciones incluidas ya se aplicaron al proyecto configurado durante
el desarrollo. En otro entorno deben aplicarse antes de publicar la web o
conectar el LIVE, porque la conexión carga la regla guardada.

## Organización del panel

La página separa las tareas de preparar el overlay y probarlo. En escritorio,
la columna izquierda reúne una vista previa con marco, el estado de la prueba y
los campos de nombre/cantidad; permanece visible al recorrer la configuración en pantallas con altura suficiente.
La derecha agrupa estilo, fondo, categorías y regalo, con Guardar al final de
ese bloque. La vista móvil pasa a una columna, con controles adaptables.

Los estilos se eligen mediante tarjetas con las ilustraciones existentes. El
fondo transparente se reconoce por un damero que solo aparece en la vista del
panel. El enlace privado y las instrucciones de OBS/LIVE Studio se despliegan
en su propio bloque; la biblioteca de 180 predicciones también es desplegable.
La simulación indica que es local para distinguirla de los regalos del directo.
Los campos tienen etiquetas visibles y los controles admiten teclado y foco.

Se aplica la skill de arquitectura de información para agrupar por tarea y
reducir contenido secundario visible. Son cambios de JSX y CSS del panel: se
reutilizan la cola, la persistencia, la fuente autónoma y las ilustraciones.
No se incorporan dependencias, fuentes tipográficas remotas ni imágenes nuevas.
La validación visual y la valoración de uso quedan a cargo del usuario.

## Diseño y estilos

La galleta cerrada muestra únicamente el título grande **Galleta de la suerte**.
El encabezado restablece su disposición y espaciado para no heredar el `h2`
flexible de la web: el texto queda centrado y separado de las esferas navideñas.
La ilustración se centra verticalmente dentro de la escena con su proporción
3:2 y el mismo tamaño; el ajuste se comparte entre panel, demo y fuente OBS.
Se retiran las frases decorativas pequeñas del encabezado, pie y firma. Al abrir
la demo se conservan los datos del resultado: avatar, nombre, categoría y predicción.
El panel conserva sus indicaciones de prueba, que no forman parte de la fuente.

La escena usa un lienzo adaptable de **360 × 400**, frente a los 480 × 560 de la
primera maqueta. Se reduce el área de dibujo conservando categoría, nombre y
predicción legibles. Esto no equivale a una medición de ahorro de CPU/GPU.

El selector permite alternar **Clásico**, con galleta dorada y tarjeta vainilla,
y **Navideño**, con lazo rojo, cascabeles, glaseado nevado y una guirnalda con
esferas rojas y doradas. El estilo es independiente de las categorías: una galleta
navideña puede revelar una predicción de amor o humor. Cambiar de estilo actualiza la vista sin sortear
otra frase. Cada estilo utiliza una ilustración WebP transparente local de
640 × 427 px; las dos mitades reutilizan la misma imagen, recortada por CSS.
Los archivos `cookie-classic.webp` y `cookie-christmas.webp` viven en
`web/public/overlays/fortune-cookie/`. El adorno estático `christmas-trim.svg`
añade ramas de pino, esferas colgantes, luces y una base nevada. La tarjeta usa
una franja roja y detalles dorados. No hay vídeo ni animaciones continuas.

Solo una simulación con el estilo navideño activa 12 copos decorativos durante una pasada
de 1,8 segundos, con desfases de hasta 440 ms (2,24 segundos en total). Los
copos se reinician al obtener otra predicción y se desvanecen completamente;
no hay bucles, canvas, librerías de partículas ni temporizadores adicionales.
La nevada se controla por simulación, independientemente de que la escena pase
de apertura a resultado. El último copo notifica el final con `animationend` y
retira los nodos; una simulación consecutiva reinicia los copos sin acumularlos.
Elegir Navideño con una predicción visible no inicia ni reinicia la nieve,
incluso después de alternar entre ambos estilos.
La nieve se dibuja detrás de la tarjeta para conservar la lectura. Reiniciar
la vista o cambiar al estilo clásico detiene el efecto. Cada simulación consulta
`prefers-reduced-motion`: si está activo, los copos no se montan. Mientras nieva,
un listener de esa preferencia cancela y retira los copos si se activa el movimiento
reducido; se elimina al terminar, cancelar o desmontar la demo. Desactivarlo no
reinicia la nevada: es necesaria otra simulación. No añade temporizadores ni
sondeo. El estilo sigue siendo independiente de las categorías.

Recursos locales de la escena (tamaño de archivo, sin medir tráfico ni CPU):

| Recurso                       | Dimensiones | Tamaño       | Uso                               |
| ----------------------------- | ----------- | ------------ | --------------------------------- |
| `cookie-classic.webp`         | 640 × 427   | 49.742 bytes | Ambas mitades del estilo clásico  |
| `cookie-christmas.webp`       | 640 × 427   | 63.640 bytes | Ambas mitades del estilo navideño |
| `christmas-trim.svg`          | 360 × 400   | ≈ 3,3 KB     | Decoración navideña estática      |
| `/images/default-avatar.webp` | 480 × 465   | 11.616 bytes | Avatar compartido con el árbol    |

La decoración navideña solo se monta al elegir ese estilo. No se añaden
paquetes, consultas, conexiones ni recargas por simulación. La muestra estática
del catálogo conserva el estilo clásico y el mensaje de ejemplo; su tira de
papel animada se reserva para la demo interactiva.

La apertura dura 1,3 segundos antes de revelar la tarjeta: una compresión breve,
separación por una línea irregular en el centro y salida de una tira de papel.
La tarjeta termina de desplegarse en 420 ms. Solo se animan `transform` y
`opacity`; la geometría del recorte permanece fija. Reiniciar cancela la apertura,
y `prefers-reduced-motion` muestra el resultado sin movimiento. En pantallas
estrechas, simular lleva la vista previa al centro después de actualizar el estado.

Junto al nombre aparece un avatar circular de 36 px. La demo utiliza la imagen
pública compartida `web/public/images/default-avatar.webp`, también usada por
el árbol. Si esa imagen no carga, se muestra la inicial del participante. No se
solicitan fotos remotas ni se incorporan controles de subida en esta fase.

## Contenido y ejecución

El banco único vive en `web/public/overlays/fortune-cookie/phrases.mjs`.
Cada texto anticipa un suceso personal a futuro con el tono de su categoría.
Humor añade un remate divertido y motivación anticipa avances. Evitar consejos
en imperativo, deseos y reflexiones generales en presente.

En la demo pública las preferencias son locales; el panel carga las guardadas
al abrirse y las conserva por cuenta al pulsar Guardar configuración.
La bolsa de frases se mezcla en memoria y se agota antes de repetir; cambiar la
selección prepara una nueva bolsa para la siguiente prueba.

El nombre admite hasta 32 caracteres; si se deja vacío o solo con espacios, se
muestra **Participante**. Al desactivar todas las categorías se muestra un aviso
y se bloquea la simulación. Durante la apertura se bloquean los estilos, las
categorías; se pueden seguir encolando donitas y **Reiniciar vista** sigue disponible y
cancela la apertura.
Reiniciar conserva las categorías, el nombre y la bolsa de frases; recargar la
página recupera los valores guardados en el panel o los iniciales en la demo pública.
El estilo elegido también se conserva al reiniciar la vista.

```mermaid
stateDiagram-v2
  [*] --> Espera
  Espera --> Abriendo: Simular con categorías activas
  Abriendo --> Resultado: Tras 1300 ms
  Abriendo --> Espera: Reiniciar vista
  Resultado --> Abriendo: Siguiente turno tras 15 segundos
  Resultado --> Espera: Sin pendientes tras 15 segundos
  Resultado --> Espera: Reiniciar vista
```

React controla directamente los nodos de la demostración y CSS anima la
apertura. Un temporizador corto revela el mensaje; se cancela al reiniciar o
desmontar. La demo utiliza la misma cola compacta, sin iframe ni bucles
de animación en reposo.

El panel entrega `window` como proveedor de temporizadores para conservar el
contexto de `setTimeout` y `clearTimeout`. Copiarlos a otro objeto provoca
`Illegal invocation` en el navegador, incluso durante la limpieza inicial de
efectos de Strict Mode. La prueba de ciclo de vida comprueba montaje, limpieza,
segundo montaje, simulación, reinicio y desmontaje con ese requisito de contexto.

La ficha del catálogo conserva una muestra estática autónoma en
`public/overlays/fortune-cookie/index.html`, reutilizando el banco y los estilos.
Sin parámetros muestra el ejemplo del catálogo; con el enlace privado carga
configuración y se suscribe a los turnos del LIVE.

Las dos rutas reutilizan `FortuneDemo` para el contenido y `FortunePanel` para la
interacción. `phrase-bag.mjs` solo selecciona predicciones; `model.mjs` define las
categorías. Los estilos de la escena se comparten con la muestra del catálogo y
los archivos `.d.mts` describen esos módulos para TypeScript. No se agregan
dependencias de paquetes.

La fuente recibe regalos reales a través del runtime existente. La simulación
del panel sigue siendo local y usa el mismo motor de cola y tiempos.

## Comprobación

Ejecutar `npm test`, `npm run typecheck:web`, `npm run build` y
`npm run format:web:check`. Si el formato global informa de archivos ajenos a la
galleta, comprobar por separado los archivos del cambio y documentar los avisos
preexistentes en el PR sin reformatearlos.
Probar visualmente abrir la galleta, cambiar de categoría y nombre, desactivar
todas las categorías, reiniciar durante la apertura y repetir la simulación.
Revisar ambos estilos y el avatar en la vista compacta y a 375 px de ancho.
Cambiar de estilo debe conservar la predicción; elegir Clásico debe retirar la
decoración navideña. Comprobar la nevada durante una apertura y que termine
tras 2,24 segundos, y repetir el regalo y el reinicio durante la animación.
Revelar en Clásico y elegir Navideño no debe montar copos. Tras una simulación
navideña, alternar Clásico/Navideño tampoco debe reiniciarlos; comprobarlo
durante la nevada y después de terminar. Una nueva simulación navideña sí debe
activar otra pasada, conservándola al aparecer la tarjeta.
Con movimiento reducido activo, una simulación navideña debe revelar el mensaje
sin montar copos. Activarlo durante una nevada debe retirarlos; desactivarlo no
debe iniciar otra pasada hasta la siguiente simulación.
Comprobar que el árbol sigue resolviendo su avatar genérico desde la ubicación
compartida. La comprobación visual de esta fase queda a cargo del usuario,
según su petición. No se han medido CPU/GPU ni memoria.

Las pruebas automatizadas comprueban la demo pública sin servicios externos,
el panel con preferencias, los permisos de las APIs, las 180 frases únicas
con 30 por categoría y el filtrado y agotamiento de la bolsa antes de repetir.
También cubren el caso de 5 + 2 donitas, los 15 segundos completos de lectura,
pausa y reanudación, cambio de login, aislamiento de cuentas y canales con
WebSockets reales, selección desde el catálogo local sin consultas remotas,
incrementos de combos sin duplicados, activación por ID sin nombre y por nombre
aunque cambie el ID, recuperación de 503
y errores de red iniciales, cancelación al cerrar, reconexión sin sondeo y vuelta
al diseño cerrado. También se comprueban cinco Doughnut sin nombre recibidos
antes de completar la conexión, su cierre duplicado, los nombres vacíos con
alternativas válidas y el nombre que el panel guarda desde el catálogo local.
Las pruebas del componente usan `matchMedia` y
reloj simulados para comprobar el montaje de copos con y sin movimiento reducido,
los cambios de preferencia durante la nevada y la retirada de sus listeners.
La integración está implementada. Falta validarla manualmente en OBS/LIVE Studio
con una donita real de TikTok; los tests sustituyen el proveedor externo y usan
WebSockets reales para comprobar el transporte. No se ha medido consumo de CPU/GPU.

## Origen de las ilustraciones

Las ilustraciones se crearon con la herramienta integrada `image_gen` (skill
`imagegen`) y se redujeron a WebP con Sharp. No se incorpora generación de
imágenes al producto. Prompts utilizados:

<details>
<summary>Ilustración clásica</summary>

Use case: stylized-concept. Asset type: transparent web game sprite. A single authentic Chinese fortune cookie, whole and unbroken, isolated with true transparent background. Premium hand-painted 3D storybook game illustration, warm golden baked wafer with delicate porous texture, toasted edges, soft highlights and soft realistic volume. A recognizable fortune cookie made from a thin circular wafer folded into a crescent and bent so its two rounded tapered tips point forward, deep curved inner fold and central pinched saddle. Front three-quarter view slightly from above, centered, nearly bilaterally balanced so it can be split vertically down its central crease for an opening animation. NOT a butterfly, NOT two disks, NOT a dumpling, NOT a croissant, NO triangular protrusions. No paper sticking out, no letters, no text, no confetti, no extra objects, no ground plane, no cast shadow outside the object. One cookie fills 85% of a landscape canvas, entire silhouette visible with small transparent margins. Warm appealing detailed food illustration, not an icon or vector flat shape.

</details>

<details>
<summary>Variante navideña, rediseñada a partir de la ilustración anterior</summary>

Use case: precise-object-edit. Edit target: the supplied transparent fortune-cookie game sprite. Redesign it as an unmistakably festive CHRISTMAS GIFT fortune cookie. Keep the recognizable folded fortune-cookie shape, front three-quarter camera angle, central crease, size and position, and landscape 3:2 canvas alignment. A bold luxurious deep crimson satin gift ribbon wraps around the two lobes, with a LARGE lush red bow tied at the upper center of the cookie, two flowing ribbon tails draped diagonally over its front. Small golden jingle bells and deep green holly leaves nestle below the bow. Rich ivory royal icing with a generous snowy sugar dusting along its toasted edges. Tiny red and green sugar stars. It must read immediately as a Christmas present from a distance at 250px wide, strong red/gold/ivory festive palette. Premium dimensional storybook food illustration with convincing pastry volume. The cookie itself remains clearly visible. Keep every decoration attached to the cookie; bow may extend slightly above its upper edge but the entire sprite fits inside the canvas with transparent margins. One cookie only. True transparent background, no haze or glow outside the object, no text, no ground plane, no detached objects, no cropped decoration.

</details>
