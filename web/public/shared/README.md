# Componentes compartidos de LukiHub Live

LukiHub Live es parte de LukiHub. Ari y su comunidad son los datos actuales de prueba, no la marca del producto.

Los overlays conservan sus rutas y diseños propios. Las piezas que se repiten viven aquí, sin dependencias ni compilación. Se usan scripts clásicos para mantener el funcionamiento al abrir archivos locales.

| Archivo | Responsabilidad |
| --- | --- |
| `profiles.js` | Identidad, nombre, etiqueta y URL de foto de cada persona. |
| `img/` | Una sola copia de cada foto compartida. |
| `core.js` | SVG, nieve ambiental, rotación y escala de la escena. |
| `effects.js` | Animaciones, partículas, halo, nieve y ejecución de acciones. |
| `panel.js` | Selector, acciones, ejecución, reinicio, errores y navegación. |
| `panel.css` | Diseño adaptable del panel común. |
| `physics.js` | Gravedad, colisiones, límites y sacudida de pilas de círculos. |

## Añadir otro overlay

1. Crea `overlays/nombre/` con su HTML, dibujo, estilos y efectos específicos.
2. Carga `profiles.js`, `core.js`, `effects.js` y `panel.js` antes del JS propio. Carga `panel.css` en el HTML.
3. Define las posiciones con `OverlayProfiles.place([[id, x, y], ...])`. Usa `profile.image` para la foto y `profile.label` para su nombre corto.
4. Usa `OverlayCore.createRotation` y `createViewport` para los turnos y la escala.
5. Crea los efectos con `OverlayEffects.createEffects(layer)`. Usa `parallel` para esperar a todas las animaciones, incluso cuando alguna falla.
6. Registra los mensajes y efectos específicos en `createController`. Su API es `execute(action, index)`, `busy` y `subscribe(callback)`.
7. Entrega ese controlador, la escena y los textos a `OverlayPanel.mount`. El panel aparece con `?panel=1`; `?overlay=1` fuerza la escena limpia.
8. Añade una ficha a `catalog.js`.

El controlador valida las acciones, evita solapamientos, pausa los turnos, bloquea el panel, muestra el mensaje y limpia los efectos. Al terminar o fallar, restablece el estado y reanuda los turnos. Los diseños no deben repetir ese ciclo.

Las acciones específicas siguen en `interactions.js` de cada overlay: viaje de la luz a la estrella para el árbol; pétalos que forman un copo para el jardín.

Los overlays sin personas pueden omitir `profiles` y `cards` al crear su controlador. En ese caso, `execute(action)` utiliza el índice cero por defecto. El panel oculta el selector de participantes cuando no recibe perfiles.

Para texto editable, el panel admite `fields: [{label, getValue, onChange, maxLength}]`. El componente crea los campos, los bloquea durante el efecto y sincroniza sus valores después de reiniciar.

Para opciones cerradas, usa `choices: [{value, label}]` en un campo. La bombonera reutiliza ese selector para las imágenes de regalo. No crea un segundo panel.

## Comprobaciones

Desde la carpeta del proyecto: `node --test tests/overlays.test.cjs tests/physics.test.cjs`.

Las pruebas verifican ambos overlays, los cuatro efectos, limpieza, movimiento reducido, errores, bloqueo, reinicio del panel, fotos y rutas. Usan un DOM mínimo y no sustituyen una revisión visual en navegador.

La simulacion de fisica dispone de reposo individual: los cuerpos asentados son inmoviles ante nuevos impactos. shake() es la unica accion que los despierta. La bombonera determina el rebose por la altura de la superficie, sin cuota numerica ni redistribucion de posiciones.
