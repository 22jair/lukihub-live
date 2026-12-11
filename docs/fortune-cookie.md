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
y se bloquea la simulación. Durante la apertura se bloquean las categorías y el
botón de simular, pero **Reiniciar vista** sigue disponible y cancela la apertura.
Reiniciar conserva las categorías, el nombre y la bolsa de frases; recargar la
página sí restaura todos los valores iniciales.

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

Las pruebas automatizadas comprueban las dos rutas al renderizar sin servicios
externos, las 180 frases únicas con 30 por categoría y el filtrado y agotamiento
de la bolsa antes de repetir. La validación visual de esta fase se hace en el
navegador; OBS, LIVE Studio y regalos reales pertenecen a la integración posterior.
