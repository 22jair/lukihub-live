# Galleta de la suerte: primera fase

La demostración está en `/galleta` y también en la pantalla del catálogo
`/panel/overlays/galleta`. En `/galleta` se puede probar directamente sin iniciar
sesión ni preparar el backend LIVE.

En la misma página se eligen categorías, se escribe un nombre de muestra y se
pulsa **Simular donita de 30 puntos**. La galleta se abre y revela una predicción. El
mensaje permanece visible para revisarlo; se puede simular otro regalo o
reiniciar la vista. La donita y sus 30 puntos son únicamente un ejemplo para la demo.

Las seis categorías contienen 30 predicciones cada una: amor, Navidad, humor,
buena suerte, motivación y amistad. El listado de las 180 frases es de solo lectura.

## Diseño y estilos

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

Las preferencias viven en el estado del componente y se reinician al recargar.
La bolsa de frases se mezcla en memoria y se agota antes de repetir; cambiar la
selección prepara una nueva bolsa para la siguiente prueba.

El nombre admite hasta 32 caracteres; si se deja vacío o solo con espacios, se
muestra **Participante**. Al desactivar todas las categorías se muestra un aviso
y se bloquea la simulación. Durante la apertura se bloquean los estilos, las
categorías y el botón de simular, pero **Reiniciar vista** sigue disponible y
cancela la apertura.
Reiniciar conserva las categorías, el nombre y la bolsa de frases; recargar la
página sí restaura todos los valores iniciales.
El estilo elegido también se conserva al reiniciar y vuelve a Clásico al recargar.

```mermaid
stateDiagram-v2
  [*] --> Espera
  Espera --> Abriendo: Simular con categorías activas
  Abriendo --> Resultado: Tras 1300 ms
  Abriendo --> Espera: Reiniciar vista
  Resultado --> Abriendo: Simular otro regalo
  Resultado --> Espera: Reiniciar vista
```

React controla directamente los nodos de la demostración y CSS anima la
apertura. Un temporizador corto revela el mensaje; se cancela al reiniciar o
desmontar. No hay iframe dentro de la demostración, colas de regalos ni bucles
de animación en reposo.

La ficha del catálogo conserva una muestra estática autónoma en
`public/overlays/fortune-cookie/index.html`, reutilizando el banco y los estilos.
No es una fuente LIVE ni se ofrece un enlace de transmisión.

Las dos rutas reutilizan `FortuneDemo` para el contenido y `FortunePanel` para la
interacción. `phrase-bag.mjs` solo selecciona predicciones; `model.mjs` define las
categorías. Los estilos de la escena se comparten con la muestra del catálogo y
los archivos `.d.mts` describen esos módulos para TypeScript. No se agregan
dependencias de paquetes.

Esta fase no añade API, base de datos, migraciones, conexión a TikTok, WebSocket,
credenciales, almacenamiento local ni política de caché especial. La integración
LIVE y la persistencia se abordarán cuando se soliciten.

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
compartida. La revisión visual se hizo en navegador; quedan pendientes pruebas
en OBS y LIVE Studio y mediciones de CPU/GPU y memoria.

Las pruebas automatizadas comprueban las dos rutas al renderizar sin servicios
externos, las 180 frases únicas con 30 por categoría y el filtrado y agotamiento
de la bolsa antes de repetir. Las pruebas del componente usan `matchMedia` y
reloj simulados para comprobar el montaje de copos con y sin movimiento reducido,
los cambios de preferencia durante la nevada y la retirada de sus listeners.
OBS, LIVE Studio y regalos reales pertenecen a la integración posterior.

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
