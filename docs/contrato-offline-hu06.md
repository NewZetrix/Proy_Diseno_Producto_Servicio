# Contrato offline – HU06

## Acción crítica
PUT /api/emergencias/{emergenciaId}/salones/{salonId}/confirmacion
Auth: Bearer JWT, rol DOCENTE, salón propio, emergencia ACTIVA.

## Idempotencia
- 1ª vez PENDIENTE → A_SALVO + notificación padres (evento).
- Reintentos con mismo emergenciaId+salonId ya A_SALVO → 200, mismo estado, sin nueva notificación.

## Acceso offline
- Después de un login online exitoso, guardar en SecureStore un verificador PBKDF2 de la contraseña y la última sesión del usuario.
- Tras cerrar sesión, se permite volver a entrar sin red solo con una cuenta que ya inició sesión anteriormente en ese dispositivo.
- No se permite el primer login de una cuenta sin conexión. La contraseña no se guarda en texto plano.
- El JWT local puede haber vencido o haber sido revocado; una sesión offline solo permite consultar la copia local y encolar acciones. Para sincronizar, se necesita un JWT válido.

## Datos de emergencia
- Mientras hay conexión, guardar la emergencia activa y la lista de salones del docente (esta última por usuario).
- Sin red, abrir esa última copia, indicar que puede estar desactualizada y permitir confirmar el salón.
- Un dispositivo sin conexión no puede recibir una emergencia nueva creada en otro dispositivo si nunca la descargó. Para eso se requiere algún canal de comunicación disponible (internet o infraestructura local); el modo avión no transporta datos entre dispositivos.

## Cola cliente
1. Sin red, guardar `{userId, emergenciaId, salonId, createdAt}` en AsyncStorage; usar el token de la sesión actual al sincronizar, no guardar el JWT en la cola.
2. Al recuperar red, al abrir la app o al iniciar una nueva sesión, reenviar en orden las acciones del usuario autenticado.
3. 200, incluida una confirmación que ya estaba en A_SALVO, elimina la acción de la cola.
4. 401 conserva la cola y solicita iniciar sesión con internet. 403 también conserva la acción y muestra el error.
5. 409 elimina la acción porque la emergencia ya no está activa y avisa al usuario.
6. Mostrar «Sin conexión», el número de acciones pendientes y «Sincronizando» cuando aplique.

## Prueba de aceptación manual
1. Iniciar sesión online como docente y esperar a que Inicio muestre la emergencia activa; abrirla y comprobar que aparecen los salones.
2. Cerrar sesión, activar modo avión e ingresar con esa misma cuenta y contraseña previamente usada en el dispositivo.
3. Abrir la emergencia guardada, marcar el salón como a salvo y comprobar que queda como pendiente de sincronizar.
4. Recuperar la conexión y comprobar que aparece «Sincronizando» y que el salón termina registrado como A_SALVO.
5. Repetir con una cuenta que nunca inició sesión en ese dispositivo: el acceso offline debe rechazarse.

## Opcional
Header o campo lastSync en respuestas de lectura (futuro).