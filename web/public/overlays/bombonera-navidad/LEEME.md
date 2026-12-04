# Bombonera de Navidad

Fuente transparente: **600 x 680 px**. Sin tapa, imagenes de tamano fijo (13 x 13 px).

- index.html: overlay limpio con una demostracion inicial.
- index.html?panel=1: controles de prueba.
- Anade demo=0 para empezar vacia.

## Caida y reposo

Los regalos caen, chocan, rebotan brevemente y se quedan donde se asentaron. Cada cuerpo entra en reposo individual y los regalos posteriores no lo empujan ni reorganizan.

No hay una cuota de 500 para el rebose. La capacidad depende del espacio ocupado: al alcanzar la boca de la jarra, los nuevos regalos resbalan por los bordes y se acumulan fisicamente en el piso. Alli tambien quedan en reposo. No desaparecen ni se vacian automaticamente.

La vista muestra solo la jarra y los regalos, sin titulos, mensajes, barra, contador ni porcentaje. El estado interno sigue registrando todos los regalos. Vaciar limpia ambas pilas; recargar tambien reinicia el estado.

## Panel y componentes

Llenar hasta la boca acelera la simulacion de caidas. No crea filas ni recoloca los regalos existentes. El numero final puede variar en cada llenado. Probar el rebose anade treinta regalos.

shared/physics.js implementa gravedad, rejilla espacial, colisiones y cuerpos en reposo. El resto de componentes comunes sigue en shared/. Las seis imagenes son muestras originales, no regalos oficiales de TikTok.

API: JarInteractions.execute('drop'), execute('rain'), execute('fill'), execute('overflow'). GiftJar.full indica si el contenido alcanza la boca; count es el total recibido; stored indica cuantos estan dentro; spilled cuantos rebosaron; onFloor cuantos llegaron al piso. No hay propiedad de capacidad numerica fija.

El rebose comprueba nueve franjas a lo ancho de la boca. Espera a cubrir el borde y formar un pequeno monticulo central antes de desviar nuevos regalos. Solo los que superan los laterales salen de la jarra; no se elimina el monticulo. El piso fisico y el dibujado coinciden en y=571, junto al extremo inferior de la base.

El lienzo ahora tiene 600 px de ancho. La jarra conserva sus dimensiones y queda centrada con 90 px extra por cada lado. El piso ocupa todo el ancho y el rebose varía su punto de caida entre la base y los bordes, con velocidad lateral variable. Los regalos asentados no se recolocan.
