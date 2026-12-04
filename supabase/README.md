# Configuracion persistente de Live

La primera tabla de Live es public.live_settings. Guarda un usuario de TikTok por cuenta de Supabase Auth. La clave primaria user_id referencia auth.users y la fila se elimina si se elimina esa cuenta. No copia nombres, correos ni sesiones de Google.

La migracion de migrations/ ya esta aplicada al proyecto de pruebas conectado. Su version coincide con el historial de Supabase. Para otro proyecto, aplicar esa migracion antes de usar esta rama. El esquema solo agrega una tabla y sus politicas; la version de main anterior sigue funcionando.

Cada solicitud de la web utiliza el cliente Supabase de servidor con la sesion del usuario y la clave publishable existente. No hace falta una clave service_role. Las politicas RLS permiten leer, insertar y actualizar exclusivamente la fila cuyo user_id coincide con auth.uid(). El rol anon no tiene permisos. No se concede DELETE a usuarios de la aplicacion y la politica UPDATE impide reasignar una fila a otra cuenta.

tests/live_settings.sql comprueba la escritura, upsert, lectura, borrado del nombre guardado, validacion y aislamiento de dos identidades usando los roles reales authenticated y anon. Se ejecuta con permisos de administrador en el SQL Editor o mediante la conexion de administracion. Crea cuentas temporales dentro de una transaccion y hace ROLLBACK; no conserva cuentas ni configuraciones de prueba.

La tabla live_settings almacena configuracion, no el estado conectado. Guardar el usuario no inicia un LIVE. live_overlay_links conserva ahora el enlace permanente y la asociacion de su sesion temporal; el cierre de conexiones al cerrar sesion se implementara en el punto 4.
