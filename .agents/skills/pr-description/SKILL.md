---
name: pr-description
description: Redactar y revisar descripciones de Pull Requests de LukiHub Live con una estructura clara, verificable y orientada al caso de uso.
---

# Descripciones de Pull Request

Usa esta skill cada vez que se cree o actualice un Pull Request del proyecto.

La descripción debe contener exactamente estas secciones principales, en este orden. Debe permitir que otro agente entienda el cambio y haga code review sin reconstruir el contexto desde cero.

## Resumen

Explica con detalle:

- qué comportamiento existía y qué problema concreto se detectó;
- quién o qué flujo se veía afectado;
- cómo se reproduce el problema cuando sea posible;
- cuál es el caso de uso que se busca resolver;
- qué queda explícitamente fuera del alcance;
- cuál es el resultado esperado después del merge.

No describas solo la solución: explica primero por qué el cambio es necesario.

## Implementación

Describe los cambios relevantes que se agregan, modifican o eliminan. Incluye, cuando aplique:

- archivos, módulos, rutas o componentes principales afectados;
- recorrido de datos y cambios de estado;
- decisiones de arquitectura y por qué se eligieron;
- límites, validaciones, errores y comportamiento ante saturación;
- compatibilidad con flujos existentes y migraciones requeridas;
- riesgos conocidos, supuestos y puntos que el reviewer debe verificar;
- documentación relacionada.

Incluye un diagrama Mermaid cuando ayude a entender relaciones, flujo de datos, estados, concurrencia o aislamiento entre componentes; no agregues diagramas decorativos.

## Pruebas

Lista los comandos ejecutados, las pruebas automatizadas y sus resultados concretos. Para cada verificación indica si pasó, falló o quedó bloqueada. Distingue claramente:

- pruebas nuevas agregadas;
- pruebas existentes ejecutadas;
- fallos introducidos por el cambio;
- fallos preexistentes o problemas del entorno;
- comprobaciones manuales pendientes;
- riesgos que no pudieron validarse automáticamente.

No afirmes que una prueba pasó si el comando no se ejecutó o si falló parcialmente.

No uses una descripción genérica basada solo en archivos modificados. Enlaza la documentación del repositorio cuando el flujo tenga una guía asociada y menciona cualquier verificación pendiente antes del merge. La descripción debe ser específica para este PR, no una plantilla rellenada con frases vagas.
