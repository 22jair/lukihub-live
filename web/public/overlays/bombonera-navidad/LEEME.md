# Bombonera de Navidad

La fuente tiene fondo transparente, un lienzo de **420 × 680 px** e imágenes de regalo de **13 × 13 px**. El panel de LukiHub Live permite abrir la fuente privada, enviar un regalo de prueba y vaciar la Jarra.

## Cola y rebose

Cada evento válido suma su cantidad completa al conteo interno. La escena muestra hasta **8 piezas por evento** y conserva hasta **24 pendientes** en orden de llegada. Entra una pieza nueva cada 100 ms como máximo, con hasta dos pasos de simulación por cuadro.

Cuando se cubre la boca o se llega al tope de 600 piezas interiores, los nuevos regalos se desvían al piso. El rebose admite hasta **96 piezas entre el piso y las que están cayendo**. Al alcanzar ese límite, la pieza más antigua del piso cede su espacio. Si todas están cayendo, se omite la nueva pieza visual y se conserva el conteo. El rebose conserva el tamaño de los regalos y los que siguen en reposo mantienen su posición.

Vaciar cancela las animaciones, descarta la cola y reinicia el conteo. Al recargar, la fuente vuelve a empezar vacía.

## Código

- `live.js` lee los eventos y deduplica por ID antes de entregar la cantidad completa.
- `script.js` administra el conteo, la cola, las animaciones y el dibujo.
- `shared/physics.js` implementa gravedad, colisiones y reposo.
- `gifts.js` acepta imágenes de TikTok por HTTPS y usa el regalo local si la imagen falta o falla.
