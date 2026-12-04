# Legibilidad del backend

- Para refactorizacion y legibilidad, leer y aplicar [Code Simplifier](../.agents/skills/code-simplifier/SKILL.md) junto con estas reglas.

- Mantener el comportamiento y los mensajes de la API al refactorizar.
- Usar dos espacios, punto y coma, comillas simples y finales de linea LF.
- Escribir una sentencia por linea y usar llaves en condicionales y bucles.
- Separar bloques de validacion, preparacion, efectos y retorno con lineas en blanco.
- Preferir nombres que expliquen la intencion; evitar ternarios anidados y callbacks comprimidos.
- Dividir un metodo largo por etapas con nombre. No extraer helpers triviales solo para reducir lineas.
- Usar funciones para transformaciones sin estado. Usar clases cuando aclaren quien posee una sesion o recurso y su ciclo de vida.
- Mantener privados los detalles de implementacion y conservar pequenas las interfaces publicas.
- No anadir archivos, configuraciones o capas sin una responsabilidad existente que lo justifique.
- Comentar restricciones y decisiones; no narrar instrucciones evidentes del codigo.
- Mantener tambien legibles los escenarios y sustitutos de prueba.
- Ejecutar npm run format:backend y npm test desde la raiz al terminar cambios. Si faltan dependencias, informar que la comprobacion de Prettier quedo pendiente.
