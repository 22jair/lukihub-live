# Componentes compartidos de LukiHub Live

LukiHub Live es parte de LukiHub. Las muestras públicas no contienen fotos personales.

Los overlays conservan sus rutas y diseños propios. Las piezas que se repiten viven aquí, sin dependencias ni compilación. Se usan scripts clásicos para mantener el funcionamiento al abrir archivos locales.

| Archivo | Responsabilidad |
| --- | --- |
| `core.js` | SVG, nieve ambiental, rotación y escala de la escena. |
| `effects.js` | Ejecución de acciones y coordinación de animaciones. |
| `panel.js` | Selector, acciones, ejecución, reinicio, errores y navegación. |
| `panel.css` | Diseño adaptable del panel común. |
| `physics.js` | Gravedad, colisiones, límites y sacudida de pilas de círculos. |

## Añadir otro overlay

1. Crea `overlays/nombre/` con su HTML, dibujo, estilos y efectos específicos.
2. Carga `core.js` antes del JS propio. Para una escena con acciones de prueba, añade `effects.js`, `panel.js` y `panel.css`.
3. Mantén las muestras públicas con adornos genéricos. Las fotos de la comunidad se configuran desde el estudio.
4. Usa `OverlayCore.createRotation` y `createViewport` para los turnos y la escala.
5. Usa `OverlayEffects.parallel` para esperar a todas las animaciones, incluso cuando alguna falla.
6. Registra los mensajes y efectos específicos en `createController`. Su API es `execute(action, index)`, `busy` y `subscribe(callback)`.
7. Entrega ese controlador, la escena y los textos a `OverlayPanel.mount`. El panel aparece con `?panel=1`; `?overlay=1` fuerza la escena limpia.
8. Añade una ficha a `catalog.js`.

El controlador valida las acciones, evita solapamientos, pausa los turnos, bloquea el panel, muestra el mensaje y limpia los efectos. Al terminar o fallar, restablece el estado y reanuda los turnos. Los diseños no deben repetir ese ciclo.

La jarra define sus acciones de prueba en `interactions.js`. El árbol usa la rotación automática para mostrar los perfiles.

Para texto editable, el panel admite `fields: [{label, getValue, onChange, maxLength}]`. El componente crea los campos, los bloquea durante el efecto y sincroniza sus valores después de reiniciar.

Para opciones cerradas, usa `choices: [{value, label}]` en un campo. La bombonera reutiliza ese selector para las imágenes de regalo. No crea un segundo panel.

## Comprobaciones

Desde la carpeta del proyecto, ejecuta `npm test`.

Las pruebas cubren las fotos y la rotación del árbol, así como la simulación, el movimiento reducido y el reinicio de la jarra.

La simulacion de fisica dispone de reposo individual: los cuerpos asentados son inmoviles ante nuevos impactos. shake() es la unica accion que los despierta. La bombonera determina el rebose por la altura de la superficie, sin cuota numerica ni redistribucion de posiciones.
