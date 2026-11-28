# TurnOS — Requisitos del MVP

> Estado: **APROBADA v1.0** (Henry, 2026-10-23). Las preguntas abiertas PA-01 a PA-27 quedaron
> resueltas con el valor por defecto propuesto (ver `decisions.md` ADR-007); los supuestos
> marcados `[PA-nn]` pasan a ser definitivos.
> Fecha: 2026-10-23
> Depende de: `constitution.md`
>
> Convenciones:
> - Cada historia tiene un identificador `REQ-NNN` estable. Nunca se reutiliza un número.
> - Los criterios de aceptación (CA) usan formato **EARS**:
>   `CUANDO <evento>, EL SISTEMA DEBE <respuesta>` / `MIENTRAS <estado>…` / `SI <condición>, ENTONCES…`.
>   Cada CA se numera `REQ-NNN.n` y es la base de al menos una prueba.
> - Prioridad: **M** = imprescindible para el MVP, **D** = deseable (entra si cabe en el hito).
> - Donde el requisito depende de una decisión que no está tomada, se marca `[PA-nn]` y se lista en
>   la sección 9, *Preguntas abiertas*. **Los supuestos marcados así no son definitivos**: están
>   escritos con el valor por defecto que propongo para poder avanzar, y se corrigen con la respuesta.

## Índice

1. Actores y vocabulario
2. Hito 1 — Fila virtual con QR (REQ-001 a REQ-017)
3. Hito 2 — Clientes y fidelidad (REQ-018 a REQ-022)
4. Hito 3 — Caja y comisiones (REQ-023 a REQ-029)
5. Transversales: cuentas, negocio, configuración (REQ-030 a REQ-034)
5b. Hito 4 — Servicios por barbero (REQ-035)
5c. Hito 5 — Experiencia del cliente (REQ-036 a REQ-039)
5d. Hito 6 — Aviso automático por WhatsApp (REQ-040 a REQ-043)
5e. Hito 7 — Membresía familiar (REQ-044 a REQ-048)
5h. Hito 11 — Limpieza y bioseguridad (REQ-060 a REQ-064)
5i. Hito 12 — Punto de venta de productos con comisión (REQ-065 a REQ-069)
5k. Hito 14 — Rendimiento percibido y medición (REQ-075)
6. Requisitos no funcionales (NFR)
7. Casos borde consolidados
8. Fuera de alcance del MVP
9. Preguntas abiertas

---

## 1. Actores y vocabulario

| Término | Definición |
|---|---|
| **Negocio** | Un tenant: la barbería. Tiene nombre, dirección, horario, servicios, barberos, clientes y caja propios. |
| **Dueño** | Usuario con rol administrador del negocio. Ve y configura todo. |
| **Barbero** | Usuario con rol barbero. Atiende turnos en una silla y registra sus servicios. |
| **Cliente** | Persona que toma turno. No tiene cuenta; se identifica con nombre y celular. |
| **Servicio** | Algo que se cobra por atender (corte, barba, corte + barba…). Tiene nombre, duración estimada en minutos y precio en COP. |
| **Producto** | Algo que se vende sin atención (helado, gaseosa). Tiene nombre y precio. |
| **Turno** | Una entrada en la fila: cliente + servicio(s) + barbero preferido (o "el que esté libre") + estado. |
| **Fila** | El conjunto de turnos del negocio que aún no han sido atendidos, ordenados. |
| **Llamar** | Acción del barbero de invitar al siguiente cliente a pasar a la silla. |
| **Venta / cobro** | Registro en caja de un servicio atendido o de productos vendidos, con medio de pago. |
| **Comisión** | Porcentaje del valor de un servicio que corresponde al barbero; el resto queda al negocio. |
| **Cierre de caja** | Resumen inmutable de las ventas de un día por medio de pago y por barbero. |

---

## 2. Hito 1 — Fila virtual con QR

### REQ-001 · Acceso a la fila por QR o enlace — M
**Como** cliente, **quiero** abrir la fila del negocio escaneando un QR en el local o tocando un
enlace que me compartieron por WhatsApp, **para** tomar turno sin instalar nada.

Criterios de aceptación:
- REQ-001.1 CUANDO un cliente abre la URL pública del negocio (`/<slug-del-negocio>`), EL SISTEMA
  DEBE mostrar el nombre del negocio, si está abierto o cerrado, cuántas personas hay en la fila y
  el botón "Tomar turno", sin pedir login.
- REQ-001.2 CUANDO el dueño abre la sección "QR de la fila", EL SISTEMA DEBE mostrar el QR de esa
  URL con un botón para descargarlo como imagen (PNG) lista para imprimir y un botón "Copiar
  enlace".
- REQ-001.3 CUANDO el dueño o barbero toca "Compartir por WhatsApp", EL SISTEMA DEBE abrir un enlace
  `wa.me` con el mensaje prellenado que incluye la URL pública.
- REQ-001.4 SI el negocio está cerrado o la fila está pausada, ENTONCES EL SISTEMA DEBE mostrar un
  mensaje claro ("Hoy abrimos a las 9:00 a. m." o "La fila está cerrada por hoy") y no permitir
  tomar turno.
- REQ-001.5 SI la URL no corresponde a ningún negocio activo, ENTONCES EL SISTEMA DEBE mostrar una
  página de "Negocio no encontrado" sin revelar información de otros negocios.

### REQ-002 · Aviso de privacidad y aceptación (Ley 1581) — M
**Como** negocio, **quiero** que el cliente acepte el aviso de privacidad antes de guardar sus
datos, **para** cumplir la Ley 1581 de 2012.

- REQ-002.1 CUANDO el cliente va a tomar turno por primera vez desde ese navegador, EL SISTEMA DEBE
  mostrar un texto corto de aviso de privacidad con enlace al texto completo y una casilla de
  aceptación **no marcada por defecto**.
- REQ-002.2 SI la casilla no está marcada, ENTONCES EL SISTEMA DEBE impedir enviar el formulario y
  explicar por qué.
- REQ-002.3 CUANDO el cliente acepta, EL SISTEMA DEBE guardar en la ficha del cliente la fecha y
  hora de aceptación y la versión del aviso aceptado.
- REQ-002.4 CUANDO un cliente ya aceptó la versión vigente del aviso (identificado por celular),
  EL SISTEMA DEBE mostrar el recordatorio en una línea ("Ya aceptaste nuestra política de datos")
  sin exigir marcar la casilla de nuevo.
- REQ-002.5 CUANDO el dueño publica una versión nueva del aviso, EL SISTEMA DEBE volver a pedir
  aceptación a todos los clientes en su siguiente turno.

### REQ-003 · Tomar turno — M
**Como** cliente, **quiero** dejar mi nombre, celular, el servicio que quiero y mi barbero
preferido (o "el que esté libre"), **para** entrar en la fila.

- REQ-003.1 La portada del negocio (`/<slug>`) DEBE mostrar, mientras la fila está abierta, el
  formulario de turno con: servicio (obligatorio, servicios activos del negocio con precio), barbero
  (obligatorio: barberos **disponibles hoy** más "El primero libre", seleccionada por defecto),
  nombre (obligatorio) y celular (obligatorio), y el botón "Tomar turno" (ADR-052; antes estaba en
  una segunda pantalla, `/<slug>/turno`, que ahora lleva a la portada). *Hito 20 (ADR-063): los
  mismos datos se piden en 3 pasos (REQ-088) y el botón final dice "Confirmar turno".*
- REQ-003.2 CUANDO el cliente escribe un celular, EL SISTEMA DEBE aceptar 10 dígitos que inicien en
  3 (con o sin espacios, con o sin `+57`), normalizarlo a E.164 y rechazar cualquier otro formato
  con un mensaje en español.
- REQ-003.3 CUANDO el cliente envía el formulario válido, EL SISTEMA DEBE crear el turno en estado
  `esperando`, asignarle una posición al final de la fila correspondiente y redirigir a la pantalla
  "Mi turno" (REQ-004) en menos de 2 segundos en red 4G.
- REQ-003.4 CUANDO se crea el turno, EL SISTEMA DEBE crear o actualizar la ficha del cliente de ese
  negocio por celular (nombre más reciente, última visita) — ver REQ-018.
- REQ-003.5 SI ya existe un turno **activo** (`esperando`, `llamado` o `en_servicio`) con el mismo
  celular en ese negocio, ENTONCES EL SISTEMA DEBE no crear uno nuevo y en su lugar abrir la
  pantalla "Mi turno" del turno existente con el aviso "Ya tienes un turno en la fila".
- REQ-003.6 El cliente puede escoger un solo servicio por turno en el MVP `[PA-03]`.
- REQ-003.7 CUANDO el cliente toma turno, EL SISTEMA DEBE recordar en el navegador (localStorage)
  nombre y celular para prellenar la próxima vez; el celular nunca se muestra completo en la URL.

### REQ-004 · Ver mi turno en tiempo real — M
**Como** cliente, **quiero** ver mi posición en la fila y cuánto falta, **para** llegar justo a
tiempo al local.

- REQ-004.1 CUANDO el cliente abre "Mi turno" (URL con token no adivinable, `/t/<token>`), EL
  SISTEMA DEBE mostrar: nombre del negocio, su nombre, servicio, barbero asignado o "El que esté
  libre", **posición** ("Vas de 3.º", ADR-052), **personas delante**, **tiempo estimado** en minutos y el
  estado del turno.
- REQ-004.2 MIENTRAS el turno esté activo, EL SISTEMA DEBE actualizar posición y tiempo estimado
  sin que el cliente recargue, en menos de 3 segundos desde que cambia la fila.
- REQ-004.3 CUANDO el turno pasa a `llamado`, EL SISTEMA DEBE mostrar de forma destacada "¡Es tu
  turno! Pasa a la silla de <barbero>" y, si el navegador lo permite, vibrar/sonar.
- REQ-004.4 CUANDO el turno pasa a `en_servicio`, `terminado`, `cancelado` o `no_llego`, EL
  SISTEMA DEBE mostrar el estado final correspondiente en español y, en `terminado`, un mensaje
  de agradecimiento.
- REQ-004.5 El tiempo estimado DEBE calcularse con el algoritmo de `design.md` a partir de la
  duración de los servicios de los turnos que están delante y la cantidad de barberos activos, y
  mostrarse redondeado a 5 minutos ("≈ 25 min"); cuando el cliente es el siguiente, mostrar "Eres el
  siguiente".
- REQ-004.6 CUANDO el cliente reabre el enlace después de cerrar el navegador, EL SISTEMA DEBE
  mostrar el estado actual del mismo turno (el estado vive en el servidor, no en el navegador).
- REQ-004.7 SI el token no existe, ENTONCES EL SISTEMA DEBE responder "Este turno no existe o ya
  terminó" sin revelar datos.
- REQ-004.8 "Mi turno" DEBE tener arriba a la izquierda una flecha "Volver a <negocio>" que lleva a
  la portada del negocio, en cualquier estado del turno; volver no cancela ni cambia el turno.
  (Agregado 2026-11-15, aprobado por Henry: con el turno activo no había cómo salir.)

### REQ-005 · Cancelar mi turno — M
**Como** cliente, **quiero** cancelar mi turno, **para** no hacer esperar a nadie si no voy a ir.

- REQ-005.1 MIENTRAS el turno esté en `esperando` o `llamado`, EL SISTEMA DEBE mostrar en "Mi
  turno" el botón "Cancelar mi turno" con confirmación.
- REQ-005.2 CUANDO el cliente confirma, EL SISTEMA DEBE pasar el turno a `cancelado` (motivo:
  cliente), recalcular posiciones de los turnos siguientes y notificar en tiempo real a los
  barberos y a la pantalla pública.
- REQ-005.3 CUANDO el turno está `en_servicio` o en un estado final, EL SISTEMA DEBE ocultar el
  botón.

### REQ-006 · Vista de fila del barbero — M
**Como** barbero, **quiero** ver desde mi celular quién sigue, **para** atender en orden.

- REQ-006.1 CUANDO el barbero abre "Mi fila", EL SISTEMA DEBE mostrar: (a) su turno actual (si lo
  hay) y (b) la lista ordenada de turnos que le corresponden: los que lo eligieron a él más los de
  "el que esté libre", intercalados según el orden de llegada global.
- REQ-006.2 Cada turno DEBE mostrar nombre del cliente, servicio, duración, hace cuánto llegó y si
  lo eligió a él o a "cualquiera".
- REQ-006.3 MIENTRAS la vista esté abierta, EL SISTEMA DEBE actualizarla en tiempo real (nuevos
  turnos, cancelaciones, turnos tomados por otro barbero).
- REQ-006.4 EL SISTEMA DEBE mostrar un indicador de estado propio del barbero: `disponible`,
  `en servicio`, `en pausa` (REQ-010).
- REQ-006.5 CUANDO otro barbero llama a un turno de "el que esté libre", EL SISTEMA DEBE retirarlo
  de la lista de los demás barberos en tiempo real.

### REQ-007 · Llamar al siguiente, en servicio, terminado — M
**Como** barbero, **quiero** llamar al siguiente y marcar "en servicio" y "terminado" con un toque,
**para** que la fila avance sola.

- REQ-007.1 CUANDO el barbero toca "Llamar al siguiente" y está `disponible`, EL SISTEMA DEBE pasar
  a `llamado` el primer turno de su lista (REQ-006.1), asignarle ese barbero, registrar la hora de
  llamado y mostrar al barbero el nombre del cliente llamado.
- REQ-007.2 SI dos barberos tocan "Llamar al siguiente" sobre el mismo turno de "el que esté
  libre" al mismo tiempo, ENTONCES EL SISTEMA DEBE asignarlo a uno solo y mostrar al otro el
  siguiente disponible (sin error visible ni turno duplicado).
- REQ-007.3 CUANDO el barbero toca "Ya está en la silla", EL SISTEMA DEBE pasar el turno a
  `en_servicio`, poner al barbero `en servicio` y registrar la hora de inicio.
- REQ-007.4 CUANDO el barbero toca "Terminado", EL SISTEMA DEBE pasar el turno a `terminado`,
  registrar la hora de fin, poner al barbero `disponible` y abrir el registro del cobro (REQ-023;
  en el Hito 1, solo marca terminado).
- REQ-007.5 CUANDO el barbero tiene un turno `llamado` o `en_servicio`, EL SISTEMA DEBE deshabilitar
  "Llamar al siguiente" hasta resolverlo (terminado, no llegó o cancelado).
- REQ-007.6 CUANDO el barbero toca "Llamar al siguiente" y no hay turnos para él, EL SISTEMA DEBE
  mostrar "No hay nadie en la fila".
- REQ-007.7 Todas las transiciones DEBEN registrarse en un historial del turno (quién, cuándo, de
  qué estado a cuál), para auditoría y para el reporte de ocupación.
- REQ-007.8 El barbero puede llamar a un turno específico (no solo el primero) desde la lista, por
  ejemplo cuando el primero avisó que viene tarde `[PA-04]`.

### REQ-008 · Cliente que no llega — M
**Como** barbero, **quiero** marcar que un cliente llamado no apareció, **para** seguir con el
siguiente.

- REQ-008.1 CUANDO un turno lleva en `llamado` más del tiempo de gracia configurado (por defecto
  **5 minutos** `[PA-05]`), EL SISTEMA DEBE resaltar el turno y habilitar el botón "No llegó".
- REQ-008.2 CUANDO el barbero toca "No llegó" (en cualquier momento tras llamar), EL SISTEMA DEBE
  pasar el turno a `no_llego`, liberar al barbero y notificar al cliente en su pantalla "Te
  llamamos y no estabas. Puedes tomar un turno nuevo".
- REQ-008.3 Un turno `no_llego` DEBE quedar en el historial del cliente (para la ficha, REQ-018) y
  **no** cuenta como visita para fidelidad.
- REQ-008.4 CUANDO el cliente marcado como `no_llego` vuelve a tomar turno el mismo día, EL
  SISTEMA DEBE permitirlo y colocarlo al final de la fila (no recupera su puesto) `[PA-05]`.

### REQ-009 · Aviso por WhatsApp cuando faltan 2 turnos — M
**Como** barbero, **quiero** avisarle al cliente con un toque cuando le faltan 2 turnos, **para**
que salga de la casa a tiempo.

- REQ-009.1 CUANDO a un turno le quedan exactamente **2 turnos delante** (según la lista del
  barbero que lo va a atender, o la lista global para "el que esté libre"), EL SISTEMA DEBE
  marcarlo visualmente en la fila del barbero con la etiqueta "Avisar" y mostrar un botón de
  WhatsApp.
- REQ-009.2 CUANDO el barbero toca el botón, EL SISTEMA DEBE abrir `https://wa.me/<celular>?text=`
  con un mensaje prellenado en español que incluya: nombre del cliente, nombre del negocio, que
  faltan ~2 turnos, el tiempo estimado y el enlace a "Mi turno". La plantilla es editable por el
  dueño (REQ-033).
- REQ-009.3 CUANDO el barbero vuelve de WhatsApp, EL SISTEMA DEBE marcar el turno como "avisado"
  (hora y quién) y cambiar la etiqueta a "Avisado ✓" para que nadie lo avise dos veces.
- REQ-009.4 El mismo botón DEBE estar disponible en cualquier turno de la lista (no solo a 2 de
  distancia), con el mensaje adaptado a la posición real.
- REQ-009.5 La implementación DEBE aislar el envío en un único módulo/interfaz
  (`NotificationChannel`) de modo que reemplazar `wa.me` por WhatsApp Cloud API no toque el resto
  del código (preparación, no implementación).

> Hito 6 (ADR-027): con el aviso automático activo, este botón queda como respaldo (REQ-040.7,
> REQ-040.8).

### REQ-010 · Barbero que se ausenta (pausa) — M
**Como** barbero, **quiero** ponerme en pausa (almuerzo, salida), **para** que no me asignen turnos
mientras no estoy.

- REQ-010.1 CUANDO el barbero toca "Pausar" estando `disponible`, EL SISTEMA DEBE ponerlo en
  `en pausa`, excluirlo del cálculo de tiempos y de la asignación de turnos "el que esté libre", y
  mostrar su estado al dueño y en la lista de barberos del formulario del cliente (REQ-003.1 lo
  muestra como "no disponible ahora" o lo oculta `[PA-06]`).
- REQ-010.2 SI el barbero tiene clientes `esperando` que lo eligieron específicamente, ENTONCES EL
  SISTEMA DEBE preguntarle: "Tienes N clientes esperándote. ¿Qué hacemos?" con opciones (a) "Los
  dejo esperando" (siguen asignados a él) y (b) "Que los atienda el que esté libre" (los turnos
  pasan a `barbero_preferido = cualquiera` **conservando su posición** en la fila).
- REQ-010.3 CUANDO un turno cambia de barbero por pausa, EL SISTEMA DEBE mostrar al cliente en "Mi
  turno" el aviso "Tu barbero se ausentó; te atenderá el primero que esté libre" (o el nuevo
  barbero).
- REQ-010.4 CUANDO el barbero toca "Volver", EL SISTEMA DEBE ponerlo `disponible`.
- REQ-010.5 CUANDO el barbero tiene un turno `llamado` o `en_servicio`, EL SISTEMA DEBE impedir la
  pausa hasta resolverlo.
- REQ-010.6 El dueño DEBE poder poner en pausa o reactivar a cualquier barbero (REQ-012).

### REQ-011 · Pérdida de conexión — M
**Como** barbero o cliente, **quiero** que la app no me engañe cuando se cae el internet, **para**
no duplicar acciones ni creer que algo se guardó cuando no.

- REQ-011.1 CUANDO el navegador pierde conexión con el servidor en tiempo real por más de 5
  segundos, EL SISTEMA DEBE mostrar una franja "Sin conexión. Reintentando…" en todas las
  pantallas con datos en vivo.
- REQ-011.2 CUANDO se recupera la conexión, EL SISTEMA DEBE volver a cargar el estado completo
  desde el servidor (no confiar en los eventos perdidos) y quitar la franja.
- REQ-011.3 CUANDO el barbero toca una acción (llamar, en servicio, terminado, no llegó) y la
  petición falla, EL SISTEMA DEBE mantener el botón en estado "guardando…", reintentar hasta 3
  veces con espera creciente y, si sigue fallando, mostrar "No se pudo guardar. Revisa tu
  conexión" sin cambiar el estado en pantalla.
- REQ-011.4 Cada acción de cambio de estado DEBE ser idempotente (enviar dos veces la misma
  transición no genera dos registros ni un estado inválido).
- REQ-011.5 CUANDO el cliente envía "Tomar turno" y la respuesta se pierde, EL SISTEMA DEBE evitar
  el duplicado por la regla REQ-003.5 y, al reintentar, mostrarle su turno existente.
- REQ-011.6 La PWA DEBE poder abrirse (shell) sin conexión y mostrar el último estado conocido con
  su hora ("Actualizado hace 2 min") en lugar de una pantalla en blanco.
- REQ-011.7 CUANDO una pantalla con datos en vivo vuelve a primer plano (se desbloquea el celular,
  se vuelve a la pestaña o el navegador la restaura desde su caché), EL SISTEMA DEBE volver a cargar
  el estado completo desde el servidor una sola vez, aunque lleguen varios avisos juntos, sin
  esperar al sondeo de 30 s ni a la reconexión.

### REQ-012 · Vista del dueño sobre la fila — M
**Como** dueño, **quiero** ver toda la fila del negocio y poder intervenir, **para** resolver
problemas sin estar detrás de una silla.

- REQ-012.1 CUANDO el dueño abre "Fila", EL SISTEMA DEBE mostrar todos los turnos activos del
  negocio en orden, con barbero preferido/asignado, estado y tiempo de espera transcurrido, más el
  estado de cada barbero.
- REQ-012.2 El dueño DEBE poder sobre cualquier turno: cancelar (motivo: negocio), marcar no
  llegó, reasignar a otro barbero o a "el que esté libre", y mover de posición (subir/bajar)
  `[PA-04]`.
- REQ-012.3 El dueño DEBE poder agregar un turno manualmente (cliente que llegó al local sin
  celular a la mano o sin querer registrarse) con nombre y celular opcional `[PA-07]`; sin celular
  no se crea ficha de cliente.
- REQ-012.4 El dueño DEBE poder pausar y reanudar la fila completa ("Cerrar fila por hoy") con
  efecto en REQ-001.4.
- REQ-012.5 CUANDO el dueño también atiende sillas, EL SISTEMA DEBE permitirle operar como barbero
  (tiene ambos roles) sin cambiar de cuenta.

### REQ-013 · Pantalla pública para el televisor — D
**Como** negocio, **quiero** una pantalla para el televisor del local, **para** que los que están
en el local vean el orden sin preguntar.

- REQ-013.1 CUANDO se abre la URL `/<slug>/pantalla` (con una clave simple en la URL para que no
  sea indexable `[PA-08]`), EL SISTEMA DEBE mostrar en letra grande: por cada barbero, el cliente
  actual y los siguientes 2–3, y un bloque con la fila de "el que esté libre".
- REQ-013.2 Los nombres DEBEN mostrarse como **primer nombre + inicial del apellido** ("Juan P.")
  y nunca el celular (P6).
- REQ-013.3 La pantalla DEBE actualizarse en tiempo real y mostrar el QR de la fila en una esquina.
- REQ-013.4 CUANDO un turno pasa a `llamado`, EL SISTEMA DEBE mostrar durante 30 segundos una
  franja roja arriba "LLAMANDO A <número> <nombre> → <barbero>" (ADR-052).
- REQ-013.5 La pantalla DEBE funcionar en un navegador de Smart TV o Chromecast sin interacción
  (sin login, sin scroll, sin que la sesión caduque).

### REQ-014 · Cierre automático de turnos al final del día — M
- REQ-014.1 CUANDO llega la hora de cierre del negocio + 60 minutos (o el dueño cierra la fila) y
  quedan turnos `esperando` o `llamado`, EL SISTEMA DEBE pasarlos a `cancelado` (motivo:
  cierre) y mostrarle al cliente "El negocio cerró hoy; vuelve a tomar turno mañana".
- REQ-014.2 Ningún turno DEBE sobrevivir de un día para otro en estado activo.

### REQ-015 · Gestión de servicios — M
**Como** dueño, **quiero** configurar mis servicios con duración y precio, **para** que la fila y
la caja usen los valores correctos.

- REQ-015.1 El dueño DEBE poder crear, editar, ordenar y desactivar servicios con: nombre,
  duración estimada (minutos, múltiplos de 5), precio (COP entero ≥ 0) y si está activo.
- REQ-015.2 SI un servicio se desactiva, ENTONCES EL SISTEMA DEBE dejar de ofrecerlo a clientes
  nuevos pero conservarlo en turnos e historial existentes.
- REQ-015.3 El precio y la duración DEBEN copiarse al turno/venta en el momento de crearlos (un
  cambio de precio no altera ventas pasadas).
- REQ-015.4 La duración es por servicio, igual para todos los barberos en el MVP `[PA-09]`.

### REQ-016 · Gestión de barberos y sillas — M
**Como** dueño, **quiero** dar de alta a mis barberos, **para** que cada uno tenga su fila y su
cuenta.

- REQ-016.1 El dueño DEBE poder crear un barbero con nombre visible, celular, porcentaje de
  comisión (REQ-025) y estado activo/inactivo, e invitarlo a crear su acceso (REQ-030). El celular
  puede ser de otro país (REQ-081, ADR-058).
- REQ-016.2 El negocio tiene un número de sillas (por defecto 5) usado en el reporte de ocupación
  (REQ-028); un barbero activo ocupa una silla cuando está `disponible`, `en servicio` o `en pausa`
  dentro del horario.
- REQ-016.3 SI un barbero se desactiva, ENTONCES EL SISTEMA DEBE cerrar su sesión, excluirlo de
  la fila y conservar su historial y comisiones.
- REQ-016.4 El dueño DEBE poder marcar qué barberos trabajan hoy (presentes), y solo esos aparecen
  en el formulario del cliente `[PA-06]`.

### REQ-017 · Horario y estado del negocio — M
- REQ-017.1 El dueño DEBE poder configurar el horario por día de la semana (abre/cierra, o
  cerrado) en hora de Bogotá.
- REQ-017.2 La fila DEBE aceptar turnos solo dentro del horario, salvo que el dueño la abra o
  cierre manualmente (REQ-012.4), lo cual prevalece ese día.
- REQ-017.3 CUANDO falta menos de X minutos para cerrar y el tiempo estimado supera el tiempo
  restante, EL SISTEMA DEBE advertir al cliente "Es posible que no alcancemos a atenderte hoy"
  antes de confirmar el turno (X = tiempo estimado).

---

## 3. Hito 2 — Clientes y fidelidad

### REQ-018 · Ficha de cliente por celular — M
**Como** dueño o barbero, **quiero** ver la ficha de un cliente, **para** atenderlo mejor.

- REQ-018.1 EL SISTEMA DEBE mantener una ficha por (negocio, celular) con: nombre, celular,
  barbero preferido (el más elegido en sus últimos 5 turnos, editable), primera visita, última
  visita, número de visitas (turnos `terminado`), estado de aceptación del aviso de privacidad y
  notas libres del negocio.
- REQ-018.2 CUANDO el dueño o barbero abre un cliente, EL SISTEMA DEBE mostrar su historial:
  fecha, servicio, barbero, valor pagado, medio de pago (si Hito 3) y estado (terminado, no llegó,
  cancelado).
- REQ-018.3 El dueño DEBE poder buscar clientes por nombre o por los últimos dígitos del celular,
  con resultados en menos de 1 segundo para 5.000 clientes.
- REQ-018.4 El barbero DEBE ver la ficha de los clientes que atiende o tiene en su fila, con el
  historial completo del cliente en el negocio `[PA-10]`.
- REQ-018.5 El dueño DEBE poder editar nombre y notas, y fusionar dos fichas cuando un cliente
  cambió de celular (conservando el historial de ambas) — D.
- REQ-018.6 Para cumplir la Ley 1581, el dueño DEBE poder **eliminar** una ficha a solicitud del
  cliente: se anonimizan nombre y celular en la ficha y en los turnos/ventas históricos (los montos
  y conteos se conservan para la caja).

### REQ-019 · Tarjeta de fidelidad configurable — M
**Como** dueño, **quiero** premiar a los clientes que repiten (por ejemplo, el décimo corte gratis),
**para** que vuelvan.

- REQ-019.1 El dueño DEBE poder activar la tarjeta y configurar: número de visitas necesarias
  (por defecto 10), qué servicios suman (por defecto todos) `[PA-11]`, y el premio: un servicio
  gratis (elegir cuál) o un descuento en COP.
- REQ-019.2 CUANDO un turno pasa a `terminado` con un servicio que suma, EL SISTEMA DEBE agregar
  un sello a la tarjeta vigente del cliente.
- REQ-019.3 CUANDO la tarjeta se completa, EL SISTEMA DEBE marcar el premio como "disponible",
  mostrarlo en "Mi turno" del cliente ("¡Tu próximo corte es gratis!") y en la ficha/fila para el
  barbero.
- REQ-019.4 CUANDO el barbero registra el cobro (Hito 3) de un cliente con premio disponible, EL
  SISTEMA DEBE ofrecer "Aplicar premio" y, al aplicarlo, registrar la venta con el descuento,
  marcar el premio como canjeado (fecha, turno) y abrir una tarjeta nueva en cero.
- REQ-019.5 Mientras no exista el Hito 3, el canje DEBE poder marcarse desde la ficha del cliente
  ("Marcar premio como canjeado").
- REQ-019.6 CUANDO el dueño cambia la configuración, EL SISTEMA DEBE aplicarla solo a sellos
  futuros; los sellos acumulados se conservan.
- REQ-019.7 El cliente DEBE ver en "Mi turno" su progreso ("7 de 10 cortes").

### REQ-020 · Clientes para recordar (inactivos) — M
**Como** dueño, **quiero** una lista de clientes que llevan más de N días sin venir, **para**
mandarles un recordatorio por WhatsApp.

- REQ-020.1 El dueño DEBE poder configurar N (por defecto **21** días).
- REQ-020.2 CUANDO el dueño abre "Clientes para recordar", EL SISTEMA DEBE listar los clientes con
  al menos 1 visita `terminado`, cuya última visita fue hace más de N días, ordenados por los que
  llevan más tiempo, mostrando nombre, días sin venir, visitas totales y barbero preferido.
- REQ-020.3 Cada fila DEBE tener un botón de WhatsApp que abre `wa.me` con un mensaje prellenado y
  editable por el dueño (REQ-033) con el nombre del cliente y el enlace de la fila.
- REQ-020.4 CUANDO se toca el botón, EL SISTEMA DEBE registrar "recordatorio enviado" con fecha y
  quién lo envió, y excluir al cliente de la lista durante 7 días `[PA-12]` para no insistir.
- REQ-020.5 El dueño DEBE poder excluir permanentemente a un cliente de recordatorios ("No
  contactar"), y EL SISTEMA DEBE respetarlo también en REQ-009.

### REQ-021 · Clientes nuevos vs. que repiten — M
- REQ-021.1 EL SISTEMA DEBE clasificar cada visita `terminado` como "cliente nuevo" (primera visita
  terminada en el negocio) o "repite", para alimentar el resumen semanal (REQ-028).

### REQ-022 · Barbero preferido en la ficha — D
- REQ-022.1 CUANDO un cliente con barbero preferido guardado vuelve a tomar turno, EL SISTEMA DEBE
  preseleccionar ese barbero si está disponible hoy; si no, "El que esté libre".

---

## 4. Hito 3 — Caja y comisiones

### REQ-023 · Cobrar un servicio — M
**Como** barbero, **quiero** registrar el cobro al terminar, **para** que quede en caja sin papel.

- REQ-023.1 CUANDO un turno pasa a `terminado`, EL SISTEMA DEBE abrir "Registrar cobro" con el
  servicio y precio del turno prellenados, el barbero, y los medios de pago: **Efectivo, Nequi,
  Daviplata, Transferencia, Tarjeta** (Daviplata desde ADR-045).
- REQ-023.2 El barbero DEBE poder ajustar el servicio realmente prestado (cambiar o agregar
  servicios del catálogo), ajustar el precio final hacia abajo con un motivo (descuento) `[PA-13]`,
  aplicar el premio de fidelidad (REQ-019.4) y agregar productos (REQ-024) al mismo cobro.
- REQ-023.3 CUANDO se confirma, EL SISTEMA DEBE crear una venta inmutable con: fecha y hora (Bogotá),
  negocio, barbero, cliente (opcional), líneas (servicio/producto, cantidad, precio unitario,
  descuento), total, medio de pago, y la comisión calculada (REQ-025) congelada en ese momento.
- REQ-023.4 Un cobro DEBE poder registrarse **sin turno** (cliente atendido por fuera de la fila)
  desde "Nueva venta", escogiendo barbero y servicio `[PA-07]`.
- REQ-023.5 Un cobro DEBE poder **dividirse** en dos medios de pago (por ejemplo, parte en
  efectivo y parte en Nequi) — D `[PA-14]`.
- REQ-023.6 SI el barbero intenta terminar un turno sin registrar el cobro, ENTONCES EL SISTEMA
  DEBE dejar el turno terminado y marcarlo "Cobro pendiente" en la fila del barbero y del dueño
  hasta que se registre o se marque "No se cobró" con motivo.
- REQ-023.7 Quién registra el cobro: el barbero de su propio servicio; el dueño, cualquiera
  `[PA-15]`.

### REQ-024 · Vender productos — M
**Como** dueño o barbero, **quiero** registrar la venta de helados y bebidas, **para** que la caja
cuadre.

- REQ-024.1 El dueño DEBE poder gestionar productos: nombre, precio (COP entero), activo. Sin
  control de inventario en el MVP `[PA-16]`.
- REQ-024.2 CUANDO se abre "Nueva venta" y se escogen productos y cantidades, EL SISTEMA DEBE
  calcular el total, pedir el medio de pago y crear la venta (REQ-023.3) sin barbero.
- REQ-024.3 Las ventas de productos NO generan comisión salvo configuración explícita `[PA-17]`.
  Desde el Hito 12 (ADR-038): los productos marcados dejan el % de productos del negocio al barbero
  de la venta (REQ-067).

### REQ-025 · Comisión configurable por barbero — M
**Como** dueño, **quiero** definir qué porcentaje se lleva cada barbero, **para** liquidar sin
discusiones.

- REQ-025.1 Cada barbero DEBE tener un porcentaje de comisión (entero 0–100, por defecto el del
  negocio) que representa **la parte del barbero** sobre el valor del servicio después de
  descuentos `[PA-18]`.
- REQ-025.2 CUANDO se crea una venta, EL SISTEMA DEBE calcular `comision_barbero = redondear(valor_servicios × porcentaje / 100)` a pesos enteros (redondeo al peso más cercano) y
  `parte_negocio = valor_servicios − comision_barbero`, y guardarlos en la venta.
- REQ-025.3 CUANDO el dueño cambia el porcentaje, EL SISTEMA DEBE aplicarlo solo a ventas
  posteriores y guardar el historial de cambios (fecha, valor anterior, valor nuevo).
- REQ-025.4 Un servicio gratis por fidelidad genera comisión sobre **el precio de lista**
  `[PA-19]` (el negocio asume el premio).
- REQ-025.5 El barbero DEBE ver en "Mis comisiones" el total del día y de la semana, con el
  detalle por venta, y solo lo suyo.

### REQ-026 · Anular una venta — M
- REQ-026.1 El dueño DEBE poder anular una venta del día con motivo; EL SISTEMA DEBE marcarla
  `anulada` (no borrarla), excluirla de totales y comisiones y conservarla visible en el detalle.
- REQ-026.2 Las ventas de días con cierre de caja hecho NO pueden anularse `[PA-20]`.

### REQ-027 · Cierre de caja diario — M
**Como** dueño, **quiero** cerrar la caja cada día, **para** saber cuánto entró por cada medio y
cuánto le corresponde a cada barbero.

- REQ-027.1 CUANDO el dueño abre "Caja de hoy", EL SISTEMA DEBE mostrar en vivo: total vendido,
  total por medio de pago (Efectivo, Nequi, Daviplata, Transferencia, Tarjeta), total servicios vs. productos,
  y por barbero: servicios atendidos, valor vendido, comisión del barbero y parte del negocio.
- REQ-027.2 CUANDO el dueño toca "Cerrar caja", EL SISTEMA DEBE pedir el efectivo contado (COP
  entero), calcular la diferencia contra el efectivo esperado, y crear un cierre inmutable con
  todos los totales, la hora y quién cerró.
- REQ-027.3 CUANDO un día ya tiene cierre, EL SISTEMA DEBE bloquear nuevas ventas con fecha de ese
  día y mostrar el cierre en modo lectura; el dueño puede "Reabrir" con motivo, lo cual anula el
  cierre anterior y permite uno nuevo `[PA-20]`.
- REQ-027.4 El dueño DEBE poder ver cierres pasados por fecha y compartir el resumen por WhatsApp
  (texto plano prellenado).
- REQ-027.5 El "día" de caja es el día calendario en `America/Bogota`.
- REQ-027.6 El cierre DEBE mostrar, por barbero, un texto listo para liquidar: "Juan: 8 servicios,
  $ 240.000 vendidos, comisión 60 % = $ 144.000".

### REQ-028 · Resumen semanal — M
**Como** dueño, **quiero** un resumen semanal, **para** saber cómo va el negocio.

- REQ-028.1 CUANDO el dueño abre "Semana", EL SISTEMA DEBE mostrar, para la semana escogida
  (lunes a domingo `[PA-21]`, por defecto la actual): clientes nuevos, clientes que repiten, total
  de servicios, total vendido, total por barbero, y **ocupación de sillas**.
- REQ-028.2 La ocupación de sillas DEBE calcularse como `minutos en servicio de todos los barberos
  ÷ (minutos de apertura de la semana × número de sillas)` y mostrarse como porcentaje, con el
  detalle por día y por barbero. Los minutos en servicio salen del historial de estados
  (REQ-007.7).
- REQ-028.3 El resumen DEBE comparar con la semana anterior (variación en %) — D.
- REQ-028.4 Turnos `no_llego` y `cancelado` de la semana DEBEN mostrarse como indicador aparte
  ("12 turnos perdidos").

### REQ-029 · Vista del barbero sobre sus números — M
- REQ-029.1 El barbero DEBE ver únicamente sus propias ventas y comisiones (hoy y semana); nunca
  los totales del negocio ni los de otros barberos.

---

## 5. Transversales

### REQ-030 · Acceso del personal (dueño y barberos) — M
- REQ-030.1 El dueño DEBE poder crear su cuenta con correo y contraseña `[PA-01]` y crear su
  negocio en un asistente de 3 pasos: nombre y dirección, horario, servicios iniciales.
- REQ-030.2 El dueño DEBE poder invitar a un barbero generando un enlace de invitación (válido 7
  días, compartible por WhatsApp); CUANDO el barbero lo abre, define su acceso `[PA-01]` y queda
  vinculado al negocio con rol barbero.
- REQ-030.3 La sesión del personal DEBE persistir en el celular (sin volver a iniciar sesión cada
  día) por al menos 30 días de inactividad.
- REQ-030.4 El dueño DEBE poder revocar el acceso de un barbero (REQ-016.3).

### REQ-031 · Aislamiento multi-negocio — M
- REQ-031.1 Toda tabla con datos de negocio DEBE tener `business_id` y políticas RLS que impidan
  leer o escribir datos de otro negocio, para cualquier rol, incluso con consultas directas a la
  API de Supabase con el token del usuario.
- REQ-031.2 Las páginas públicas (fila, "Mi turno", pantalla) DEBEN exponer solo los datos
  estrictamente necesarios (nunca celulares de otros clientes, nunca ventas).
- REQ-031.3 Un usuario DEBE poder pertenecer a varios negocios (tabla de membresías), aunque la
  interfaz del MVP solo muestre el primero.
- REQ-031.4 DEBE existir una prueba automatizada que intente, con el token de un barbero del
  negocio A, leer y escribir turnos, clientes y ventas del negocio B, y falle.

### REQ-032 · PWA instalable — M
- REQ-032.1 La app DEBE ofrecer "Agregar a la pantalla de inicio" (manifest, íconos, nombre
  "TurnOS" o el nombre del negocio `[PA-22]`) en Android Chrome e iOS Safari.
- REQ-032.2 Las pantallas del barbero y del cliente DEBEN cargar en menos de 3 s en 4G
  (LCP) y ser usables con una mano (botones principales ≥ 48 px, en la parte inferior).

### REQ-033 · Plantillas de mensajes de WhatsApp — M
- REQ-033.1 El dueño DEBE poder editar las plantillas: "faltan 2 turnos", "recordatorio de
  cliente inactivo", "compartir la fila" y "cumpleaños" (REQ-037.4, Hito 5), con variables `{nombre}`, `{negocio}`, `{tiempo}`,
  `{enlace}`, con valores por defecto en español colombiano y vista previa.

> Hito 6 (ADR-027): los textos del aviso automático son fijos y no se editan aquí (REQ-040.9).

### REQ-034 · Datos de ejemplo (seed) — M
- REQ-034.1 EL SISTEMA DEBE incluir un seed reproducible con una barbería de ejemplo en Sabaneta,
  5 barberos con distintos porcentajes de comisión, 5–6 servicios con precios en COP, 4–5
  productos, ~30 clientes con historial y una fila con turnos en distintos estados, para pruebas y
  demostración.

---

## 5b. Hito 4 — Servicios por barbero

### REQ-035 · Servicios por barbero — M
> Estado: **APROBADA** (Henry, 2026-10-28, tras grill). Sale de Filo: 4
> sillas de hombre y 1 de mujer, y una persona aparte para manicure y pedicure. Ver ADR-023.

**Como** dueño, **quiero** decir qué servicios hace cada barbero, **para** que un cepillado no le
caiga a quien solo corta pelo de hombre.

Configuración

- REQ-035.1 El dueño DEBE poder marcar, al crear o editar un barbero, los servicios que hace
  ("Servicios que hace"); al crear un barbero, todos los servicios activos vienen marcados.
- REQ-035.2 El dueño DEBE poder marcar, al crear o editar un servicio, qué barberos lo hacen
  ("Quién lo hace"); al crear un servicio, todos los barberos activos vienen marcados. Es la misma
  relación que REQ-035.1, vista desde el servicio.
- REQ-035.3 SI el dueño intenta guardar un barbero activo sin ningún servicio marcado, ENTONCES
  EL SISTEMA DEBE impedirlo con el mensaje "Marca al menos un servicio".
- REQ-035.4 CUANDO se activa esta función en un negocio existente, EL SISTEMA DEBE considerar que
  cada barbero hace todos los servicios (nada cambia hasta que el dueño desmarque).
- REQ-035.5 La persona que solo hace manicure y pedicure (u otro servicio que no es de barbería)
  se registra como un barbero más, con solo esos servicios marcados; la interfaz sigue diciendo
  "barbero".

Fila

- REQ-035.6 CUANDO el cliente escoge un servicio en el formulario (REQ-003.1), EL SISTEMA DEBE
  mostrar solo los barberos presentes que hacen ese servicio, más "El que esté libre"; SI el
  barbero seleccionado (o el preferido prellenado, REQ-022) no hace el servicio nuevo, ENTONCES EL
  SISTEMA DEBE volver a seleccionar "El que esté libre".
- REQ-035.7 SI hay al menos un barbero presente y ninguno de los presentes hace un servicio,
  ENTONCES EL SISTEMA DEBE mostrarlo en gris con "Hoy no hay quién lo haga" y no dejar escogerlo;
  `join_queue` DEBE rechazarlo también en el servidor. Si todavía no hay nadie presente (el negocio
  abrió y no ha llegado ningún barbero), todo sigue como antes: se puede tomar turno y el cliente
  ve "No hay barberos atendiendo en este momento" (Henry, 2026-10-28, Q16).
- REQ-035.8 `join_queue` y `add_manual_ticket` DEBEN rechazar un barbero preferido que no hace el
  servicio del turno.
- REQ-035.9 Un turno de "El que esté libre" DEBE aparecer solo en la fila de los barberos que
  hacen su servicio, y "Llamar al siguiente" DEBE traer el primer turno que el barbero puede
  atender (saltando los demás), conservando la regla de carrera de REQ-007.2.
- REQ-035.10 La posición y el tiempo estimado (REQ-004) DEBEN calcularse solo con los barberos que
  hacen el servicio del turno; SI ninguno de ellos está atendiendo (todos en pausa o ausentes),
  ENTONCES el cliente DEBE ver "Esperando a que haya quién te atienda" en lugar del tiempo, y el
  turno sigue en la fila (nunca pasa a un barbero que no hace el servicio).
- REQ-035.11 CUANDO el dueño agrega un cliente a mano, reasigna un turno o lo llama con un barbero
  (REQ-012.2, REQ-012.3), EL SISTEMA DEBE ofrecer solo los barberos que hacen ese servicio y
  rechazar en el servidor cualquier otro.
- REQ-035.12 CUANDO el dueño cambia los servicios de un barbero, los turnos que ya están
  esperando con ese barbero como preferido DEBEN quedarse con él; la regla aplica a los turnos
  nuevos y a los de "El que esté libre".

Caja

- REQ-035.13 El cobro y la nueva venta (REQ-023, REQ-024) NO validan quién hace qué: la caja
  registra lo que pasó y la comisión se calcula igual (REQ-025).

Fuera de alcance de REQ-035: duración o precio distintos por barbero (PA-09 sigue vigente).

---

## 5c. Hito 5 — Experiencia del cliente

> Estado: **APROBADA** (Henry, 2026-10-28). TurnOS es para una sola barbería; cada requisito se
> mide por si mejora la experiencia del cliente. Ver ADR-025 (incluye los valores por defecto de
> las preguntas del borrador).

### REQ-036 · Reseña en Google después del corte — M
**Como** dueño, **quiero** que el cliente pueda dejarnos una reseña en Google justo después del
corte, **para** que más gente del barrio nos encuentre.

- REQ-036.1 El dueño DEBE poder guardar, en `/admin/negocio`, el enlace de reseñas de Google de
  la barbería; EL SISTEMA DEBE aceptar solo enlaces `https://` y mostrar "Ese enlace no parece
  válido" si no lo es.
- REQ-036.2 CUANDO el turno del cliente pasa a terminado y hay enlace guardado, "Mi turno" DEBE
  mostrar "Quedaste bien, <nombre>." y la tarjeta "¿Cómo te fue con <barbero>?" con el botón
  "Dejar reseña en Google" que abre el enlace en una pestaña nueva (textos de ADR-052).
- REQ-036.3 SI no hay enlace guardado, ENTONCES EL SISTEMA NO DEBE mostrar el botón (el mensaje de
  gracias sí).
- REQ-036.4 El botón NO DEBE aparecer en turnos cancelados ni en "no llegó".

### REQ-037 · Cumpleaños del cliente — M
**Como** dueño, **quiero** saber quién cumple años esta semana, **para** saludarlo y que se sienta
reconocido.

- REQ-037.1 La ficha del cliente DEBE admitir día y mes de cumpleaños (sin año), opcional y
  editable por el dueño y por el barbero con alcance sobre la ficha (ADR-016).
- REQ-037.2 Al tomar turno, SI la ficha no tiene cumpleaños, EL SISTEMA DEBE mostrar un campo
  opcional "¿Cuándo cumples años? (opcional)" con día y mes; SI ya lo tiene, NO DEBE volver a
  pedirlo. Un cumpleaños escrito en el formulario nunca reemplaza uno ya guardado.
- REQ-037.3 EL SISTEMA DEBE rechazar fechas imposibles (31 de abril, 30 de febrero) con "Esa fecha
  no existe"; el 29 de febrero es válido.
- REQ-037.4 El dueño DEBE ver la lista "Cumplen esta semana" (hoy y los 6 días siguientes, día de
  Bogotá) junto a "Clientes para recordar", ordenada por fecha, con botón de WhatsApp que usa la
  plantilla "cumpleaños" (REQ-033, variables `{nombre}`, `{negocio}`); en años no bisiestos, quien
  cumple el 29 de febrero aparece el 28.
- REQ-037.5 La lista NO DEBE incluir clientes con "no contactar" (REQ-020.5) ni fichas eliminadas
  (REQ-018.6).
- REQ-037.6 El texto por defecto del aviso de privacidad DEBE mencionar el cumpleaños como dato
  opcional y para qué se usa; el dueño publica la versión nueva con el mecanismo de REQ-002.5.

### REQ-038 · Menú de la barbería y bebida de cortesía — M
**Como** cliente, **quiero** ver lo que venden en la barbería y escoger una bebida de cortesía al
tomar turno, **para** que me la tengan lista cuando llegue.

- REQ-038.1 Cada producto DEBE poder marcarse como "A la venta" (se muestra con precio), "De
  cortesía" (se ofrece gratis con el turno), o ambas, y tener una foto opcional.
- REQ-038.2 La portada `/[slug]` DEBE ofrecer "Ver menú", que abre "Lo que vendemos" en una hoja
  con foto, nombre y precio de los productos activos a la venta; solo se muestran (se compran en
  persona). SI no hay ninguno, "Ver menú" no aparece (ADR-052).
- REQ-038.3 CUANDO hay productos activos de cortesía, el formulario de turno DEBE ofrecer
  "Bebida de cortesía" con esas opciones y "No, gracias" (seleccionada por defecto); el cliente
  escoge **una** como máximo.
- REQ-038.4 Mientras el turno esté en espera, "Mi turno" DEBE dejar cambiar o quitar la bebida;
  desde que lo llaman ya no se puede cambiar.
- REQ-038.5 La fila del barbero y la del dueño DEBEN mostrar la bebida escogida en cada turno y un
  botón "Servida ✓" que la marca (hora y quién); una vez servida se ve como "Servida ✓" y no se
  puede desmarcar.
- REQ-038.6 `join_queue` y el cambio desde "Mi turno" DEBEN rechazar un producto que no sea de
  cortesía, esté inactivo o sea de otro negocio, con "Esa bebida ya no está disponible".
- REQ-038.7 La cortesía NO DEBE generar cobro, venta ni comisión, ni aparecer en caja (ADR-025).
  Si un producto se acaba, el dueño lo desactiva y deja de ofrecerse; los turnos que ya lo tenían
  lo conservan.

### REQ-039 · Fotos de cortes por barbero — D
**Como** cliente nuevo, **quiero** ver fotos de los cortes de cada barbero, **para** escoger con
quién me corto.

- REQ-039.1 Cada barbero DEBE poder subir, desde el celular, hasta 12 fotos de sus cortes y borrar
  las suyas; el dueño DEBE poder subir y borrar las de cualquier barbero.
- REQ-039.2 SI el barbero ya tiene 12 fotos, ENTONCES EL SISTEMA DEBE impedir subir otra con
  "Ya tienes 12 fotos. Borra una para subir otra".
- REQ-039.3 Antes de subir cada foto, EL SISTEMA DEBE pedir confirmar "El cliente me dio permiso
  de publicar esta foto" (Ley 1581: la imagen es dato personal); sin confirmar no se sube.
- REQ-039.4 EL SISTEMA DEBE reducir la foto en el celular antes de subirla (lado mayor ≤ 1080 px,
  ≤ 300 KB) y rechazar archivos que no sean imagen con "Ese archivo no es una foto".
- REQ-039.5 En el formulario de turno, junto a cada barbero con fotos, DEBE haber "Ver cortes",
  que abre sus fotos (de la más nueva a la más vieja) sin perder lo que el cliente ya escribió.
- REQ-039.6 CUANDO se desactiva un barbero, sus fotos DEBEN dejar de mostrarse al público (se
  conservan por si vuelve).

Fuera de alcance del Hito 5: inventario de productos, pedidos o pagos en línea del menú, regalo de
cumpleaños automático, envío automático por WhatsApp (va en el hito del aviso automático).

---

## 5d. Hito 6 — Aviso automático por WhatsApp

> Estado: **APROBADA** (Henry, 2026-11-01, tras grill). Ver ADR-027. Hasta que Meta apruebe el
> número y las plantillas se construye y prueba con el número de prueba de Meta.

### REQ-040 · Avisos automáticos del turno — M
**Como** cliente, **quiero** que me llegue un WhatsApp cuando falte poco y cuando me llamen, **para**
no depender de que el barbero se acuerde.

- REQ-040.1 CUANDO un turno en espera con permiso (REQ-041) tiene **2 turnos o menos delante** por
  primera vez, EL SISTEMA DEBE enviar el aviso "faltan 2" sin que nadie toque nada, con nombre,
  negocio, tiempo estimado y enlace a "Mi turno".
- REQ-040.2 SI el turno ya tenía 2 o menos delante al crearse, ENTONCES EL SISTEMA NO DEBE enviar
  el aviso "faltan 2".
- REQ-040.3 Un turno DEBE recibir "faltan 2" una sola vez, aunque su posición suba y vuelva a bajar.
- REQ-040.4 MIENTRAS el barbero que lo va a atender esté en pausa, o el cliente vea "Esperando a que
  haya quién te atienda" o no haya tiempo estimado, EL SISTEMA NO DEBE enviar "faltan 2"; CUANDO
  vuelva a haber quién lo atienda y siga con 2 o menos delante, EL SISTEMA DEBE enviarlo.
- REQ-040.5 CUANDO un turno con permiso pasa a `llamado`, EL SISTEMA DEBE enviar el aviso "te están
  llamando" con el tiempo de gracia (REQ-008.1), una sola vez por turno.
- REQ-040.6 CUANDO un aviso se acepta para envío, EL SISTEMA DEBE marcar el turno como "Avisado ✓"
  (REQ-009.3), sin barbero asociado: lo avisó el sistema.
- REQ-040.7 SI el envío de un aviso falla, ENTONCES EL SISTEMA DEBE quitar "Avisado ✓" y volver a
  mostrar "Avisar" con el botón manual de `wa.me` (REQ-009); ningún error de envío DEBE impedir ni
  demorar tomar turno, llamar ni ninguna otra acción de la fila.
- REQ-040.8 El botón manual DEBE seguir disponible en todos los turnos (REQ-009.4), tengan o no
  permiso.
- REQ-040.9 Los textos automáticos son fijos (aprobados por Meta): `/admin/mensajes` DEBE mostrarlos
  solo para leer, y las plantillas de `wa.me` siguen editables (REQ-033).

### REQ-041 · Permiso del cliente para los avisos — M
**Como** cliente, **quiero** decidir si me escriben por WhatsApp, **para** que no me llegue nada que
no pedí.

- REQ-041.1 CUANDO el aviso automático está activo y la ficha no tiene permiso vigente, el formulario
  de turno DEBE mostrar una casilla aparte, **no marcada por defecto**: "Avísame por WhatsApp cuando
  falte poco"; no marcarla NO DEBE impedir tomar turno.
- REQ-041.2 CUANDO el cliente la marca, EL SISTEMA DEBE guardar en la ficha la fecha y hora del
  permiso.
- REQ-041.3 SI la ficha ya tiene permiso vigente, ENTONCES el formulario DEBE mostrar en una línea
  "Te avisamos por WhatsApp cuando falte poco" sin casilla.
- REQ-041.4 CUANDO el barbero o el dueño agregan un turno a mano, EL SISTEMA DEBE enviar avisos solo
  si la ficha ya tiene permiso vigente; la pantalla no DEBE dejar marcar el permiso por el cliente.
- REQ-041.5 Un turno sin celular o sin permiso vigente NO DEBE recibir avisos automáticos.
- REQ-041.6 El aviso de privacidad por defecto DEBE decir que el celular y el nombre pasan por
  WhatsApp (Meta) para enviar estos avisos; se publica con el mecanismo de REQ-002.5.

### REQ-042 · Baja y respuestas del cliente — M
**Como** cliente, **quiero** poder dejar de recibir avisos, **para** que me escriban solo si quiero.

- REQ-042.1 "Mi turno" DEBE ofrecer "No quiero avisos por WhatsApp" mientras la ficha tenga permiso
  vigente y el turno esté activo.
- REQ-042.2 CUANDO el cliente responde "PARAR" (sin importar mayúsculas, tildes ni espacios) al
  número de los avisos, EL SISTEMA DEBE retirar el permiso y confirmarle con un mensaje.
- REQ-042.3 CUANDO se retira el permiso, EL SISTEMA DEBE guardar fecha y hora en la ficha y no enviar
  más avisos, tampoco en un turno ya activo; solo vuelve a recibirlos si marca la casilla en un turno
  futuro.
- REQ-042.4 CUANDO el cliente escribe cualquier otra cosa al número de los avisos, EL SISTEMA DEBE
  responder "Este número solo envía avisos. Para hablar con la barbería escribe al <número>", como
  máximo una vez cada 24 horas por celular.
- REQ-042.5 SI el negocio no tiene número de contacto guardado, ENTONCES la respuesta automática DEBE
  omitir esa parte.

### REQ-043 · Control y activación — M
**Como** dueño, **quiero** ver cuántos avisos van y que el gasto tenga tope, **para** que un error
no dispare mensajes sin parar.

- REQ-043.1 EL SISTEMA DEBE dejar de enviar avisos automáticos al llegar a **3.000 en el mes**
  (día de Bogotá); los turnos vuelven al botón manual.
- REQ-043.2 `/admin/mensajes` DEBE mostrar los avisos enviados y fallidos del mes, y un aviso visible
  si se llegó al tope.
- REQ-043.3 El aviso automático DEBE venir **apagado por defecto** y activarse por negocio; apagado o
  sin credenciales del servidor, todo sigue como hoy con `wa.me` y sin casilla.
- REQ-043.4 Las pruebas automáticas NO DEBEN enviar mensajes reales.
- REQ-043.5 El sistema DEBE rechazar las notificaciones de Meta cuya firma no sea válida.
- REQ-043.6 El aviso automático SOLO DEBE poder activarse en los negocios que el operador de TurnOS
  habilite; el dueño NO DEBE poder habilitar su propio negocio, y en un negocio no habilitado el
  interruptor no aparece (ADR-029).

Fuera de alcance del Hito 6: mensajes automáticos de cumpleaños e inactivos, notificación push,
bandeja para leer o contestar mensajes, y el asistente con IA.

---

## 5e. Hito 7 — Membresía familiar

> Estado: **APROBADA** (Henry, 2026-11-02, tras grill de 25 preguntas). Ver ADR-030.
> Una familia paga una cuota y comparte N cortes durante 30 días; al gastarlos tiene descuento.

### REQ-044 · Plan de membresía — M
**Como** dueño, **quiero** configurar un plan de membresía familiar, **para** que las familias
vuelvan seguido y paguen por adelantado.

- REQ-044.1 Cada negocio DEBE tener un único plan con: precio de la cuota (COP entero), número de
  cortes por periodo (N), porcentaje de descuento al agotarlos (entero 0–100) y qué servicios gastan
  cortes (por defecto solo "Corte").
- REQ-044.2 La membresía DEBE venir **apagada por defecto**; SI falta el precio, N o al menos un
  servicio, ENTONCES EL SISTEMA NO DEBE dejar activarla.
- REQ-044.3 Solo el dueño DEBE poder ver y cambiar el plan.
- REQ-044.4 CUANDO el dueño cambia el plan, EL SISTEMA DEBE aplicarlo a los periodos que empiecen
  después; un periodo ya pagado conserva el precio, N y el descuento con que se pagó.
- REQ-044.5 MIENTRAS la membresía esté apagada, EL SISTEMA NO DEBE ofrecerla en el cobro ni mostrarla
  al cliente; las membresías vigentes se conservan para cuando se vuelva a encender.

### REQ-045 · Cuota y vigencia — M
**Como** dueño, **quiero** cobrar la cuota en la caja, **para** que la plata quede registrada como
cualquier otra venta.

- REQ-045.1 CUANDO el dueño registra la cuota de una familia, EL SISTEMA DEBE crear una venta de
  "Membresía" con los medios de pago de la caja (REQ-023.1), sin barbero y sin comisión, que entra
  completa como ingreso del negocio ese día.
- REQ-045.2 Solo el dueño DEBE poder registrar una cuota. No hay cobro automático ni pago en línea.
- REQ-045.3 Un periodo DEBE durar **30 días** desde el día del pago (Bogotá), con N cortes.
- REQ-045.4 SI el titular paga mientras tiene un periodo vigente, ENTONCES el periodo nuevo DEBE
  empezar el día siguiente al fin del actual, con sus propios N cortes.
- REQ-045.5 CUANDO un periodo vence, EL SISTEMA DEBE dar por perdidos los cortes que sobren; no se
  acumulan.
- REQ-045.6 SI el titular no renueva, ENTONCES la membresía DEBE expirar sin multa ni periodo de
  gracia y los miembros vuelven a precio normal; puede renovar cuando quiera.
- REQ-045.7 El dueño DEBE poder anular la venta de una cuota con las reglas de REQ-026 (solo del día,
  con motivo) y solo si el periodo no tiene cortes usados; al anularla, el periodo desaparece.

### REQ-046 · Familia — M
**Como** dueño, **quiero** inscribir a la familia por celular, **para** saber quién puede usar los
cortes.

- REQ-046.1 Una membresía DEBE tener un titular y hasta **5 personas en total** contando al titular,
  identificadas por su ficha de cliente (celular).
- REQ-046.2 Solo el dueño DEBE poder crear la membresía y agregar o quitar miembros, desde
  "Membresías" en `/admin`; si el celular no tiene ficha, EL SISTEMA DEBE crearla con el nombre.
- REQ-046.3 SI un celular ya está en otra membresía vigente, ENTONCES EL SISTEMA NO DEBE dejar
  agregarlo.
- REQ-046.4 El dueño DEBE poder cambiar miembros en cualquier momento; quitar a alguien no devuelve
  cortes y lo deja libre para entrar a otra familia.

### REQ-047 · Usar la membresía en el cobro — M
**Como** barbero, **quiero** que el cobro aplique la membresía solo, **para** no hacer cuentas.

- REQ-047.1 CUANDO se registra el cobro (con turno o en "Nueva venta") de un miembro con periodo
  vigente y cortes disponibles, y el servicio gasta cortes, EL SISTEMA DEBE ofrecer "Usar membresía"
  marcado por defecto; al aplicarlo, ese servicio queda en $ 0 y gasta un corte del periodo.
- REQ-047.2 SI el periodo vigente no tiene cortes disponibles, ENTONCES EL SISTEMA DEBE aplicar el
  descuento del plan a los servicios que gastan cortes, y no a productos.
- REQ-047.3 El barbero DEBE poder aplicar la membresía aunque no pueda dar descuentos (PA-13): el
  valor lo fija el plan.
- REQ-047.4 En un corte de membresía y en un servicio con el descuento de la membresía, la comisión
  del barbero DEBE calcularse sobre el **precio de lista**; la diferencia la asume el negocio
  (ADR-030).
- REQ-047.5 Una venta DEBE llevar un solo beneficio: si el cliente tiene membresía y premio de
  fidelidad, se aplica la membresía y el premio queda disponible.
- REQ-047.6 No hay límite de cortes por persona dentro de la familia.
- REQ-047.7 Un corte pagado con la membresía NO DEBE sumar sello de fidelidad; un servicio con el
  descuento de la membresía sí suma.
- REQ-047.8 CUANDO se anula una venta que gastó un corte, EL SISTEMA DEBE devolver el corte al
  periodo.

### REQ-048 · Lo que ven el cliente, el barbero y el dueño — M
**Como** cliente de una familia, **quiero** saber cuántos cortes quedan, **para** saber si el mío va
por la membresía.

- REQ-048.1 "Mi turno" de un miembro con periodo vigente DEBE mostrar "Membresía familiar: quedan X
  de N cortes · vence el <día>", sin decir quién usó los demás.
- REQ-048.2 Las filas del barbero y del dueño DEBEN marcar con "Membresía" el turno de un miembro con
  periodo vigente.
- REQ-048.3 El cierre del día (REQ-027) y el resumen semanal (REQ-028) DEBEN mostrar aparte el
  ingreso por cuotas y los cortes de membresía (cantidad y valor de lista); sus comisiones entran a
  la liquidación como las demás.
- REQ-048.4 "Membresías" DEBE listar las que **vencen en los próximos 7 días** con un botón de
  WhatsApp (`wa.me`, manual) y texto editable (REQ-033) para recordar al titular que renueve.
- REQ-048.5 El aviso de privacidad por defecto DEBE decir que el titular entrega el celular de los
  miembros para la membresía; se publica con el mecanismo de REQ-002.5.

Fuera de alcance del Hito 7: varios planes, cobro automático o pago en línea, acumular cortes,
límite por persona, recordatorio automático de pago y beneficios en productos.

---

## 5f. Hito 8 — Citas a hora fija

> Estado: **APROBADA** (Henry, 2026-11-03, tras grill de 15 preguntas). Ver ADR-033.
> El cliente reserva una hora con un barbero; la cita aparta ese hueco y, al llegar, pasa de primera
> en la fila de ese barbero. Los clientes sin cita siguen en la misma fila.

### REQ-049 · Agenda de citas — M
**Como** dueño, **quiero** decidir si hay citas y con qué barberos, **para** que no se coman la fila.

- REQ-049.1 Las citas DEBEN venir **apagadas por defecto**; MIENTRAS estén apagadas, EL SISTEMA NO
  DEBE ofrecer "Reservar cita" ni dejar crear citas; las ya reservadas se conservan.
- REQ-049.2 El dueño DEBE marcar qué barberos reciben citas (por defecto ninguno); un barbero
  inactivo (REQ-016.3) no recibe citas.
- REQ-049.3 EL SISTEMA DEBE ofrecer horas cada **15 minutos** desde la apertura del día (REQ-017.1)
  en las que el servicio elegido termina a más tardar al cierre, con un barbero que reciba citas,
  haga el servicio (REQ-035) y no tenga otra cita que se cruce en ese tiempo.
- REQ-049.4 Una cita DEBE empezar **al menos 1 hora después** de ahora y a más tardar el día que
  queda **7 días** después de hoy (Bogotá).
- REQ-049.5 EL SISTEMA NO DEBE ofrecer horas en un día marcado cerrado en el horario ni en un día
  con la fila cerrada a mano (REQ-012.4).
- REQ-049.6 Solo el dueño DEBE poder encender o apagar las citas y elegir los barberos.

### REQ-050 · Reservar una cita — M
**Como** cliente, **quiero** reservar una hora desde el celular, **para** llegar y que me atiendan.

- REQ-050.1 CUANDO las citas están encendidas, la portada del negocio DEBE mostrar "Reservar cita",
  que lleva a un formulario con servicio, barbero o "El que esté libre", día, hora disponible,
  nombre, celular y el aviso de privacidad (REQ-002).
- REQ-050.2 CUANDO el cliente reserva, EL SISTEMA DEBE guardar la cita con la hora, la duración y el
  precio del servicio de ese momento, crear o actualizar su ficha como al tomar turno (REQ-003) y
  darle el enlace "Mi cita" con un token no adivinable.
- REQ-050.3 SI el cliente eligió "El que esté libre", ENTONCES EL SISTEMA DEBE fijar un barbero que
  cumpla REQ-049.3 a esa hora: el que tenga menos citas ese día y, si empatan, el primero en el
  orden de barberos.
- REQ-050.4 SI dos personas reservan la misma hora con el mismo barbero, ENTONCES solo una DEBE
  quedar con la cita; la otra ve "Esa hora se acaba de ocupar" y las horas actualizadas.
- REQ-050.5 Un celular DEBE tener a lo sumo **una cita pendiente** por negocio; SI ya tiene una,
  ENTONCES EL SISTEMA DEBE mostrarle la que tiene con su enlace en vez de crear otra.
- REQ-050.6 El dueño DEBE poder crear una cita desde "Citas" con nombre y celular, con las mismas
  reglas salvo la hora mínima: puede agendar cualquier hora libre de hoy que no haya pasado; al
  crearla ve un botón de WhatsApp (`wa.me`, texto editable REQ-033) para mandarle el enlace al
  cliente.
- REQ-050.7 Reservar desde la portada DEBE tener el mismo límite de intentos que tomar turno
  (NFR-004: máx. 5 por celular y 30 por IP por hora).

### REQ-051 · Mi cita — M
**Como** cliente, **quiero** ver y cancelar mi cita, **para** no tener que llamar.

- REQ-051.1 "Mi cita" DEBE mostrar negocio, día, hora, barbero, servicio, precio, estado y "Llega
  a tu hora: te esperamos hasta 10 minutos".
- REQ-051.2 MIENTRAS la cita esté pendiente, el cliente DEBE poder cancelarla en cualquier momento,
  con confirmación; la hora queda libre de inmediato. No hay cambio de hora: cancela y reserva otra.
- REQ-051.3 "Agregar al calendario" DEBE descargar un archivo de calendario con la hora, la
  duración, la dirección del negocio y el enlace a "Mi cita".
- REQ-051.4 CUANDO la cita se marca "Llegó", "Mi cita" DEBE llevar a "Mi turno" (REQ-004) del turno
  creado.
- REQ-051.5 SI la cita fue cancelada, perdió la hora o quedó "No vino", ENTONCES "Mi cita" DEBE
  decirlo y ofrecer "Reservar otra".
- REQ-051.6 "Mi cita" NO DEBE mostrar el celular; la pantalla del local (REQ-013) NO DEBE mostrar
  citas que no han llegado.
- REQ-051.7 "Mi cita" DEBE tener arriba a la izquierda una flecha "Volver a <negocio>" que lleva a
  la portada del negocio (tomar turno o reservar otra), en cualquier estado de la cita; volver no
  cancela la cita. (Agregado 2026-11-15, aprobado por Henry: con la cita pendiente no había cómo
  salir.)

### REQ-052 · Llegada y prioridad en la fila — M
**Como** barbero, **quiero** que la cita pase de primera cuando llega, **para** cumplirle la hora.

- REQ-052.1 Las filas del barbero (sus citas) y del dueño (todas) DEBEN mostrar las citas pendientes
  de hoy con hora, nombre, servicio, barbero y el botón "Llegó".
- REQ-052.2 CUANDO el barbero de la cita o el dueño marca "Llegó" a más tardar 10 minutos después de
  la hora, EL SISTEMA DEBE crear un turno para ese barbero marcado "Cita HH:MM" que queda delante de
  los turnos sin cita de su fila y detrás de las citas llegadas con hora anterior.
- REQ-052.3 SI pasan 10 minutos de la hora sin "Llegó", ENTONCES la cita DEBE perder la hora: esa
  hora vuelve a estar libre y "Llegó" crea un turno sin cita al final de la fila, con ese barbero
  como preferido.
- REQ-052.4 "Llamar al siguiente" (REQ-007) NO DEBE llamar a un turno sin cita cuyo servicio no
  termine antes de la próxima cita pendiente del barbero; llama al primero de su fila que quepa o a
  una cita llegada. SI ninguno cabe, ENTONCES DEBE decir "Tu próxima cita es a las HH:MM". El dueño
  puede llamar a cualquiera (REQ-012.2).
- REQ-052.5 SI la cita era "El que esté libre" y su barbero está en pausa o no vino cuando se marca
  "Llegó", ENTONCES EL SISTEMA DEBE pasarla a un barbero presente que haga el servicio, si hay.
- REQ-052.6 CUANDO se cierra la fila del día (REQ-014), las citas pendientes que perdieron la hora
  DEBEN quedar "No vino".

### REQ-053 · Estimado con citas — M
**Como** cliente sin cita, **quiero** un tiempo estimado que cuente las citas, **para** no esperar
de más.

- REQ-053.1 El tiempo estimado (REQ-004) DEBE tratar cada cita pendiente de hoy como un hueco
  ocupado de su barbero: un turno sin cita no se simula con ese barbero si su servicio se cruza con
  el hueco; se corre a después de la cita o a otro barbero.
- REQ-053.2 Una cita que perdió la hora NO DEBE contar como hueco.
- REQ-053.3 Un turno de cita llegada DEBE contar en la posición (REQ-004.1) de los turnos que su
  barbero podría atender.

### REQ-054 · Agenda del dueño y avisos — M
**Como** dueño, **quiero** ver y arreglar las citas, **para** avisar a tiempo cuando algo cambia.

- REQ-054.1 "Citas" en `/admin` DEBE listar las citas de hoy y de los 7 días siguientes, por día,
  con hora, cliente, servicio, barbero y estado.
- REQ-054.2 El dueño DEBE poder cancelar una cita pendiente y pasarla a otro barbero que reciba
  citas, haga el servicio y tenga esa hora libre; al cancelar ve un botón de WhatsApp (`wa.me`,
  texto editable REQ-033) para avisarle al cliente.
- REQ-054.3 "Citas de mañana" DEBE mostrar cada cita pendiente del día siguiente con un botón de
  WhatsApp (`wa.me`, texto editable REQ-033) para recordarla.
- REQ-054.4 EL SISTEMA DEBE marcar con un aviso las citas pendientes de hoy cuyo barbero está en
  pausa o no está presente, y las de días que quedaron sin horas por REQ-049.5.
- REQ-054.5 `/admin/mensajes` DEBE tener las plantillas "Confirmar cita", "Recordar cita" y "Cita
  cancelada", con las variables {nombre}, {negocio}, {fecha}, {hora} y {enlace}.
- REQ-054.6 El barbero NO DEBE ver la agenda de otros días ni las citas de otros barberos.

Fuera de alcance del Hito 8: cambiar la hora desde "Mi cita", varios servicios por cita, cobro o
depósito para reservar, recordatorio automático por WhatsApp, citas repetidas y horario distinto
por barbero.

---

## 5g. Hito 9 — Tarjetas de regalo

> Estado: **APROBADA** (Henry, 2026-11-03, tras grill de 12 preguntas con la respuesta recomendada).
> Ver ADR-034. El salto de REQ-049…REQ-054 es intencional: son del Hito 8 (citas), en paralelo.
> Alguien compra en la barbería una tarjeta por un valor en pesos para regalarla; quien la recibe la
> usa como medio de pago, en una o varias visitas, durante un año.

### REQ-055 · Vender una tarjeta de regalo — M
**Como** dueño, **quiero** vender tarjetas de regalo en la caja, **para** que los clientes regalen
un corte y la plata quede registrada.

- REQ-055.1 Solo el dueño DEBE poder vender una tarjeta, desde "Tarjetas de regalo" en `/admin`, con
  un valor libre en pesos entre $ 10.000 y $ 500.000, en miles exactos.
- REQ-055.2 CUANDO el dueño vende una tarjeta, EL SISTEMA DEBE crear una venta de "Tarjeta de
  regalo" con los medios de pago de la caja (REQ-023.1), sin barbero y sin comisión, que entra
  completa como ingreso del negocio ese día.
- REQ-055.3 El dueño DEBE escribir el nombre y el celular de quien compra (si el celular no tiene
  ficha, EL SISTEMA DEBE crearla) y PUEDE escribir el nombre de pila de quien la recibe ("Para").
- REQ-055.4 Cada tarjeta DEBE tener un código de 8 caracteres, único en el negocio, con letras y
  números que no se confunden (sin `0`, `O`, `1`, `I`, `L`), y un enlace con un token no adivinable,
  distinto del código.
- REQ-055.5 La tarjeta DEBE vencer **un año** después del día de la venta (Bogotá), el mismo día y
  mes del año siguiente, incluido ese día. Usarla en partes no alarga el plazo.
- REQ-055.6 La tarjeta DEBE ser al portador: la puede usar cualquiera que tenga el código.

### REQ-056 · Entregar la tarjeta — M
**Como** comprador, **quiero** recibir la tarjeta en el celular, **para** reenviarla o mostrarla.

- REQ-056.1 CUANDO se vende una tarjeta, la pantalla DEBE ofrecer un botón de WhatsApp (`wa.me`, al
  celular del comprador) con un texto editable (REQ-033) que lleva el valor, el enlace y la fecha de
  vencimiento.
- REQ-056.2 El enlace DEBE abrir una página pública de la tarjeta, sin cuenta, con el nombre del
  negocio, "Para" (si lo hay), el código, el saldo, la fecha de vencimiento y las condiciones de uso
  (al portador, se usa en partes, no se devuelve en efectivo, vence el <día>).
- REQ-056.3 La página pública NO DEBE mostrar el nombre ni el celular del comprador, ni en qué se
  gastó el saldo.
- REQ-056.4 El dueño DEBE poder volver a abrir el botón de WhatsApp de cualquier tarjeta vigente.

### REQ-057 · Pagar con la tarjeta en el cobro — M
**Como** barbero, **quiero** cobrar con la tarjeta de regalo, **para** que el cliente no tenga que
pagar en plata lo que ya le regalaron.

- REQ-057.1 El panel de cobro (con turno o en "Nueva venta") DEBE ofrecer el medio de pago "Tarjeta
  de regalo"; al escribir el código, EL SISTEMA DEBE mostrar el saldo y el vencimiento.
- REQ-057.2 SI el código no existe en el negocio, la tarjeta está vencida, anulada o sin saldo,
  ENTONCES EL SISTEMA DEBE rechazar el pago con un mensaje claro y no registrar la venta.
- REQ-057.3 El pago con la tarjeta DEBE ser como máximo su saldo; SI el cobro vale más, ENTONCES el
  resto se paga con otro medio (REQ-023.5). Una venta lleva a lo sumo una tarjeta.
- REQ-057.4 El barbero y el dueño DEBEN poder cobrar con la tarjeta.
- REQ-057.5 La comisión del barbero DEBE calcularse como en cualquier venta (§5.1 y §13.4): el medio
  de pago no la cambia.
- REQ-057.6 La tarjeta DEBE poder pagar lo que queda después de la membresía, el premio de
  fidelidad o un descuento: es un medio de pago, no un beneficio (REQ-047.5 no aplica).
- REQ-057.7 Con la tarjeta NO DEBE pagarse otra tarjeta de regalo ni la cuota de la membresía.
- REQ-057.8 CUANDO dos cobros usan la misma tarjeta a la vez, EL SISTEMA NO DEBE gastar más que el
  saldo.

### REQ-058 · Anular y vencer — M
**Como** dueño, **quiero** reglas claras para anular, **para** que el saldo siempre cuadre.

- REQ-058.1 El dueño DEBE poder anular la venta de una tarjeta con las reglas de REQ-026 (solo del
  día, con motivo) y solo si la tarjeta no se ha usado; al anularla, la tarjeta queda anulada.
- REQ-058.2 CUANDO se anula una venta pagada con una tarjeta, EL SISTEMA DEBE devolver ese pago al
  saldo de la tarjeta.
- REQ-058.3 El saldo NO DEBE devolverse en efectivo ni pasarse a otra tarjeta.
- REQ-058.4 CUANDO la tarjeta vence, el saldo que quede DEBE perderse y la página pública DEBE decir
  "Vencida".

### REQ-059 · Lo que ve el dueño — M
**Como** dueño, **quiero** ver cuánto vendí y cuánto debo en tarjetas, **para** que la caja cuadre.

- REQ-059.1 El cierre del día (REQ-027) y el resumen semanal (REQ-028) DEBEN mostrar aparte
  "Tarjetas de regalo vendidas" (valor) y "Pagado con tarjeta de regalo" (valor).
- REQ-059.2 Lo pagado con tarjeta NO DEBE contar en el efectivo esperado ni como plata que entró ese
  día; el cierre DEBE mostrar "Entró en plata" = total vendido − pagado con tarjeta.
- REQ-059.3 "Tarjetas de regalo" DEBE listar las tarjetas con código, "Para", valor, saldo,
  vencimiento y estado (vigente, agotada, vencida, anulada), y el total "Saldo por usar" de las
  vigentes.
- REQ-059.4 El aviso de privacidad por defecto DEBE decir que se guarda el nombre y el celular de
  quien compra una tarjeta para enviársela; se publica con el mecanismo de REQ-002.5.

Fuera de alcance del Hito 9: venta o pago en línea, tarjetas por servicio ("un corte"), montos fijos,
recargar una tarjeta, bloquear una tarjeta perdida, devolver saldo en efectivo, envío automático por
WhatsApp, tarjetas impresas con diseño y recordatorio de vencimiento.

---

## 5h. Hito 11 — Limpieza y bioseguridad

> Estado: **APROBADA** (Henry, 2026-11-04, tras grill de 21 preguntas con la respuesta recomendada;
> PR #73). Ver ADR-037. Los números saltan: REQ-060…064 son del Hito 11; el Hito 10 (IA en
> WhatsApp) está reservado y el 12 y el 13 se escriben en paralelo. El control de limpieza es
> interno: el cliente no ve nada. No hay horario por barbero ni niveles (Henry, 2026-11-04).

### REQ-060 · Encender el módulo y editar las listas — M
**Como** dueño, **quiero** listas de limpieza a la medida de mi barbería, **para** que todos
limpien lo mismo.

- REQ-060.1 El dueño DEBE poder encender y apagar "Limpieza activada" en `/admin`. Viene apagada;
  MIENTRAS esté apagada, NO DEBE salir ningún aviso, botón ni pantalla de limpieza.
- REQ-060.2 CUANDO el dueño la enciende por primera vez, EL SISTEMA DEBE crear cuatro listas con los
  puntos por defecto: Apertura (6), Cierre (8), Limpieza profunda (4) y Entre clientes (7).
- REQ-060.3 El dueño DEBE poder agregar, renombrar, quitar y ordenar los puntos de cada lista (de 1
  a 80 caracteres, mínimo un punto por lista).
- REQ-060.4 Cada registro y cada revisión DEBEN guardar los puntos como estaban al enviarse;
  CUANDO el dueño cambia una lista, los registros anteriores NO DEBEN cambiar.
- REQ-060.5 SI la lista cambió mientras alguien la llenaba, ENTONCES EL SISTEMA DEBE rechazar el
  envío con "La lista cambió. Vuelve a abrirla" y no guardar nada.

### REQ-061 · Registrar apertura, cierre y limpieza profunda — M
**Como** barbero, **quiero** marcar la lista de limpieza en el celular, **para** dejar constancia
de que el local quedó listo.

- REQ-061.1 Cualquier barbero activo con sesión, o el dueño, DEBE poder registrar la apertura, el
  cierre y la limpieza profunda; EL SISTEMA DEBE guardar quién y a qué hora. Nadie las asigna.
- REQ-061.2 DEBE haber a lo sumo una apertura y un cierre por día (Bogotá) y una profunda por
  semana (lunes a domingo); SI ya existe, ENTONCES EL SISTEMA DEBE mostrar quién la registró y a
  qué hora ("La apertura de hoy ya la registró Carlos a las 9:05 a. m.") y no guardar otra.
- REQ-061.3 Se PUEDE enviar con puntos sin marcar, pero cada punto sin marcar DEBE llevar una nota
  (1 a 200 caracteres); el registro queda "Incompleto".
- REQ-061.4 El cierre DEBE llevar exactamente una foto; sin foto NO DEBE enviarse. La apertura y la
  profunda PUEDEN llevar hasta 3 fotos.
- REQ-061.5 Las fotos DEBEN tomarse con la cámara del celular y reducirse antes de subir como en
  REQ-039.4; antes de la cámara DEBE salir "Toma la foto del local vacío, sin personas".
- REQ-061.6 SI una foto no sube, ENTONCES EL SISTEMA DEBE mostrar "No se pudo subir la foto. Intenta
  de nuevo", no enviar el registro y conservar lo marcado y las notas.
- REQ-061.7 Un barbero DEBE poder registrar el cierre solo desde 1 hora antes de la hora de cierre
  del día hasta la medianoche; antes, EL SISTEMA DEBE mostrar "El cierre se registra desde las
  <hora>". El dueño PUEDE registrarlo a cualquier hora del día.
- REQ-061.8 CUANDO la apertura se registra más de 30 minutos después de la hora de apertura del día,
  EL SISTEMA DEBE marcarla "Tarde".
- REQ-061.9 Un registro enviado NO DEBE poder editarse ni borrarse, ni por el dueño.
- REQ-061.10 El cierre de un día NO DEBE poder registrarse después de la medianoche de ese día.
- REQ-061.11 El barbero DEBE ver en "Limpieza" qué registros de hoy y de esta semana ya se hicieron,
  quién y a qué hora, pero no las revisiones del dueño (REQ-063.4).

### REQ-062 · Avisos dentro de TurnOS — M
**Como** dueño, **quiero** saber sin preguntar si se abrió y se cerró bien, **para** no tener que
estar encima.

- REQ-062.1 MIENTRAS el negocio abre hoy, ya pasó la hora de apertura y no hay apertura registrada,
  EL SISTEMA DEBE mostrar "Apertura pendiente" arriba de la fila del barbero, con un toque que lleva
  a la lista, y en el panel del dueño. Los días que el horario o el dueño marcan cerrados NO DEBE
  salir.
- REQ-062.2 El aviso de apertura NO DEBE impedir llamar ni atender clientes.
- REQ-062.3 SI ayer el negocio abrió y no se registró el cierre, ENTONCES el cierre DEBE quedar "Sin
  registrar" y el panel del dueño DEBE mostrar "Cierre sin registrar" con la fecha, hasta que el
  dueño lo marque como visto (con nota opcional de hasta 200 caracteres). Los barberos NO DEBEN
  ver este aviso.
- REQ-062.4 MIENTRAS la semana no tenga profunda, el panel del dueño DEBE mostrar "Profunda pendiente
  esta semana"; CUANDO termina el domingo sin profunda, la semana DEBE quedar "Sin profunda".
- REQ-062.5 El panel del dueño DEBE resaltar los registros "Incompleto" y las aperturas "Tarde" de
  los últimos 7 días, con sus notas.
- REQ-062.6 La pantalla de fila del barbero DEBE tener el botón "Limpieza"; el dueño DEBE tener
  "Limpieza" en `/admin`.
- REQ-062.7 Los avisos de limpieza NO DEBEN enviarse por WhatsApp ni por ningún canal fuera de
  TurnOS.
- REQ-062.8 Los avisos y el "Sin registrar" DEBEN contar solo desde el día en que se encendió el
  módulo.

### REQ-063 · Revisión del dueño e historial — M
**Como** dueño, **quiero** revisar por sorpresa y ver el historial, **para** saber quién cumple
sin depender de lo que cada uno marca.

- REQ-063.1 El dueño DEBE poder hacer una revisión cuando quiera, varias por día, con la lista de
  Cierre más el grupo "Estaciones entre clientes" (los puntos de la lista Entre clientes).
- REQ-063.2 Cada punto de la revisión DEBE quedar "Bien" o "Falla", con nota y una foto opcionales;
  sin calificar todos los puntos NO DEBE enviarse.
- REQ-063.3 Una falla PUEDE asignarse a un barbero activo; si no se asigna, es una falla general.
- REQ-063.4 Las revisiones, las fallas y el historial DEBEN verse solo por el dueño.
- REQ-063.5 El historial DEBE mostrar, por semana (lunes a domingo, las últimas 8 por defecto) y por
  barbero, los registros completos, incompletos y tarde, las fallas asignadas, los cierres "Sin
  registrar" y si hubo profunda.
- REQ-063.6 Cada registro y revisión del historial DEBE abrirse con sus puntos, notas, quién y a qué
  hora, y sus fotos mientras existan.
- REQ-063.7 EL SISTEMA NO DEBE calcular niveles, puntajes ni consecuencias a partir del historial.

### REQ-064 · Tareas periódicas, fotos privadas y retención — M
**Como** dueño, **quiero** acordarme del mantenimiento y guardar los certificados, **para** estar
al día ante la Secretaría de Salud.

- REQ-064.1 Solo el dueño DEBE poder crear, editar, desactivar y registrar tareas periódicas, cada
  una con nombre (1 a 80 caracteres) y frecuencia en días (1 a 730). Empiezan vacías; EL SISTEMA
  DEBE sugerir "Aire acondicionado" (30), "Botiquín" (30) y "Control de plagas" (180) con un toque
  para agregarlas.
- REQ-064.2 Registrar una tarea DEBE guardar la fecha (hoy o anterior), una nota opcional y un
  adjunto opcional; cada vez queda en el historial de la tarea y la anterior no se reemplaza.
- REQ-064.3 El adjunto DEBE ser una foto (reducida como REQ-039.4) o un PDF de hasta 5 MB; otro
  archivo DEBE rechazarse con "Sube una foto o un PDF".
- REQ-064.4 El próximo vencimiento DEBE ser la última fecha + la frecuencia; una tarea sin registros
  está vencida. El panel del dueño DEBE mostrar las vencidas y las que vencen en los próximos 7 días.
- REQ-064.5 Las fotos y adjuntos de limpieza DEBEN guardarse en un almacenamiento privado: solo los
  ve personal del negocio con sesión (las de revisiones y tareas, solo el dueño), nunca el público.
- REQ-064.6 Las fotos de los registros y de las revisiones DEBEN borrarse solas a los 90 días;
  desde ese día el registro DEBE mostrar "Foto borrada (más de 90 días)". Los registros, las notas y
  los adjuntos de las tareas periódicas NO DEBEN borrarse.

Fuera de alcance del Hito 11: registrar la limpieza entre clientes, asignar o rotar la limpieza,
horario por barbero, niveles o sanciones, avisos por WhatsApp o notificaciones push, modo sin
conexión, inventario de insumos de limpieza (va en el Hito 13) e informes para la Secretaría de Salud.

---

## 5i. Hito 12 — Punto de venta de productos con comisión

> Estado: **APROBADA** (Henry, 2026-11-04, tras grill de 7 preguntas con la respuesta recomendada y
> abogado del diablo sin cambios; PR #75). Ver ADR-038. Los números saltan: REQ-060…064
> son del Hito 11 (limpieza) y REQ-070…074 del Hito 13 (inventario), en paralelo. El dueño o el
> barbero venden los productos de la vitrina (cera, aceite de barba, after shave, helados, bebidas)
> desde una pantalla con fotos; los productos marcados dejan un porcentaje al barbero de la venta.
> Cambia PA-17 y REQ-024.3. Hito construido y aprobado por Henry el 2026-11-05 (ADR-040).

### REQ-065 · Configurar la comisión y la vitrina — M
**Como** dueño, **quiero** decidir qué productos dejan comisión y cuánto, **para** premiar al barbero
que vende la vitrina.

- REQ-065.1 El negocio DEBE tener un "% de comisión por productos" (entero 0–100, **10** por
  defecto) que el dueño cambia en "Negocio". Es uno solo para todos los productos que dan comisión.
- REQ-065.2 Cada producto DEBE tener la casilla "Da comisión al que vende" (apagada por defecto); el
  dueño la cambia en "Productos".
- REQ-065.3 Cada producto PUEDE tener una categoría de texto libre (1 a 30 caracteres, por ejemplo
  "Vitrina", "Bebidas", "Helados"); sin categoría queda solo en "Todos".
- REQ-065.4 CUANDO el dueño cambia el % de comisión por productos o el % de descuento de empleado
  (REQ-068.1), EL SISTEMA DEBE aplicarlo solo a ventas posteriores y guardar el historial (fecha,
  quién, valor anterior y nuevo), como REQ-025.3.
- REQ-065.5 CUANDO el dueño cambia la casilla de un producto, las ventas ya registradas NO DEBEN
  cambiar su comisión.

### REQ-066 · Vender en la vitrina — M
**Como** dueño o barbero, **quiero** vender productos tocando su foto, **para** registrar la venta
rápido y que quede a nombre de quien la hizo.

- REQ-066.1 "Nueva venta" DEBE mostrar la vitrina: los productos activos y a la venta en cuadros con
  foto (o el nombre si no tiene), nombre, precio y botones + y −, y el total. Los productos de
  cortesía que no están a la venta NO DEBEN salir.
- REQ-066.2 SI al menos un producto activo y a la venta tiene categoría, ENTONCES la vitrina DEBE
  mostrar pestañas: "Todos" y una por categoría (orden alfabético); si ninguno tiene, no hay
  pestañas.
- REQ-066.3 CUANDO el dueño registra una venta de productos, EL SISTEMA DEBE pedir "¿Quién vendió?"
  con los barberos activos y "Nadie (el negocio)", sin opción escogida por defecto, y NO DEBE dejar
  confirmar hasta que escoja una.
- REQ-066.4 CUANDO un barbero registra una venta de productos, EL SISTEMA DEBE dejarla a su nombre
  sin preguntar; un barbero NO DEBE poder registrarla a nombre de otro (REQ-023.7).
- REQ-066.5 El panel de cobro del turno (REQ-023.2) DEBE usar la misma vitrina para agregar
  productos; esos productos quedan en la misma venta, a nombre del barbero del turno.
- REQ-066.6 Cada línea de producto de la venta DEBE guardar el producto (`ref_id`) y la cantidad
  (`qty`), como hasta ahora: de ahí descuenta la vitrina el Hito 13.

### REQ-067 · Comisión por productos — M
**Como** barbero, **quiero** ganar un porcentaje de lo que vendo de la vitrina, **para** tener por
qué recomendarla.

- REQ-067.1 CUANDO se crea una venta con barbero, EL SISTEMA DEBE calcular
  `comision_productos = redondear(Σ precio × cantidad de las líneas de productos que dan comisión ×
  % de productos / 100)`, con un solo redondeo por venta al peso más cercano (.5 hacia arriba).
- REQ-067.2 La venta DEBE guardar el % de productos, la base y la comisión de productos, aparte de la
  de servicios; y cada línea de producto DEBE guardar si dio comisión. Cambios posteriores no la
  alteran.
- REQ-067.3 Una venta con "Nadie (el negocio)" o sin barbero DEBE tener comisión de productos 0.
- REQ-067.4 La comisión de productos NO DEBE cambiar por el medio de pago, la membresía, el premio de
  fidelidad ni el descuento de servicios: se calcula solo con las líneas de productos.
- REQ-067.5 La comisión de productos la asume el negocio: el total que paga el cliente no cambia.

### REQ-068 · Compra de un barbero — M
**Como** dueño, **quiero** venderle productos a un barbero con descuento, **para** que los use él
sin que cuente como venta con comisión.

- REQ-068.1 El negocio DEBE tener un "% de descuento de empleado" (entero 0–100, **20** por
  defecto) que el dueño cambia en "Negocio".
- REQ-068.2 SI el % de descuento de empleado es mayor que 0, ENTONCES "Nueva venta" del dueño DEBE
  mostrar el interruptor "Compra de un barbero"; al prenderlo, el dueño escoge qué barbero compra (en
  vez de "¿Quién vendió?"). Solo el dueño DEBE poder registrarla.
- REQ-068.3 En una compra de un barbero, EL SISTEMA DEBE descontar a cada línea
  `redondear(precio × cantidad × % de descuento / 100)` (al peso, .5 hacia arriba) y aceptar solo
  productos (ni servicios, ni cuotas de membresía, ni tarjetas de regalo).
- REQ-068.4 Una compra de un barbero NO DEBE generar comisión para nadie y se paga con los medios de
  la caja en ese momento; no se descuenta de la liquidación.
- REQ-068.5 La compra de un barbero NO DEBE contar como venta de ese barbero en el cierre, la semana
  ni "Mis números".

### REQ-069 · Anular y ver la comisión de productos — M
**Como** dueño y barbero, **queremos** ver la comisión de productos aparte, **para** llegar al
mismo número a mano.

- REQ-069.1 Anular una venta con productos DEBE seguir las reglas de REQ-026 y sacar también su
  comisión de productos de los totales.
- REQ-069.2 La Caja de hoy y el cierre (REQ-027.1, REQ-027.6) DEBEN mostrar, por barbero, servicios y
  productos en renglones aparte y el total a pagar: "Juan: 8 servicios, $ 240.000 vendidos,
  comisión 60 % = $ 144.000 · productos $ 60.000, comisión 10 % = $ 6.000 · total a pagar
  $ 150.000". El renglón de productos sale solo si el barbero vendió productos que dan comisión.
- REQ-069.3 El cierre DEBE mostrar "Compras de barberos $ X (descuento $ Y)" si hubo alguna; las
  ventas "Nadie (el negocio)" y las compras de barberos cuentan en el total de productos.
- REQ-069.4 El resumen semanal (REQ-028.1) DEBE mostrar por barbero la comisión de servicios, la de
  productos y el total.
- REQ-069.5 "Mis números" del barbero (REQ-025.5, REQ-029.1) DEBE mostrar la comisión de productos
  del día y de la semana aparte de la de servicios, y el total, solo de lo suyo.

Fuera de alcance del Hito 12: un % por producto, un barbero distinto por línea en la misma venta,
descuentos en productos fuera de la compra de un barbero, descontar compras de la liquidación
(fiado), topes de compras de barberos, metas o niveles de comisión, stock e inventario (Hito 13) y
lectores de código de barras.

---

## 5j. Hito 13 — Inventario de insumos y vitrina

> Estado: **APROBADA** (Henry, 2026-11-04, tras grill de 20 preguntas con la respuesta
> recomendada; PR #72). Ver ADR-039. Los números saltan: REQ-060…064 son del Hito 11 (limpieza) y
> REQ-065…069 del Hito 12 (punto de venta), en paralelo. La venta de productos (vitrina, comisión,
> descuento de empleado) es del Hito 12; este hito solo lleva el stock.
> Plan operativo de Filo: cada barbero tiene una **estación** con una dotación fija de la casa; la
> bodega la maneja solo el dueño; se repone **envase vacío por envase lleno**; cada lunes se cuenta la
> estación y se compara con lo que debieron gastar sus servicios; una vez al mes se cuenta la bodega.

### REQ-070 · Catálogo de inventario y ubicaciones — M
**Como** dueño, **quiero** un catálogo de insumos y productos con dónde está cada uno, **para**
controlar lo que es de la barbería.

- REQ-070.1 El dueño DEBE poder crear, editar y desactivar ítems de inventario con: nombre,
  grupo (Bioseguridad, Afeitado y barba, Acabado, Lavado y comodidad, Cuidado de máquinas,
  Faciales, Manicure, Mujer y químicos, Productos para la venta), uso ("Uso interno" o "Para la
  venta"), presentación (texto, ej. "Frasco 150 g"), unidad de conteo (ej. "frasco"), precio por
  unidad (COP entero ≥ 0), proveedor (texto, opcional), mínimo y máximo de bodega (enteros, mínimo ≤
  máximo) y, si es de uso interno, la cantidad de la dotación por estación (entero ≥ 0).
- REQ-070.2 Un ítem "Para la venta" DEBE poder enlazarse con un único producto de la caja
  (REQ-024) y tener un mínimo de vitrina; un ítem de uso interno NO DEBE enlazarse con un producto.
- REQ-070.3 Cada negocio DEBE tener una **Bodega**, una **Vitrina** y una **Estación** por cada
  barbero activo ("Estación de Juan"); la estación se crea al crear o activar al barbero y es del
  barbero, no de la silla.
- REQ-070.4 La **dotación** DEBE ser la misma para todas las estaciones: la suma de los ítems de uso
  interno con dotación mayor que 0.
- REQ-070.5 Todas las cantidades DEBEN ser unidades enteras de la presentación; un envase abierto
  cuenta como 1 hasta que se entrega vacío.
- REQ-070.6 SI un ítem se desactiva, ENTONCES EL SISTEMA DEBE sacarlo de la dotación, los conteos
  nuevos y la orden de compra, y conservar su historial.

### REQ-071 · Entradas, transferencias y reposición — M
**Como** dueño, **quiero** registrar lo que entra y lo que muevo, **para** saber cuánto hay en cada
sitio sin contar a cada rato.

- REQ-071.1 El stock de un ítem en un sitio DEBE calcularse a partir de sus movimientos; los
  movimientos son inmutables (no se editan ni se borran) y guardan quién, cuándo, el ítem, la
  cantidad, el origen y el destino.
- REQ-071.2 CUANDO el dueño registra una **entrada a bodega** (ítem, cantidad y precio pagado por
  unidad), EL SISTEMA DEBE sumar a la bodega y actualizar el precio por unidad del ítem.
- REQ-071.3 El dueño DEBE poder **transferir** entre bodega y vitrina (en los dos sentidos), de
  bodega a una estación hasta completar la dotación, y de una estación a la bodega.
- REQ-071.4 CUANDO el dueño registra una **reposición** (barbero, ítem, cantidad), EL SISTEMA DEBE
  exigir la casilla "Recibí el envase vacío" y registrar el consumo de lo vacío en la estación y la
  transferencia de lo lleno de bodega a la estación por la misma cantidad.
- REQ-071.5 SI una transferencia o reposición pide más de lo que hay en el origen, o deja la
  estación por encima de la dotación, ENTONCES EL SISTEMA DEBE rechazarla con un mensaje claro.
- REQ-071.6 Solo el dueño DEBE poder registrar entradas, transferencias, reposiciones, conteos y
  cambios del catálogo.

### REQ-072 · Vitrina y caja — M
**Como** dueño, **quiero** que lo que se vende en caja salga de la vitrina solo, **para** no
registrarlo dos veces.

- REQ-072.1 CUANDO se crea una venta con una línea de producto enlazado a un ítem (REQ-070.2), EL
  SISTEMA DEBE descontar esa cantidad de la vitrina.
- REQ-072.2 CUANDO una venta pasa a anulada, EL SISTEMA DEBE devolver a la vitrina lo que esa venta
  descontó, una sola vez, aunque se intente anular de nuevo; otros cambios de la venta NO DEBEN
  mover stock.
- REQ-072.3 La caja NUNCA DEBE bloquearse por inventario: SI se vende un producto sin stock en la
  vitrina, ENTONCES el stock queda negativo y se muestra en rojo para revisarlo en el conteo.
- REQ-072.4 CUANDO se marca servida una bebida de cortesía (REQ-038) cuyo producto está enlazado a
  un ítem, EL SISTEMA DEBE descontarla de la vitrina como en REQ-072.1.
- REQ-072.5 CUANDO la vitrina de un ítem queda en su mínimo o por debajo, el panel del dueño DEBE
  mostrar "Surtir vitrina" con lo que falta para llegar al mínimo.

### REQ-073 · Consumo esperado y conteos — M
**Como** dueño, **quiero** comparar lo que gasta cada estación con lo que debió gastar, **para**
revisar a tiempo con el barbero.

- REQ-073.1 Para cada ítem de uso interno, el dueño DEBE poder escoger qué servicios lo gastan y,
  por cada uno, el **rendimiento** (cuántos servicios alcanza una unidad, entero ≥ 1) o dejarlo
  "Midiendo".
- REQ-073.2 El consumo esperado de una estación en una ventana DEBE ser, por ítem, Σ (servicios de
  ese barbero en la ventana ÷ rendimiento), contando las líneas de servicio de sus ventas no
  anuladas de la caja (con o sin turno, con membresía o premio).
- REQ-073.3 CUANDO el dueño registra el **conteo semanal** de una estación, EL SISTEMA DEBE tomar
  como ventana el tiempo desde el conteo anterior de esa estación y calcular, por ítem, el consumo
  real (envases vacíos de las reposiciones + diferencia entre el stock calculado y lo contado) y el
  esperado; la diferencia del conteo queda como consumo.
- REQ-073.4 SI el consumo real de un ítem supera el esperado en más del porcentaje de alerta del
  negocio (10 % por defecto, configurable entre 1 y 100) y en al menos una unidad entera, ENTONCES
  EL SISTEMA DEBE marcarlo en rojo en el panel del dueño con "Revisar con <barbero>". Un ítem en
  "Midiendo" no genera alerta.
- REQ-073.5 CUANDO un ítem en "Midiendo" tiene 4 o más conteos semanales con consumo, EL SISTEMA
  DEBE sugerir un rendimiento (servicios ÷ consumo real de esas ventanas, redondeado hacia abajo, al
  menos 1) que el dueño acepta o cambia.
- REQ-073.6 El dueño DEBE poder registrar el **conteo mensual** de la bodega y la vitrina; cada
  diferencia DEBE quedar como ajuste con motivo (Vencido, Dañado, Faltante, Sobrante, Otro) y el
  stock queda igual a lo contado. El primer conteo de cada sitio es el inicial y no pide motivo.
- REQ-073.7 CUANDO un barbero se desactiva, su estación DEBE quedar "Por cerrar" hasta que el dueño
  la cuente: lo contado vuelve a la bodega y la diferencia queda como consumo; después la estación
  queda cerrada con su historial.

### REQ-074 · Compras, costo por servicio y quién ve qué — M
**Como** dueño, **quiero** saber qué comprar y cuánto me cuestan los insumos de cada servicio,
**para** comprar a tiempo y cobrar bien.

- REQ-074.1 CUANDO el dueño abre "Orden de compra", EL SISTEMA DEBE listar los ítems activos cuyo
  stock de bodega + vitrina está en el mínimo o por debajo, con cantidad sugerida = máximo − (bodega
  + vitrina), agrupados por proveedor, con el valor estimado (cantidad × precio por unidad).
- REQ-074.2 La orden DEBE poder compartirse por WhatsApp como texto plano prellenado; no hay compra
  en línea.
- REQ-074.3 El reporte "Costo de insumos por servicio" DEBE mostrar, por servicio activo, Σ (precio
  por unidad ÷ rendimiento) de sus ítems, redondeado al peso, y marcar "Incompleto" si alguno está
  en "Midiendo".
- REQ-074.4 El barbero DEBE ver en "Mi estación" su dotación, el stock de su estación, sus
  reposiciones y el resultado de su último conteo, solo en lectura; NO DEBE ver la bodega, la
  vitrina, los precios ni las estaciones de otros.
- REQ-074.5 Ningún dato de inventario DEBE ser accesible sin cuenta (`anon`).

Fuera de alcance del Hito 13: la venta de productos, su comisión y el descuento de empleado (Hito
12); compras en línea o pedidos al proveedor desde la app; varios proveedores o precios por ítem;
lotes y fechas de vencimiento; códigos de barras; la fecha de apertura del sticker "uso interno";
dotación distinta por barbero; conteos hechos por el barbero; alertas por WhatsApp; recordatorio
automático del conteo o de la compra cada 15 días; margen de la vitrina.

---

## 5k. Hito 14 — Rendimiento percibido y medición

> Estado: **APROBADA** (Henry, 2026-11-06, PR #109). Ver ADR-043. Sale de revisar
> TurnOS contra una lista de 31 optimizaciones: la mayoría ya se cumple o no aplica a este tamaño
> (ADR-043). Quedan dos huecos: no hay pantallas de carga (en 4G se ve en blanco hasta que llega el
> servidor) y no se mide la velocidad de los celulares reales (NFR-001 hoy solo se prueba con
> Lighthouse en el CI). Este hito cambia además el texto de NFR-005: Henry eligió medir con Speed
> Insights anónimo (2026-11-06, ADR-043).

### REQ-075 · Pantallas de carga y velocidad real — M
**Como** cliente o barbero con datos lentos, **quiero** ver de inmediato la forma de la pantalla
mientras llegan los datos, **para** saber que la app respondió y no tocar dos veces.

- REQ-075.1 CUANDO se abre o se navega a la página pública del negocio (`/[slug]`), "Mi turno"
  (`/t/[token]`), "Mi fila" del barbero (`/app/fila`), la fila del dueño (`/admin/fila`) o la Caja de
  hoy (`/admin/caja`) y los datos aún no llegan, EL SISTEMA DEBE mostrar un esqueleto con la forma de
  esa pantalla (bloques grises en el lugar del contenido) en vez de una pantalla en blanco o un
  spinner. Esto aplica también al abrir el link directo, no solo al moverse dentro de la app.
- REQ-075.2 El esqueleto NO DEBE mostrar datos, cifras ni nombres de ejemplo; DEBE anunciar "Cargando…"
  a lectores de pantalla (`aria-busy`) y NO DEBE animarse si el celular pide menos movimiento
  (`prefers-reduced-motion`).
- REQ-075.3 MIENTRAS la app corre en producción, EL SISTEMA DEBE registrar las métricas de velocidad
  de los usuarios reales (LCP, INP, CLS) por ruta, para revisar NFR-001 con datos de campo.
- REQ-075.4 La medición NO DEBE usar cookies ni identificadores del visitante; las rutas con token
  (`/t/…`, `/c/…`, `/regalo/…`, `/invitacion/…`) DEBEN reportarse con el patrón (`/t/[token]`), nunca
  con el token, y la URL reportada NO DEBE llevar parámetros de consulta (`?…`) ni fragmento (`#…`)
  (NFR-005).

Fuera de alcance del Hito 14: actualizar la fila en pantalla antes de que confirme el servidor
("optimistic UI", REQ-011.3 lo prohíbe a propósito, ADR-043); colas de trabajos, Redis, CDN propia o
balanceador; trazas con OpenTelemetry; paginar listas que ya tienen tope (búsqueda de clientes 30/50,
historial 200).

## 5l. Hito 15 — Inicio "Hoy" del dueño

> Estado: **APROBADA** (Henry, 2026-11-06). Ver ADR-046. PA-H15-1 resuelta: día completo. Sale del rediseño visual
> (`docs/diseno/prompt-diseno.md`): hoy el dueño entra directo a la fila (design §6.1) y para ver la
> caja, las citas, la limpieza o el inventario tiene que abrir cada módulo. Con 19 módulos en chips
> desplazables, lo urgente se pierde. Este hito agrega una pantalla de monitoreo y ordena el menú.
> No agrega datos nuevos: todo sale de funciones que ya existen.

### REQ-076 · Inicio "Hoy" — M
**Como** dueño, **quiero** ver en una sola pantalla cómo va el negocio ahora mismo y qué necesita mi
atención, **para** no tener que abrir módulo por módulo.

- REQ-076.1 CUANDO el dueño abre `/admin`, EL SISTEMA DEBE mostrar la pantalla "Hoy" en vez de
  llevarlo a la fila. Un barbero que abra `/admin` sigue yendo a `/app` (REQ-030).
- REQ-076.2 "Hoy" DEBE mostrar la **fila en vivo**: cuántos esperan, el tiempo estimado del próximo
  turno y, por cada barbero activo, su estado: "Libre", "Atendiendo a Juan P. desde hace 12 min",
  "En pausa" o "No vino hoy". Los nombres van cortos (`short_name`); NO DEBEN aparecer celulares.
  (Desde T-178 el texto va como la tabla de REQ-078.28: "Atiende a 11 · Ana M." y los minutos en
  "Desde"; ADR-053.)
- REQ-076.3 CUANDO la fila o la caja cambian, "Hoy" DEBE actualizarse en < 3 s sin recargar (mismo
  canal y relectura que la fila, ADR-008; NFR-002).
- REQ-076.4 "Hoy" DEBE mostrar la **caja de hoy**: total cobrado, total por medio de pago, ventas de
  vitrina y número de servicios terminados, con las mismas cifras de la Caja de hoy (REQ-027.1).
  Junto al total DEBE mostrar el total del **mismo día de la semana pasada** (PA-H15-1).
  (Corregido 2026-11-09, ADR-053: el número de servicios terminados sale de "Hoy" y queda en la
  Caja; Transferencia y Tarjeta van sumadas, design §22.8.)
- REQ-076.5 "Hoy" DEBE mostrar las **citas de hoy**: cuántas quedan, las próximas 3 con hora, barbero
  y servicio, y cuáles ya llegaron. SI el módulo de citas está apagado, el bloque NO DEBE aparecer.
- REQ-076.6 "Hoy" DEBE mostrar la lista de **alertas que piden acción**, cada una con un enlace al
  módulo donde se resuelve, en este orden:
  1. Caja de un día anterior con ventas y sin cerrar (REQ-027).
  2. Limpieza: apertura pendiente, registros "Incompleto" o "Tarde" y profunda pendiente de la semana
     (REQ-062.1, REQ-062.4, REQ-062.5).
  3. Inventario: ítems en alerta de existencias o de consumo (REQ-073.4).
  4. Membresías que vencen en los próximos 7 días (REQ-045).
  Un módulo apagado no genera alertas. SIN alertas, el bloque DEBE decir "Todo en orden".
- REQ-076.7 "Hoy" DEBE mostrar cuántos clientes **cumplen años esta semana** y cuántos **hace rato no
  vienen**, con enlace a "Recordar" (REQ-037, REQ-020). NO DEBE listar sus celulares.
  (Corregido 2026-11-09, ADR-053: en vez de los conteos, las personas con "Escribirle", REQ-078.28;
  el celular va solo dentro del enlace de WhatsApp.)
- REQ-076.8 "Hoy" DEBE tener accesos directos a "Nueva venta", "Fila" y "Cerrar caja".
- REQ-076.9 En pantallas de 1024 px o más, "Hoy" DEBE mostrar además los **ingresos de la semana en
  curso por día** (barras simples, lunes a domingo): cada barra es el total de la Caja de ese día
  (REQ-027.1) y su suma es el "Vendido" de "Semana" (REQ-028). (Corregido 2026-11-07, ADR-048.)
- REQ-076.10 Cada bloque DEBE cargar por su cuenta: mientras llega, muestra su esqueleto (REQ-075.2);
  SI un bloque falla, ENTONCES muestra "No se pudo cargar" con "Intentar de nuevo" y los demás
  bloques DEBEN seguir visibles.
- REQ-076.11 En el celular el orden DEBE ser: alertas, fila en vivo, caja, citas, recordar.

### REQ-077 · Menú del dueño por grupos — M
**Como** dueño, **quiero** un menú corto con lo de todos los días a la mano y el resto ordenado,
**para** encontrar cada módulo sin desplazar una fila de 19 botones.

- REQ-077.1 En el celular, el dueño DEBE tener una barra inferior fija con "Hoy", "Fila", "Caja",
  "Clientes" y "Más". "Más" DEBE abrir la lista completa de módulos agrupada en **Operación**,
  **Clientes**, **Local** y **Configuración**.
- REQ-077.2 En pantallas de 1024 px o más, el dueño DEBE tener un menú lateral fijo con los mismos
  grupos y módulos.
- REQ-077.3 Los grupos DEBEN ser: Operación (Hoy, Fila, Citas, Caja, Semana); Clientes (Clientes,
  Fidelidad, Recordar, Membresías, Tarjetas de regalo); Local (Limpieza, Productos, Inventario);
  Configuración (Barberos, Servicios, Horario, QR, Mensajes, Negocio, Privacidad). Horario y QR
  van en un solo destino, "Horario y QR" (REQ-079.9).
- REQ-077.4 Ningún módulo que hoy tiene acceso desde el menú DEBE quedar sin él.
- REQ-077.5 El destino actual DEBE verse marcado y anunciarse a lectores de pantalla
  (`aria-current`); cada destino DEBE medir ≥ 48 px (NFR-008).
- REQ-077.6 "Hoy" en el menú DEBE mostrar el número de alertas pendientes de REQ-076.6 cuando haya
  alguna.

Preguntas abiertas del Hito 15:
- **PA-H15-1**: la comparación de REQ-076.4, ¿contra el día completo de la semana pasada (simple, ya
  existe) o contra lo que se llevaba a esta misma hora (más justo a media mañana, necesita una
  consulta nueva)? **Resuelta (Henry, 2026-11-06): día completo**, con el texto "El jueves pasado
  (todo el día): $ X".

Fuera de alcance del Hito 15: el rediseño visual con los colores nuevos (llega cuando estén los
diseños, con su propio requisito); cambiar el menú del barbero; gráficos más allá de las barras de la
semana; alertas por WhatsApp o notificaciones push; metas de venta o comparaciones mensuales;
configurar qué bloques ve el dueño.

---

## 5m. Hito 16 — Sistema visual nuevo

> Estado: **APROBADA** (Henry, 2026-11-07). Ver ADR-047. PA-H16-1…3 resueltas con la recomendación. Sale del lienzo "TurnOS — Rediseño"
> (https://claude.ai/artifact/VK8TXA9Aw9tnZMnrXZ4kPU), hecho con `docs/diseno/prompt-diseno.md`.
> Cambia cómo se ve la app, no qué hace: mismos flujos, mismas funciones, sin migraciones.

### REQ-078 · Sistema visual nuevo — M
**Como** cliente, barbero o dueño, **quiero** que todas las pantallas se vean y se comporten igual,
con lo urgente en rojo y la acción principal en azul marino, **para** saber qué hacer de un vistazo,
también al sol y con una mano.

- REQ-078.1 Los colores de la interfaz DEBEN salir solo de los tokens de `globals.css` (design
  §22.1). Ningún componente DEBE usar colores de la paleta de Tailwind (`blue-200`, `red-50`…) ni
  valores hexadecimales sueltos.
- REQ-078.2 Cada combinación de texto y fondo definida en los tokens DEBE tener contraste ≥ 4.5:1, y
  el borde de los campos ≥ 3:1 contra la tarjeta (NFR-008).
- REQ-078.3 El rojo relleno DEBE usarse solo para "atención ahora": "¡Es tu turno!", turno llamado,
  alertas que piden acción e insignias de conteo. Las acciones destructivas (cancelar, anular,
  borrar, quitar) DEBEN verse en contorno o texto rojo y DEBEN pedir confirmación antes de actuar.
- REQ-078.4 Cada pantalla DEBE mostrar a lo más un botón principal relleno a la vez.
- REQ-078.5 Botones, casillas y destinos del menú DEBEN medir ≥ 48 px de alto; el botón principal de
  la fila del barbero ("Llamar a …", "Empezar corte", "Terminar y cobrar") DEBE medir ≥ 80 px. El
  texto base DEBE ser ≥ 16 px. En escritorio (≥ 1024 px de ancho y con mouse), botones y campos de
  formulario DEBEN medir 40 px de alto con texto de 16 px; los destinos del menú y el botón de 80 px
  no cambian (ADR-059).
- REQ-078.6 En listas y tablas (fila del dueño, clientes, barberos, solicitudes de privacidad), el
  celular DEBE verse enmascarado con `maskPhone` (`••• ••• 0001`, solo los 4 últimos dígitos). El
  número completo solo DEBE verse en la ficha de un cliente y en el campo donde alguien escribe el
  suyo.
- REQ-078.7 Las casillas del PIN NUNCA DEBEN mostrar dígitos: un punto por cada dígito escrito.
- REQ-078.8 MIENTRAS una pantalla carga, EL SISTEMA DEBE mostrar un esqueleto con las mismas medidas
  del contenido, de modo que al llegar los datos nada se desplace (CLS ≤ 0,1).
- REQ-078.9 MIENTRAS se guarda una acción, su botón DEBE quedar deshabilitado con el texto
  "Guardando…" y la acción NO DEBE poder enviarse dos veces.
- REQ-078.10 MIENTRAS no hay conexión, las pantallas de cliente, barbero y dueño DEBEN mostrar la
  franja "Sin conexión. Mostrando lo último que vimos · <hora>" y deshabilitar las acciones que
  necesitan servidor, diciendo por qué (REQ-011).
- REQ-078.11 Una lista vacía DEBE decir qué pasa y qué hacer; un error DEBE decir qué pasó, que los
  datos no se perdieron cuando sea cierto, y ofrecer "Intentar de nuevo".
- REQ-078.12 CUANDO llega por tiempo real un turno o una venta nueva, la fila DEBE entrar con fondo
  resaltado que se desvanece en ≈ 1,2 s, sin reordenar lo que el usuario tiene bajo el dedo.
- REQ-078.13 Las animaciones DEBEN usar solo `transform` y `opacity` y durar entre 150 y 250 ms
  (salvo el desvanecido de REQ-078.12). SI el celular pide movimiento reducido, ENTONCES EL SISTEMA
  DEBE quitar los desplazamientos y dejar solo cambios de opacidad.
- REQ-078.14 La interfaz NO DEBE usar degradados, desenfoque de fondo ni fuentes descargadas: usa
  `system-ui`. Los íconos DEBEN ser SVG de trazo dentro del código.
- REQ-078.15 Cada pantalla DEBE verse sin desplazamiento horizontal en 360 px, 390 px y 1280 px; "Hoy"
  y "Caja" además en 768 px con su disposición de tablet.
- REQ-078.16 Cada pantalla DEBE seguir la estructura de su tablero: orden de los bloques, encabezado,
  listas a todo el ancho con divisores finos y lo que es principal (ADR-051). Lo que el tablero
  muestra y la app no hace no se construye; lo que la app hace y el tablero no muestra se conserva
  sin quitar el lugar de lo que el tablero sí muestra.
- REQ-078.17 CUANDO la silla del barbero está libre y hay alguien esperando, Mi fila DEBE mostrar el
  bloque "Sigue" con el número y el nombre del próximo en grande, y el botón DEBE decir "Llamar a
  <número>". SI al tocarlo el primero ya no es ese turno, ENTONCES EL SISTEMA NO DEBE llamar a nadie
  y DEBE releer la fila. Llamado: "Empezar corte" y "No vino"; en servicio: "Terminar y cobrar".
- REQ-078.18 Los cobros pendientes del barbero DEBEN verse en una sola fila "N cobros pendientes"
  que abre la lista con "Cobrar" en cada uno; NO DEBEN mover la fila de turnos.
- REQ-078.19 CUANDO el barbero termina un turno, el cobro DEBE abrirse en pantalla completa en el
  celular con "Cobrar a <nombre>" y flecha para volver, el servicio en una fila con su descuento, la
  vitrina como lista con "+ Agregar producto", los medios de pago en una rejilla de 3 columnas, y
  el total con "Cobrar $ …" fijos abajo.
- REQ-078.20 Ningún control DEBE mostrar texto propio del navegador (por ejemplo "Choose File"):
  subir una foto DEBE ser un botón en español ("Subir foto", "Tomar foto").
- REQ-078.21 La portada del negocio DEBE mostrar en una sola pantalla, en este orden: encabezado con
  la marca y "Abierto hasta <hora>", el bloque en vivo ("N esperando", "en vivo" y una línea por
  barbero con "n · ~ N min", "En pausa" o "Libre"), "¿Qué te vas a hacer?" (servicios en rejilla de
  2 columnas con nombre y precio), "¿Con quién?" (fichas en una fila que se desliza, "El primero
  libre" primero), "Tu nombre", "Tu celular" y la privacidad; "Tomar turno" DEBE ir fijo abajo con
  "Reservar una cita" y "Ver menú" debajo cuando existan. Desde 1024 px, la fila en vivo como tabla
  (Barbero, Estado, En fila, Espera aprox.) a la izquierda y el formulario en una tarjeta a la
  derecha (ADR-052). *Hito 20 (ADR-063): reemplazado por REQ-088 en el orden y los pasos; siguen el
  bloque en vivo, la tabla de escritorio, la barra fija y el aviso de cerrado.*
- REQ-078.22 "Mi turno" DEBE mostrar, en este orden: encabezado con la marca, el nombre del negocio
  y "En vivo"; la tarjeta "Tu turno" con el número a 120 px y la insignia del estado; dos celdas
  "Vas de N.º" (con "N antes de ti") y "Te toca en ~ N min" (con "cerca de <hora>"); el barbero con
  sus iniciales y "<servicio> · $ <precio>"; la barra de 4 pasos (En espera, Tu turno, En servicio,
  Listo) y "Cancelar turno" en contorno rojo fijo abajo. Lo que la app tiene y el tablero no (bebida,
  membresía, aviso por WhatsApp, cortes de fidelidad) va debajo de la barra de pasos.
- REQ-078.23 CUANDO el turno pasa a llamado, "Mi turno" DEBE cambiar la tarjeta por un bloque rojo
  arriba con "¡Es tu turno!", el número y "Pasa a la silla de <barbero>", el aviso "Acércate al
  local. <barbero> te está esperando." y abajo el enlace "No puedo ir: cancelar turno". En servicio
  DEBE decir "Con <barbero> desde <hora>"; terminado DEBE mostrar "TERMINADO · <hora>", "Quedaste
  bien, <nombre>.", "<número> · <servicio> con <barbero>", la tarjeta de cortes (10 círculos, el
  10.º punteado), la tarjeta de reseña de REQ-036.2 y "Tomar otro turno".
- REQ-078.24 "Reservar una cita" DEBE mostrar arriba "Servicio" y "Barbero" como filas con
  "Cambiar", una tira de días que se desliza (día de la semana y número), las horas libres en una
  rejilla de 3 columnas, "Tu nombre", "Tu celular", la privacidad y el botón fijo "Confirmar · <día>,
  <hora>". SI el barbero no tiene horas ese día, ENTONCES DEBE decir "<barbero> ya no tiene horas
  <día>" y ofrecer "Ver el <próximo día con horas>", "Probar con otro barbero" y "Mejor tomar turno
  en la fila". "Mi cita" DEBE mostrar "TU CITA", el día y la hora en grande y las filas Barbero,
  Servicio (con precio) y Dónde.
- REQ-078.25 La pantalla del televisor DEBE mostrar arriba la marca, el nombre, "● N esperando" y la
  hora; debajo una columna por barbero con su nombre, el estado (Atendiendo, Llamando, En pausa,
  Libre), el número que atiende en grande y los siguientes con nombre y número (o "Cita <hora>"); y
  abajo el QR con "Escanea para tomar turno" y "y espera en tu casa. Te avisamos por WhatsApp."
- REQ-078.26 El CSS que sirve producción DEBE ser el del build del mismo commit. `pnpm check:deploy
  <url>` DEBE fallar SI el CSS publicado no trae los tokens de `globals.css`.
- REQ-078.27 Desde 1024 px, todas las pantallas del dueño DEBEN usar el ancho de escritorio (hasta
  1152 px junto al menú lateral) y NINGUNA tabla DEBE quedar cortada ni con desplazamiento
  horizontal (ADR-053). El dueño DEBE ver arriba una barra azul marino a todo el ancho con el
  nombre del negocio, la fecha y su menú ("Salir" dentro); el menú lateral DEBE mostrar el conteo
  de la fila y de las citas de hoy, y la insignia roja de Limpieza e Inventario cuando piden acción.
- REQ-078.28 En escritorio, "Hoy" DEBE seguir el orden del tablero Dueno-Hoy: "Fila en vivo" con
  "Caja de hoy" al lado; "Piden tu atención" con "Citas de hoy" al lado; "Ingresos de la semana" con
  "Para recordar" al lado. Junto al título DEBE decir "en vivo · <hora>". "Fila en vivo" DEBE ser una
  tabla Barbero · Ahora · Desde · En su fila, y "Para recordar" DEBE listar personas (CUMPLE / NO
  VUELVE) con "Escribirle". Los días de la semana que no han llegado DEBEN mostrar "—".
- REQ-078.29 En el celular, "Hoy" DEBE empezar con la cabecera azul "Hoy · <fecha> · en vivo" y,
  si hay alertas, con el bloque "Piden tu atención" antes de la fila; cada barbero de "Fila en vivo"
  DEBE mostrar su turno o estado, los minutos y "N en fila".
- REQ-078.30 En la fila del dueño, cada carril DEBE medir lo mismo (también "El primero libre") y
  NINGÚN nombre DEBE partirse letra por letra; NO DEBE haber la hilera de chips de presentes (el
  estado va en el encabezado del carril). Los cobros pendientes DEBEN verse en una sola fila "N
  cobros pendientes" que abre la lista (como REQ-078.18) y NO DEBEN empujar la fila.
- REQ-078.31 La caja del dueño DEBE tener junto al título la fecha y "Cierres anteriores"; en
  escritorio, ventas como tabla (Hora · Concepto · Cliente · Barbero · Medio · Valor) con buscador y
  filtros por barbero y por medio, y "Por barbero" con Serv. y Comisión.
- REQ-078.32 Semana DEBE mostrar arriba Ingresos, Servicios, Comisiones y Queda al negocio, y la
  tabla por barbero con %, Servicios, Comisión serv., Productos, Compras suyas y A pagar (en el
  celular, "A PAGAR" por barbero). La ocupación se conserva debajo.
- REQ-078.33 Clientes del dueño, en escritorio, DEBE ser una tabla (Nombre · Celular · Última vez ·
  Barbero habitual · Cortes · Fidelidad · Membresía) con el celular enmascarado; Barberos,
  Servicios, Recordar, Membresías, Tarjetas de regalo e Inventario DEBEN verse como las tablas de su
  tablero, y Horario DEBE mostrar las horas en español ("9:00 a. m.").
- REQ-078.34 Toda hoja y todo diálogo DEBE tener un botón "Cerrar" visible arriba a la derecha y
  DEBE cerrarse también al tocar el fondo oscuro o con Esc, en celular y en escritorio.
- REQ-078.35 CUANDO el dueño guarda un formulario (producto, servicio, fidelidad, negocio), la
  pantalla DEBE mostrar lo guardado sin recargar: el ítem nuevo aparece en su lista y los campos
  conservan los valores guardados.
- REQ-078.36 Las casillas y opciones (checkbox, radio) DEBEN usar el color de acción `brand`, no el
  azul del navegador; en una grilla de campos, los campos de una misma fila DEBEN quedar alineados
  aunque su etiqueta ocupe dos líneas.

Se mantienen sin cambio: la casilla del aviso de privacidad antes de guardar datos (REQ-002), las
pantallas públicas sin celulares (REQ-013.2) y los textos en español colombiano (NFR-006).

Preguntas abiertas del Hito 16:
- **PA-H16-1**: ¿el Hito 15 ("Hoy" y menú) se construye después de T-160 y T-161 (tokens y
  componentes nuevos), para no hacer "Hoy" dos veces? **Resuelta (Henry, 2026-11-07): sí.**
- **PA-H16-2**: el número enorme de "Mi turno" (120 px) y la pantalla roja de "¡Es tu turno!" a
  pantalla casi completa, ¿se quedan así o quieres probarlos primero con un cliente en Filo?
  **Resuelta (Henry, 2026-11-07): se construyen así y se validan en la prueba de T-168.**
- **PA-H16-3**: ¿se guardan en el repo (`docs/diseno/tableros/`) capturas PNG de los 20 tableros para
  que el diseño no dependa del enlace del lienzo? **Resuelta (Henry, 2026-11-07): sí.**

Fuera de alcance del Hito 16: cambiar flujos (salvo tomar turno en una pantalla, ADR-052), textos
de negocio (salvo los del barbero y el cliente, ADR-051 y ADR-052) o funciones (salvo buscar y
filtrar las ventas de la caja, ADR-053); modo oscuro; logo o
marca propia de TurnOS más allá del punto rojo y el nombre; ilustraciones; animaciones de celebración.

---

## 5n. Hito 17 — Modo esencial y un solo negocio (Gamma Club)

> Estado: **APROBADA** (Henry, 2026-11-12). Ver ADR-055. Henry validó la app
> y la encontró muy cargada para una primera salida: lo que importa ahora es el manejo de los
> barberos y la caja. Además, por ahora TurnOS se usa en un solo negocio, la barbería **Gamma Club**.
> No se borra código ni datos de ningún módulo: lo apagado deja de verse. Sin migraciones.

### REQ-079 · Modo esencial — M
**Como** dueño o barbero, **quiero** ver solo los módulos que uso todos los días, **para** atender,
cobrar y liquidar sin perderme entre pantallas que no uso.

- REQ-079.1 El sistema DEBE tener una lista única de módulos encendidos. Encendidos: Hoy, Fila, Caja,
  Semana, Clientes, Fidelidad, Productos, Inventario, Barberos, Servicios, Horario, QR, Negocio y
  Privacidad; del barbero: Mi fila, Clientes, Mis números y Mi estación. Apagados: Citas,
  Membresías, Tarjetas de regalo, Recordar, Limpieza, Mensajes y Mis fotos.
- REQ-079.2 El menú del dueño (barra inferior, "Más" y menú lateral) DEBE mostrar solo los módulos
  encendidos; un grupo sin módulos encendidos NO DEBE mostrarse. Cambia REQ-077.3 y REQ-077.4: los
  grupos conservan su nombre y orden, sin los módulos apagados.
- REQ-079.3 El menú del barbero DEBE mostrar solo los módulos encendidos: "Mi fila", "Clientes",
  "Números" y "Mi estación" en la barra inferior, sin "Más" cuando no queda nada que poner ahí.
- REQ-079.4 "Hoy" NO DEBE mostrar bloques, atajos, alertas ni conteos de módulos apagados (citas de
  hoy, recordar, alertas de limpieza); los bloques encendidos DEBEN ocupar el espacio sin huecos.
- REQ-079.5 CUANDO alguien del personal abre la ruta de un módulo apagado, el sistema DEBE llevarlo
  a su inicio ("Hoy" al dueño, "Mi fila" al barbero) sin mostrar error.
- REQ-079.6 CUANDO un cliente abre una página pública de un módulo apagado (`/[slug]/cita`,
  `/c/[token]`, `/regalo/[token]`), el sistema DEBE llevarlo a la portada del negocio; la portada y
  "Mi turno" NO DEBEN ofrecer reservar cita.
- REQ-079.7 Encender o apagar un módulo DEBE ser un cambio en la lista de REQ-079.1 y nada más: las
  tablas, funciones y datos de los módulos apagados NO DEBEN cambiar.
- REQ-079.8 El sistema DEBE permitir correr con todos los módulos encendidos por una variable de
  entorno (`TURNOS_MODULES=todos`), para que las pruebas de los módulos apagados sigan corriendo en
  CI. Sin la variable, rige la lista de REQ-079.1.
- REQ-079.9 El menú del dueño DEBE tener un solo destino **"Horario y QR"** en Configuración, que
  abre `/admin/horario`, en lugar de "Horario" y "QR" por separado (las dos rutas muestran la misma
  pantalla, design §22.8). `/admin/qr` DEBE seguir abriendo esa pantalla con el QR primero y DEBE
  marcar ese destino como el actual. Cambia REQ-077.3 (ADR-057).

### REQ-080 · Un solo negocio — M
**Como** operador de TurnOS, **quiero** que la app sirva solo a Gamma Club, **para** que nadie cree
otro negocio y los clientes lleguen directo a la barbería.

- REQ-080.1 En modo esencial, "Crear negocio" NO DEBE estar disponible: `/crear-negocio` DEBE llevar
  a `/entrar` y `/entrar` NO DEBE mostrar el enlace para crear un negocio. Cambia REQ-030.1.
- REQ-080.2 En modo esencial, la portada `/` DEBE llevar a la página pública de Gamma Club
  (`/gamma-club`). Cambia con REQ-101.1 (Hito 27): la portada pasa a ser la web del negocio.
- REQ-080.3 El operador DEBE tener un procedimiento escrito y probado para borrar un negocio
  completo por su enlace (`slug`): sus datos, sus cuentas de personal y sus archivos, sin tocar otros
  negocios. Se usa una vez para borrar **Filo**.
- REQ-080.4 El procedimiento de REQ-080.3 DEBE mostrar primero cuántas filas borraría por tabla y
  NO DEBE borrar nada sin una confirmación explícita con el `slug` exacto.

### REQ-081 · Barbero con celular de otro país — M
**Como** dueño, **quiero** registrar a un barbero que tiene celular de otro país (por ejemplo
Argentina), **para** que entre a la app con su número y su PIN como los demás.

- REQ-081.1 Al crear o editar un barbero, el dueño DEBE poder escoger el país del celular:
  **Colombia (+57)**, que es el valor por defecto y funciona como hoy, u **Otro país**, donde
  escribe el número completo con su indicativo (ej. `+54 9 11 2345 6789`).
- REQ-081.2 Un celular de otro país DEBE guardarse en E.164: `+`, indicativo y número, de 8 a 15
  dígitos en total, sin espacios. SI empieza por `+57`, ENTONCES DEBE cumplir la regla colombiana
  (10 dígitos que inician en 3). SI no es válido, ENTONCES EL SISTEMA DEBE rechazarlo con "Escribe el
  celular con el indicativo del país, por ejemplo +54 9 11 2345 6789.". La base de datos DEBE aceptar
  en `barbers.phone_e164` cualquier número E.164 válido y seguir rechazando lo demás.
- REQ-081.3 CUANDO un barbero con celular de otro país abre su invitación (REQ-030.2), EL SISTEMA
  DEBE crear su acceso igual que para un celular colombiano (cuenta alias con su número, ADR-010).
- REQ-081.4 La pantalla de ingreso del personal DEBE ofrecer "Mi celular no es de Colombia"; al
  tocarlo, el barbero escribe su número con indicativo y su PIN, y entra a su fila. Sin tocarlo, el
  ingreso funciona igual que hoy (+57 fijo).
- REQ-081.5 En la lista de barberos, un celular de otro país DEBE mostrarse con su indicativo y
  enmascarado (ej. `+54 *** 6789`, P6); al editarlo, el campo muestra el número completo con su
  indicativo y "Otro país" escogido.
- REQ-081.6 Los celulares de los **clientes** (fila, citas, membresías, tarjetas de regalo, avisos)
  DEBEN seguir aceptando solo celulares colombianos: este requisito cambia solo el celular del
  barbero. Cambia REQ-016.1 y P5 (ADR-058).

Preguntas abiertas del Hito 17:
- **PA-H17-1**: ¿Gamma Club se crea nuevo o se renombra Filo? **Resuelta (Henry, 2026-11-12):
  negocio nuevo**, con el enlace `gamma-club`; Filo se borra.
- **PA-H17-2**: ¿módulos por negocio (columna y migración) o iguales para todos en código?
  **Resuelta (Henry, 2026-11-12): en código**, porque solo habrá un negocio por ahora.
- **PA-H17-3**: el dueño de Gamma Club, ¿usa el mismo correo que el dueño de Filo? **Resuelta
  (Henry, 2026-11-12): sí, el mismo.** Una cuenta que ya es dueña de un negocio no puede crear
  otro, así que el orden es: borrar Filo (T-190, que también borra su cuenta de dueño), y luego
  crear Gamma Club desde "Crear negocio" registrando de nuevo ese correo.

Fuera de alcance del Hito 17: recortar el cobro (pago con tarjeta de regalo, "Usar membresía") y el
formulario de turno (cumpleaños, bebida de cortesía, "Ver cortes"), que se esconden solos sin datos
y van en un cambio aparte; simplificar Productos (queda como está); un interruptor de módulos para
el dueño; borrar código, tablas o migraciones de los módulos apagados; el aviso por WhatsApp (sigue
apagado, Hito 6); cambiar el seed de La 33.

### Hito 18 — Cobro y pantallas sin módulos apagados (ADR-060)

### REQ-082 · Cobro sin tarjetas de regalo ni membresías apagadas — M
**Como** dueño, **quiero** que el cobro muestre solo lo que uso, **para** cobrar rápido y que nadie
toque una opción que no existe en mi negocio.

- REQ-082.1 CUANDO el módulo de tarjetas de regalo está apagado, el cobro NO DEBE mostrar "Tarjeta de
  regalo" en "Pago con" (ni "Agregar", ni el campo del código, ni "Faltan $X…"); el medio de pago
  sigue igual (Efectivo, Nequi, Daviplata…).
- REQ-082.2 CUANDO el módulo de membresías está apagado, el cobro NO DEBE mostrar "Usar membresía",
  la línea de la membresía ni "· Membresía familiar" junto al cliente, y NO DEBE consultar el estado
  de la membresía del cliente.
- REQ-082.3 CUANDO un módulo está apagado, el registro de la venta DEBE rechazar un pago con tarjeta
  de regalo o una línea con membresía con "Esta opción no está disponible.", y buscar una tarjeta de
  regalo DEBE responder lo mismo. Así un formulario viejo en caché no cobra con algo apagado.
- REQ-082.4 CUANDO un módulo está apagado, la caja de hoy y la semana NO DEBEN mostrar su recuadro
  ("Tarjetas de regalo", "Membresía familiar"), aunque haya datos viejos.
- REQ-082.5 Con el módulo encendido (`TURNOS_MODULES=todos`), todo lo anterior DEBE funcionar igual
  que antes (REQ-047, REQ-057).

### REQ-083 · Fila, turno y clientes sin membresías ni fotos apagadas — M
**Como** dueño, **quiero** que la fila y las fichas de clientes no hablen de membresías ni fotos que
no uso, **para** que el barbero y el cliente no se confundan.

- REQ-083.1 CUANDO el módulo de fotos está apagado, el formulario de turno NO DEBE mostrar "Ver
  cortes" ni abrir las fotos del barbero, y la página pública NO DEBE pedir el conteo de fotos.
- REQ-083.2 CUANDO el módulo de membresías está apagado, la fila del barbero y la del dueño NO DEBEN
  mostrar la marca "Membresía" y NO DEBEN consultar quién es miembro; "Mi turno" NO DEBE mostrar la
  línea de la membresía.
- REQ-083.3 CUANDO el módulo de membresías está apagado, la tabla de clientes del dueño NO DEBE tener
  la columna "Membresía", la búsqueda NO DEBE mostrar la marca "Familia" y la ficha del cliente del
  barbero NO DEBE tener la fila "Membresía".
- REQ-083.4 La **bebida de cortesía** (REQ-038) y el **cumpleaños** (REQ-037) DEBEN quedar como
  están: el cliente sigue escogiendo bebida y diciendo su cumpleaños al pedir turno, el barbero
  marca la bebida servida, y la ficha del cliente conserva el cumpleaños (decisión de Henry,
  2026-11-13).
- REQ-083.5 Con el módulo encendido (`TURNOS_MODULES=todos`), todo lo anterior DEBE funcionar igual
  que antes (REQ-039, REQ-046, REQ-047).

Preguntas del Hito 18 (resueltas por Henry, 2026-11-13):
- **PA-H18-1**: ¿la bebida de cortesía se queda? **Sí, se queda** (Gamma Club tiene sus 2 productos
  marcados "De cortesía").
- **PA-H18-2**: ¿el cumpleaños se sigue preguntando al pedir turno? **Sí, como está**, para tener el
  dato cuando se encienda Recordar.

Fuera de alcance del Hito 18: borrar código, tablas, funciones o datos de los módulos apagados
(REQ-079.7 sigue); simplificar Productos; la dotación por barbero (REQ-070.4 queda igual).

### Hito 19 — Citas en modo esencial (ADR-062)

### REQ-084 · Citas encendidas en Gamma Club — M
**Como** dueño, **quiero** que el cliente pueda reservar para hoy u otro día y ver la agenda de los
próximos días, **para** llenar las sillas con citas además de la fila.

- REQ-084.1 La lista de REQ-079.1 DEBE tener **Citas** encendido: el menú del dueño muestra "Citas",
  "Hoy" muestra las citas de hoy y la portada y "Mi turno" ofrecen "Reservar una cita" (REQ-050.1).
  Cambia REQ-079.1 y REQ-079.6 solo en Citas; los demás apagados siguen igual (REQ-079.7).
- REQ-084.2 Reservar DEBE seguir dependiendo de lo que el dueño configura en "Citas" (recibir citas,
  barberos que las aceptan y horario, REQ-049); sin eso, la portada NO DEBE ofrecer "Reservar una
  cita".
- REQ-084.3 La agenda del dueño DEBE mostrar las citas de hoy y de los 7 días siguientes (REQ-054.1).
  El barbero sigue viendo solo sus citas de hoy en su fila (REQ-054.6), salvo que Henry decida otra
  cosa en PA-H19-1.
- REQ-084.4 Con `TURNOS_MODULES=todos` todo DEBE funcionar igual que antes.

Preguntas del Hito 19 (Henry aprobó la spec el 2026-11-14; esta sigue abierta):
- **PA-H19-1**: ¿el barbero debe ver **sus propias** citas de los próximos días? Hoy REQ-054.6 se lo
  prohíbe. Propuesta: sí, solo las suyas, en una lista "Mis citas" (sería REQ-084.5 y cambia
  REQ-054.6). → Respondida en REQ-099 (Hito 25, ADR-073).

Fuera de alcance del Hito 19: avisos por WhatsApp de las citas (dependen de T-069), cambiar cómo se
calculan las horas libres.

### Hito 20 — Cliente más moderno, con fotos y paso a paso (ADR-063)

### REQ-085 · Foto del barbero — M
**Como** cliente, **quiero** ver la cara de cada barbero, **para** escoger con quién me corto.

- REQ-085.1 El dueño DEBE poder subir, cambiar y quitar la foto de cada barbero desde "Barberos".
- REQ-085.2 El barbero DEBE poder subir, cambiar y quitar su propia foto desde su menú ("Mi foto",
  dentro de "Mis números" o donde diga el diseño §26); NO DEBE poder cambiar la de otro barbero.
- REQ-085.3 La foto DEBE poder escogerse de la galería o tomarse con la cámara del celular (hasta
  10 MB); la app DEBE recortarla cuadrada y reducirla a 400 × 400 px WebP antes de subirla. Un
  archivo que no es imagen o más grande DEBE rechazarse con "Sube una foto de hasta 10 MB."
- REQ-085.4 Sin foto, DEBEN mostrarse las iniciales del barbero en un círculo, como hoy.
- REQ-085.5 La foto DEBE verse en las tarjetas de barbero al tomar turno y al reservar (REQ-088,
  REQ-089), en "Mi turno" y en "Mi cita" en lugar de las iniciales.

### REQ-086 · Servicios con foto — S
- REQ-086.1 El dueño DEBE poder subir, cambiar y quitar una foto por servicio desde "Servicios", con
  las reglas de REQ-085.3 (guardada en 600 × 400 px WebP).
- REQ-086.2 Al tomar turno y al reservar, cada servicio DEBE mostrarse como tarjeta, al estilo de
  Fresha (ADR-064): arriba el nombre y debajo la duración ("30 min"); abajo el precio grande en
  negrita y, a la derecha, un botón redondo "+" que pasa a "✓" cuando el servicio está escogido
  (borde de la tarjeta en azul marino). La foto, si existe, va como miniatura cuadrada arriba a la
  derecha; sin foto no se muestra nada en su lugar (ya no va el ícono de tijera). Sigue siendo un
  solo servicio por turno y tocar la tarjeta pasa solo al paso siguiente (REQ-088.3).

### REQ-087 · Marca del negocio — S
- REQ-087.1 El dueño DEBE poder subir el logo (cuadrado, 256 × 256 px WebP) y una foto de portada
  del local (1200 × 600 px WebP) desde "Negocio".
- REQ-087.2 La portada del negocio DEBE mostrar arriba la foto de portada con el logo y el nombre
  encima; sin foto de portada, el fondo DEBE ser el color de marca de TurnOS (azul marino) con el
  logo o el nombre.
- REQ-087.3 Los colores DEBEN seguir siendo los de TurnOS (REQ-078), salvo que Henry decida otra cosa
  en PA-H20-1.

### REQ-088 · Tomar turno paso a paso — M
**Como** cliente que escanea el QR, **quiero** tomar turno sin ver un formulario largo, **para**
terminar en pocos toques desde el celular.

- REQ-088.1 La portada DEBE mostrar, en este orden: la cabecera de REQ-087.2, el estado ("Abierto
  hasta …" o "Cerrado · …"), el bloque en vivo con las fotos de los barberos ("N esperando", y por
  barbero "Libre", "n · ~ N min" o "En pausa"), y dos botones grandes: **"Tomar turno"** y
  **"Reservar una cita"** (este último solo con REQ-084.2); "Ver menú" debajo cuando exista.
- REQ-088.2 "Tomar turno" DEBE abrir 3 pasos con barra de avance ("Paso 1 de 3") y botón "Atrás":
  1) **Servicio** (tarjetas de REQ-086.2); 2) **Barbero**: "El primero libre" primero con su espera
  aproximada, y una tarjeta por barbero con foto, nombre y "Libre", "n antes · ~ N min" o "En pausa"
  (en pausa no se puede escoger); los barberos que no hacen el servicio escogido NO DEBEN salir
  (REQ-035); 3) **Tus datos**: nombre, celular, cumpleaños si falta (REQ-037.2), bebida de cortesía
  (REQ-038) y privacidad; y el botón fijo **"Confirmar turno"** con un resumen
  ("Corte moderno con Pedro · ~ 20 min").
- REQ-088.3 Tocar un servicio o un barbero DEBE pasar solo al paso siguiente, sin otro botón.
- REQ-088.4 El paso DEBE quedar en la dirección (`?paso=servicio|barbero|datos`) para que el botón
  "atrás" del celular vuelva al paso anterior y recargar no pierda lo escogido.
- REQ-088.5 El cliente que vuelve DEBE encontrar el paso 3 con su nombre y celular ya puestos
  (REQ-022) y su barbero de siempre marcado en el paso 2.
- REQ-088.6 Todas las reglas de tomar turno siguen (REQ-003, REQ-035, REQ-037, REQ-038): mismos
  mensajes de error, junto al paso donde está el dato (un error del celular lleva al paso 3).
- REQ-088.7 Desde 1024 px, la fila en vivo DEBE ir a la izquierda y los pasos en una tarjeta a la
  derecha (como ADR-052).
- REQ-088.8 En escritorio, la portada NO DEBE mostrar "Reservar una cita" dos veces: va solo el
  botón de REQ-088.1, no también el enlace del encabezado. Durante los pasos, cuando el botón no se
  ve, el encabezado SÍ DEBE ofrecer el enlace (Henry, 2026-11-15).

### REQ-089 · Reservar una cita paso a paso — M
- REQ-089.1 "Reservar una cita" DEBE tener 4 pasos con barra de avance y "Atrás": 1) **Servicio**;
  2) **Barbero** (tarjetas con foto de los que aceptan citas y hacen el servicio, y "El que esté
  libre"); 3) **Día y hora** (tira de días y horas libres, REQ-078.24); 4) **Tus datos** y el botón
  fijo "Confirmar · <día>, <hora>".
- REQ-089.2 Los casos sin horas de REQ-078.24 ("<barbero> ya no tiene horas <día>", "Ver el …",
  "Probar con otro barbero", "Mejor tomar turno en la fila") DEBEN seguir en el paso 3.
- REQ-089.3 REQ-088.3, REQ-088.4 y REQ-088.6 aplican igual a la cita.

### REQ-090 · Fotos rápidas y seguras — M
- REQ-090.1 Las fotos públicas (barbero, servicio, logo, portada) DEBEN servirse ya reducidas y en
  WebP, con carga diferida debajo del primer pantallazo; Lighthouse móvil de la portada DEBE seguir
  ≥ 80 en rendimiento (NFR-001).
- REQ-090.2 Solo el dueño (y el barbero para su propia foto) DEBE poder subir o borrar; el cliente
  solo las ve. Al quitar una foto o borrar el barbero o el servicio, el archivo DEBE borrarse.
- REQ-090.3 Toda la UI nueva DEBE cumplir REQ-078.5 (toques ≥ 48 px), REQ-078.15 (sin
  desplazamiento horizontal en 360, 390 y 1280 px) y NFR-008 (contraste), en español.

Preguntas del Hito 20 (Henry aprobó la spec con las propuestas el 2026-11-14; se pueden cambiar sin
reconstruir):
- **PA-H20-1**: ¿la portada usa los colores de Gamma Club (por ejemplo, negro y dorado) o los de
  TurnOS? Propuesta: los de TurnOS ahora; color de marca por negocio, después. **2026-11-15:** ya
  existe el manual de Gamma Club; el Hito 21 (REQ-091, aprobado) pasa la app a sus colores.
- **PA-H20-2**: ¿el televisor también muestra las fotos de los barberos? Propuesta: no en este hito.
- **PA-H20-3**: ¿tienes logo y una foto del local listos? Si no, la portada sale con el nombre sobre
  azul marino hasta que los subas.

Fuera de alcance del Hito 20: fotos de cortes (sigue apagado, REQ-039), colores por negocio, el
televisor, las pantallas del personal salvo los formularios para subir fotos.

### Hito 21 — Marca Gamma Club en la app (ADR-065)

> Estado: **APROBADA** (Henry, 2026-11-15: "Aprobado, constrúyelo"; PA-H21-1…4 con la
> propuesta). Sale del manual de marca de
> Henry, v1.0 (https://claude.ai/artifact/PJE1WJHQXCm3xhpUAm1Dha), resumido con los logos en
> `docs/marca/`. Cambia cómo se ve la app, no qué hace: mismos flujos, sin migraciones. Resuelve
> PA-H20-1 (colores de Gamma Club, no los de TurnOS) y cambia REQ-078.14 y REQ-087.2/087.3.

### REQ-091 · Marca Gamma Club en la app — M
**Como** cliente, barbero o dueño de Gamma Club, **quiero** que la app se vea como Gamma Club
(su logo, sus colores y su letra), **para** reconocer la barbería en el celular, igual que en el
local, los uniformes y las redes.

- REQ-091.1 Los tokens de color de `globals.css` DEBEN tomar los colores del manual (design §27.1):
  acción y cabecera en **Navy Gamma** `#14254A`, fondo de página **Crema** `#F3F0EA`, tarjetas
  blancas, texto secundario **Gris grafito** `#4A4F5C`, rojo de "atención ahora" **Rojo Gamma**
  `#E02B3B` y, sobre navy, `#F0394A` en el tornillo del logo (el texto rojo sobre navy del
  televisor queda en `#FF5A68`, design §27.1). Siguen rigiendo REQ-078.1 (solo tokens) y REQ-078.2
  (contraste ≥ 4,5:1 en texto, ≥ 3:1 en bordes de campo y puntos de estado).
- REQ-091.2 El Rojo Gamma DEBE usarse solo como relleno con texto blanco (4,59:1) y en el punto
  del logo. El texto rojo (errores, acciones destructivas) DEBE seguir en `danger`, porque
  `#E02B3B` sobre crema da 4,03:1 y no pasa. Rige REQ-078.3: el rojo relleno sigue siendo solo
  "atención ahora"; los precios van en navy negrita, no en rojo.
- REQ-091.3 El **Azul Gamma** `#2D55D6` (apoyo digital) DEBE usarse solo en el anillo de foco y en
  los enlaces de texto.
- REQ-091.4 La letra de toda la interfaz DEBE ser **Montserrat** (400, 600 y 700), servida desde
  el mismo dominio de la app (sin pedir nada a Google al abrirla), con letra de reemplazo ajustada
  para que el cambio de letra no mueva nada (CLS ≤ 0,1). Cambia REQ-078.14 solo en "sin fuentes
  descargadas": siguen sin degradados ni desenfoque, y los íconos siguen siendo SVG de trazo.
- REQ-091.5 Con Montserrat, cada pantalla DEBE seguir sin desplazamiento horizontal en 360, 390 y
  1280 px (REQ-078.15), y los botones DEBEN conservar su texto en una línea o crecer de alto sin
  cortar palabras.
- REQ-091.6 La app DEBE llamarse **Gamma Club** donde hoy dice "TurnOS" a la vista: título de la
  pestaña (`<pantalla> · Gamma Club`), nombre de la app instalada del personal, tarjeta de
  "Entrar", texto de la invitación del barbero y mensaje de WhatsApp de la invitación. El nombre
  del producto en el código, el repositorio y los documentos sigue siendo TurnOS.
- REQ-091.7 La tarjeta de "Entrar" y la de la invitación DEBEN mostrar arriba el símbolo de Gamma
  Club (SVG en el código, versión positiva) con `GAMMA CLUB` en Montserrat 600 y mayúsculas
  espaciadas, respetando el área de protección y el tamaño mínimo del manual (≥ 120 px de ancho
  el logo completo; ≥ 24 px el ícono solo, con la versión simplificada).
- REQ-091.8 Los íconos de la app instalada (192, 512, 512 enmascarable, Apple 180) y el favicon
  DEBEN ser el **ícono en cuadro navy** del manual; el enmascarable DEBE dejar el símbolo dentro de
  la zona segura (80 % central). El color de tema DEBE ser `#14254A` y el de fondo `#F3F0EA`.
- REQ-091.9 Sin logo subido (REQ-087.1), la portada del negocio DEBE mostrar el símbolo negativo
  de Gamma Club sobre navy con el nombre en `GAMMA CLUB`. Con logo subido manda el logo. Cambia
  REQ-087.2 y deja sin efecto REQ-087.3.
- REQ-091.10 El televisor, la fila del barbero y las pantallas del dueño DEBEN tomar los mismos
  tokens; no hay un juego de colores aparte para el personal.
- REQ-091.11 Lighthouse móvil de la portada DEBE seguir ≥ 80 en rendimiento y ≥ 90 en
  accesibilidad con la letra nueva (NFR-001, NFR-008).

Preguntas del Hito 21 (Henry aprobó las cuatro propuestas el 2026-11-15):
- **PA-H21-1**: ¿la marca va en toda la app o solo en lo que ve el cliente? Propuesta: **toda**
  (REQ-091.10). Hay un solo negocio (REQ-080) y los tokens son de toda la app; dos juegos de
  colores duplicarían las pruebas de contraste.
- **PA-H21-2**: ¿Montserrat en todo o solo en títulos y en el nombre? Propuesta: **en todo**, como
  dice el manual ("familia única").
- **PA-H21-3**: el pie "Fila con TurnOS" de la portada, ¿se queda, cambia a "by UTILIA" o se quita?
  Propuesta: **se quita**. El manual deja "by UTILIA" para piezas institucionales, no para la app.
- **PA-H21-4**: ¿Henry sube el ícono como logo del negocio desde "Negocio" (REQ-087.1)? Propuesta:
  **sí**, con el PNG de 256 px que se genera en T-240. Mientras no lo suba, rige REQ-091.9.

Fuera de alcance del Hito 21: colores por negocio (la marca es global porque hay un solo negocio),
la versión horizontal del logo en la app, mensajes de WhatsApp con la marca (dependen de T-069),
piezas impresas, uniformes y redes sociales (están en el manual, no son software).

## Hito 22 — Harness de los agentes (ADR-066)

> Aprobada por Henry el 2026-11-15. No cambia la app ni la base de datos: son reglas y
> herramientas para los agentes que construyen TurnOS (Claude Code). Hoy el método vive solo como
> texto en `CLAUDE.md` y el harness es una lista de permisos; aquí se vuelve verificable.
> Numeración: REQ-091/ADR-065/T-240…245 son de la marca (Hito 21) y ADR-064/T-230 del PR de
> servicios tipo Fresha, ambos en ramas sin fusionar.

### REQ-092 · Guardias que hacen cumplir el método — M
- REQ-092.1 Cuando un agente haga `git commit` con un mensaje que no empiece por `T-NNN`,
  `Hito`, `Hitos`, `Spec`, `Estado`, `Cambio`, `Mezcla`, `Guía` o `ADR-NNN`, el harness DEBE
  bloquearlo y decir qué prefijos valen.
- REQ-092.2 Cuando un commit, PR o issue lleve atribución de IA (`Co-Authored-By: Claude…`,
  "Generated with Claude Code" o similar), el harness DEBE bloquearlo (CLAUDE.md, Git).
- REQ-092.3 `git add -A`, `git add .`, `git add --all` y `git commit -a` DEBEN bloquearse: el
  staging es por rutas explícitas.
- REQ-092.4 Un commit o push estando en `main` DEBE bloquearse: primero una rama.
- REQ-092.5 Leer `.env*`, llaves (`*.pem`, `*.key`) o dumps por la terminal (`cat`, `head`,
  `grep`, `source`…), no solo con la herramienta de lectura, DEBE bloquearse.
- REQ-092.6 Lo que toca producción DEBE pedir la confirmación de Henry y nunca correr solo:
  `supabase db push`, `supabase … --linked`, `psql` contra un host que no sea local,
  `vercel --prod`/`vercel deploy --prod`/`vercel promote`, y las herramientas MCP de Supabase que
  escriben (`execute_sql`, `apply_migration`, `deploy_edge_function`, `merge_branch`…) sobre el
  proyecto de producción.
- REQ-092.7 Editar o borrar una migración que ya está en `main` (`supabase/migrations/NNNN_*.sql`)
  DEBE bloquearse: las migraciones solo se agregan.
- REQ-092.8 Cada bloqueo DEBE explicar en una línea, en español, qué regla se rompió y qué hacer
  en su lugar.

### REQ-093 · Puerta de calidad al terminar el turno — M
- REQ-093.1 Cuando un agente termine su turno con cambios sin commit en `src/`, `tests/`,
  `scripts/` o `supabase/`, el harness DEBE correr `typecheck`, `lint:texts`, `lint:design` y las
  pruebas unitarias relacionadas con los archivos cambiados, y si algo falla DEBE devolverle el
  error al agente para que lo arregle antes de terminar.
- REQ-093.2 Si solo cambiaron documentos (`docs/`, `specs/`, `*.md`) la puerta NO DEBE correr.
- REQ-093.3 La puerta NO DEBE bloquear dos veces seguidas el mismo cierre (evita un bucle) y DEBE
  terminar en menos de 120 s; si se pasa, avisa y deja terminar.
- REQ-093.4 Con `TURNOS_GATE=off` la puerta DEBE apagarse (sesiones de exploración).

### REQ-094 · Subagentes del proyecto — S
- REQ-094.1 `revisor-spec` (solo lectura): compara el diff de la rama con los REQ, CA, `design.md`
  y la tarea, y lista desvíos no anotados en `tasks.md`/`design.md`.
- REQ-094.2 `escritor-pruebas`: escribe las pruebas que fallan para los CA de una tarea, con el CA
  en el nombre (`it('REQ-NNN.n …')`, pgTAP `'REQ-NNN.n …'`), sin tocar código de la app.
- REQ-094.3 `revisor-sql` (solo lectura): revisa migraciones y funciones SQL contra las reglas
  multi-tenant (`business_id`, RLS forzada, `anon` sin acceso, `security definer` con
  `search_path`, dinero en `integer`, `business_day_bogota()`) y pide la prueba pgTAP que falte.
- REQ-094.4 `revisor-textos` (solo lectura): revisa los textos visibles nuevos en español
  colombiano, claros para un barbero, sin inglés.
- REQ-094.5 Cada subagente DEBE declarar nombre, descripción de cuándo usarlo, herramientas
  permitidas y modelo; los de solo lectura NO DEBEN tener herramientas que escriben.

### REQ-095 · Comandos del método — S
- REQ-095.1 `/tarea T-NNN` DEBE guiar una tarea completa: leerla con sus CA, avisar si no es la
  siguiente en orden, pruebas primero, código, puerta de calidad, marcar `[x]` (con nota si hubo
  desvío), commit `T-NNN: …` y cómo probarla desde el celular.
- REQ-095.2 `/cerrar-hito N` DEBE correr `pnpm trace --hito=N`, listar huecos, poner al día
  `docs/estado-del-proyecto.md` y redactar la guía de prueba para Henry; no aprueba el hito.
- REQ-095.3 `/nuevo-req` DEBE redactar REQ, ADR, sección de diseño y tareas como **propuesta** con
  los siguientes números libres, y detenerse a esperar aprobación.
- REQ-095.4 `pnpm next-ids` DEBE decir el siguiente REQ, ADR, T y migración libres mirando `main`
  y todas las ramas remotas, para que dos ramas en paralelo no tomen el mismo número.

Fuera de alcance del Hito 22: cambios a la app, al CI de GitHub o a la base de datos; hooks en la
máquina de Federico más allá de lo que trae el repo.

## Hito 23 — Descripción de los servicios y del negocio (ADR-070)

> Estado: **APROBADA** (Henry, 2026-11-15: "Si dale"; PA-H23-1…5 con la propuesta). Hito
> aprobado por Henry el 2026-11-16 (ADR-071). Henry: "se tiene que agregar
> una descripción a cada servicio que se debe mostrar cuando se va a elegir"; después sumó una
> descripción del negocio en la portada (REQ-097). Reabre solo la descripción de lo que ADR-064
> dejó fuera; las categorías y escoger varios servicios siguen fuera.

### REQ-096 · Descripción de los servicios — S
**Como** dueño, **quiero** escribir una descripción corta de cada servicio, **para** que el
cliente sepa qué incluye antes de escogerlo (por ejemplo, "Corte con máquina y tijera, lavado y
peinado").

- REQ-096.1 En la hoja de editar servicio (pantalla "Servicios"), el dueño DEBE poder escribir,
  cambiar y borrar una **Descripción** en un campo de varias líneas, debajo de nombre, minutos y
  precio, con la ayuda "Opcional. La ve el cliente al escoger el servicio." y un contador
  "N/140". El campo DEBE estar también al crear un servicio nuevo.
- REQ-096.2 La descripción DEBE ser opcional. Al guardar, el sistema DEBE quitar los espacios del
  principio y del final y cambiar los saltos de línea y los espacios repetidos por un solo
  espacio; si queda vacía, DEBE guardarse como sin descripción.
- REQ-096.3 Cuando la descripción, ya limpia, pase de **140 caracteres**, el sistema NO DEBE
  guardar el servicio y DEBE mostrar "La descripción puede tener hasta 140 letras." junto al
  campo. La base de datos DEBE rechazar también una descripción vacía o de más de 140 caracteres
  aunque no venga de la app (NFR-010).
- REQ-096.4 Cuando un servicio tenga descripción, la tarjeta de servicio (REQ-086.2) DEBE
  mostrarla completa, en texto secundario (`text-muted`, 14 px), debajo de la duración y arriba
  del precio, al tomar turno y al reservar una cita (`?paso=servicio`, REQ-088.2 y REQ-089.1).
  En una tarjeta que no se puede escoger (REQ-089), la descripción DEBE verse igual de apagada que
  el resto.
- REQ-096.5 Cuando un servicio no tenga descripción, la tarjeta DEBE verse igual que hoy, sin
  espacio vacío ni texto de relleno.
- REQ-096.6 Un lector de pantalla DEBE leer primero el nombre del servicio y después la
  descripción, como parte de la misma opción (NFR-008).
- REQ-096.7 Todos los textos nuevos DEBEN estar en español colombiano (NFR-006, `pnpm lint:texts`).

Preguntas del Hito 23:
- **PA-H23-1**: ¿cuál es el largo máximo? Propuesta: **140 caracteres**. En un celular de 360 px
  son unas 3 líneas en la tarjeta: alcanza para "qué incluye" sin que la lista de servicios se
  vuelva larga. Más largo pide "Ver más", y eso es otro paso.
- **PA-H23-2**: ¿la descripción se ve también en otras pantallas (lista de "Servicios" del dueño,
  "Mi turno", "Mi cita", el televisor, la caja)? Propuesta: **no**, solo en la tarjeta donde el
  cliente escoge; en "Servicios" el dueño la ve al abrir la hoja.
- **PA-H23-3**: ¿Henry escribe las descripciones de Gamma Club o se dejan vacías al salir?
  Propuesta: **las escribe Henry** desde "Servicios" y "Negocio" cuando esté en producción;
  vacías, la app se ve igual que hoy (REQ-096.5, REQ-097.4).
- **PA-H23-4**: ¿cuál es el largo máximo de la descripción del negocio? Propuesta: **200
  caracteres**: unas 4 líneas en 360 px, suficiente para "qué es y qué ofrece" sin empujar muy
  abajo el botón "Tomar turno".
- **PA-H23-5**: ¿la descripción del negocio se ve también durante los pasos de tomar turno y
  reservar, o en el televisor? Propuesta: **no**; durante los pasos la cabecera va compacta
  (REQ-088) y el televisor es para la fila.

### REQ-097 · Descripción del negocio en la portada — S
**Como** dueño, **quiero** escribir una descripción corta del negocio, **para** que quien escanea
el QR sepa qué es el lugar antes de tomar turno (por ejemplo, "Barbería en Sabaneta. Cortes
clásicos y modernos, barba y cejas.").

- REQ-097.1 En "Negocio", el dueño DEBE poder escribir, cambiar y borrar una **Descripción del
  negocio** en un campo de varias líneas, con la ayuda "Opcional. Sale en la portada, debajo del
  nombre." y un contador "N/200".
- REQ-097.2 La descripción del negocio DEBE ser opcional y limpiarse igual que la del servicio
  (REQ-096.2). Cuando pase de **200 caracteres**, el sistema NO DEBE guardar y DEBE mostrar "La
  descripción puede tener hasta 200 letras."; la base de datos DEBE rechazar también una vacía o
  de más de 200.
- REQ-097.3 Cuando el negocio tenga descripción, la portada (`/<negocio>`, REQ-088.1) DEBE
  mostrarla completa, en texto secundario, debajo del nombre y el estado en la cabecera (REQ-087.2),
  y arriba del bloque en vivo. En la cabecera compacta de los pasos (`?paso=…`) NO DEBE mostrarse.
- REQ-097.4 Cuando el negocio no tenga descripción, la portada DEBE verse igual que hoy.
- REQ-097.5 REQ-096.7 (español colombiano) aplica igual.

Fuera de alcance del Hito 23: categorías de servicios, escoger varios servicios, "Ver más",
descripción en otros idiomas o con formato (negrita, listas, emojis especiales), descripción de
productos de la vitrina y descripción del negocio en otras pantallas (pasos, televisor, "Mi turno").

## Hito 24 — Descripción de los productos del menú (ADR-072)

> Estado: **APROBADA** (Henry, 2026-11-17: "Sí, constrúyelo"; PA-H24-1…3 con la propuesta). Hito
> aprobado por Henry el 2026-11-17 (ADR-074). Henry pidió subir a la web la
> descripción de la barbería y de cada producto; el Hito 23 dejó fuera, a propósito, la descripción
> de los productos de la vitrina. Este hito la agrega con la misma forma que REQ-096.

### REQ-098 · Descripción de los productos en el menú — S
**Como** dueño, **quiero** escribir una descripción corta de cada producto, **para** que el
cliente sepa qué es antes de pedirlo en el local (por ejemplo, "Cera mate de fijación fuerte, para
peinados con textura y sin brillo").

- REQ-098.1 En la hoja de crear y de editar producto (pantalla "Productos"), el dueño DEBE poder
  escribir, cambiar y borrar una **Descripción** en un campo de varias líneas, debajo de nombre y
  precio, con la ayuda "Opcional. La ve el cliente en el menú." y un contador "N/140".
- REQ-098.2 La descripción DEBE ser opcional y limpiarse igual que la del servicio (REQ-096.2).
  Cuando pase de **140 caracteres**, el sistema NO DEBE guardar el producto y DEBE mostrar "La
  descripción puede tener hasta 140 letras."; la base de datos DEBE rechazar también una vacía, de
  solo espacios o de más de 140 aunque no venga de la app (NFR-010).
- REQ-098.3 Cuando un producto a la venta tenga descripción, "Lo que vendemos" (REQ-038.2), en la
  hoja "Ver menú" de la portada y en "Ver menú del local" de "Mi turno", DEBE mostrarla completa,
  en texto secundario (`text-muted`, 14 px), debajo del nombre y en la misma fila del precio.
- REQ-098.4 Cuando un producto no tenga descripción, su fila del menú DEBE verse igual que hoy, sin
  espacio vacío ni texto de relleno.
- REQ-098.5 Un lector de pantalla DEBE leer el nombre del producto, después la descripción y
  después el precio.
- REQ-098.6 Todos los textos nuevos DEBEN estar en español colombiano (NFR-006, `pnpm lint:texts`).

Preguntas del Hito 24:
- **PA-H24-1**: ¿cuál es el largo máximo? Propuesta: **140 caracteres**, igual que los servicios
  (PA-H23-1): unas 3 líneas en 360 px y una sola regla para el dueño.
- **PA-H24-2**: ¿la descripción se ve también en la "Bebida de cortesía" al tomar turno, en la
  vitrina de "Nueva venta" de la caja o en "Mi estación"? Propuesta: **no**; solo en el menú, que
  es donde el cliente mira qué venden. La cortesía se escoge con un toque y la caja la usa el
  personal, que ya conoce los productos.
- **PA-H24-3**: ¿quién escribe las descripciones de Gamma Club? Propuesta: **Henry** desde
  "Productos" cuando esté en producción (o el agente le prepara los textos); vacías, el menú se ve
  igual que hoy (REQ-098.4).

Fuera de alcance del Hito 24: descripción en la cortesía, en la caja o en el inventario; "Ver más";
descripción con formato o en otros idiomas; vender o reservar productos por la web (REQ-038.2:
se compran en el local).

### REQ-099 · Mi agenda del barbero — S
**Como** barbero, **quiero** ver mis citas de hoy y de los próximos días, **para** saber cuándo
tengo clientes reservados y organizar mi día sin preguntarle al dueño.

- REQ-099.1 Cuando el módulo Citas esté encendido (REQ-084.1), el menú del barbero DEBE tener
  **Agenda** (nombre accesible "Mi agenda", ruta `/app/agenda`) en la barra inferior, justo después
  de "Mi fila"; el destino que quede de quinto pasa a "Más" (REQ-079.3). Con Citas apagado NO DEBE
  aparecer y la ruta DEBE responder como las demás rutas apagadas.
- REQ-099.2 "Mi agenda" DEBE listar las citas **pendientes del barbero que entró**, de hoy y de los
  7 días siguientes, agrupadas por día ("Hoy", "Mañana" y luego "jueves 19 de noviembre"), en orden de
  hora, cada una con hora de inicio y fin, nombre del cliente, servicio y duración.
- REQ-099.3 El barbero NO DEBE ver en "Mi agenda" citas de otros barberos, ni el celular del cliente,
  ni el enlace de "Mi cita", ni citas canceladas, atendidas o de días pasados. Cambia REQ-054.6:
  el barbero ya puede ver **sus** citas de los próximos días; las de otros barberos siguen ocultas.
- REQ-099.4 "Mi agenda" DEBE ser solo de lectura: sin botones para cancelar, mover ni avisar. Debajo
  de la lista DEBE decir "Para cambiar o cancelar una cita, habla con el dueño."
- REQ-099.5 Cuando una cita de hoy ya pasó la tolerancia (REQ-052, `late`), DEBE verse con la marca
  "Perdió la hora", como en "Mi fila" y en la agenda del dueño; las de hoy que ya llegaron a la fila no DEBEN aparecer (dejan de estar pendientes).
- REQ-099.6 Cuando el barbero no tenga citas pendientes en esos 8 días, DEBE ver "No tienes citas
  reservadas en los próximos días." Si el barbero no recibe citas (REQ-049.2), DEBE ver además "No
  recibes citas. El dueño lo activa en Citas." (Henry, 2026-11-18: mismos textos que el resto
  de la app).
- REQ-099.7 La lista DEBE ponerse al día sola cuando se reserve o cancele una cita del barbero
  (canal `queue:<business_id>`, ADR-008) y al volver a la pestaña.
- REQ-099.8 La base de datos DEBE entregarle al barbero solo sus citas por una función
  `security definer` que valide su sesión; un dueño o un barbero de otro negocio NO DEBE poder
  leer la agenda de otro barbero por ella.
- REQ-099.9 Todo texto visible en español colombiano (NFR-006).

Hito 25 aprobado por Henry el 2026-11-18 (ADR-075).

Preguntas del Hito 25 (cerradas: Henry aprobó las propuestas el 2026-11-17, ADR-073):
- **PA-H25-1**: ¿cuántos días? Propuesta: hoy y 7 más, igual que la agenda del dueño (REQ-054.1).
- **PA-H25-2**: ¿qué ve de cada cita? Propuesta: hora, nombre, servicio y duración; sin celular
  (el aviso al cliente lo da el dueño, REQ-054.2/.3).
- **PA-H25-3**: ¿dónde va en el menú? Propuesta: segundo en la barra ("Mi fila", "Agenda",
  "Clientes", "Números"); "Mi estación" pasa a "Más".
- **PA-H25-4**: ¿puede cancelar o mover? Propuesta: no; solo mirar (REQ-099.4).

Fuera de alcance del Hito 25: que el barbero cancele, mueva o confirme citas; avisos al barbero por
WhatsApp o notificación; bloquear horas propias (vacaciones, almuerzo); ver la agenda de otros
barberos; exportar al calendario del celular.

### REQ-100 · Importar clientes y citas de Fresha — S
**Como** dueño, **quiero** traer a la app los clientes y las citas que tenía en Fresha, **para**
dejar de usar dos sistemas sin perder a nadie ni dejar una silla reservada dos veces.

- REQ-100.1 En "Clientes", el dueño DEBE tener **Importar de Fresha**, con los pasos para exportar
  desde Fresha y dos archivos para subir: **clientes** y **citas**, en CSV o Excel (`.xlsx`) de
  hasta 2 MB cada uno (los dos juntos caben en una petición). Puede subir solo uno de los dos. El barbero NO DEBE ver esta opción.
- REQ-100.2 Antes de guardar nada, el sistema DEBE mostrar un **resumen**: cuántos clientes son
  nuevos, cuántos ya existían (mismo celular), cuántas filas se descartan y por qué (sin celular,
  celular que no es colombiano, nombre vacío), y cuántas citas se crean y cuántas no. Nada se guarda
  hasta que el dueño toque **Importar**.
- REQ-100.3 Cada cliente DEBE quedar identificado por su celular colombiano normalizado
  (`normalizePhoneCO`, REQ-003.2). SI el celular ya existe en el negocio, el sistema NO DEBE cambiar
  su nombre ni su cumpleaños ni reemplazar sus notas: solo completa el cumpleaños si estaba vacío y
  agrega la nota de Fresha (REQ-100.4). SI el mismo celular
  sale varias veces en el archivo, DEBE quedar una sola ficha.
- REQ-100.4 Del cliente se importan nombre (nombre y apellido, máximo 60 letras), celular,
  cumpleaños (día y mes, REQ-037.3) y notas de Fresha (al final de las notas del negocio, con
  "Fresha:" al inicio). El correo y los demás campos NO DEBEN guardarse.
- REQ-100.5 Los clientes importados NO DEBEN quedar con el aviso de privacidad aceptado: lo aceptan
  la próxima vez que tomen turno o reserven (REQ-002). Mientras no lo acepten, NO DEBEN salir en
  "Clientes para recordar" ni en "Cumplen esta semana" (avisos por WhatsApp, REQ-020, REQ-037).
- REQ-100.6 De las citas solo se importan las **futuras** (desde hoy en adelante, día de Bogotá) que
  estén reservadas o confirmadas en Fresha. Cada una DEBE quedar con el cliente (creado si no
  existía), el barbero y el servicio de la app que tengan el mismo nombre, sin importar mayúsculas
  ni tildes, y con la hora de inicio y la duración del archivo.
- REQ-100.7 SI el nombre del barbero o del servicio no coincide con ninguno de la app, el resumen
  DEBE pedirle al dueño que escoja el equivalente en una lista (una sola vez por nombre); SI no lo
  escoge, esas citas NO DEBEN importarse y quedan en la lista de "No se importaron".
- REQ-100.8 Una cita importada NO DEBE crearse SI choca con otra cita o bloqueo del mismo barbero,
  SI el cliente ya tiene una cita pendiente (REQ-050.5) o SI cae en un día cerrado; DEBE salir en
  "No se importaron" con su motivo, hora, cliente y barbero, para que el dueño la arregle a mano.
- REQ-100.9 Las citas importadas DEBEN comportarse como las que crea el dueño (REQ-050.6): salen en
  la agenda, en "Mi agenda" del barbero (REQ-099) y en la fila cuando llegan. NO DEBEN mandar ningún
  aviso al cliente al importarse.
- REQ-100.10 Importar el mismo archivo dos veces NO DEBE duplicar clientes ni citas.
- REQ-100.11 El sistema NO DEBE guardar los archivos subidos ni sus filas descartadas: solo las
  fichas y citas importadas, y un registro de la importación (fecha, quién, cuántos clientes y
  citas). El archivo se lee en el servidor y se descarta al terminar.
- REQ-100.12 Todo texto visible en español colombiano (NFR-006).

Preguntas abiertas del Hito 26 (con propuesta; se cierran con la aprobación de Henry):
- **PA-H26-1**: ¿qué columnas trae el archivo de Fresha de Gamma Club? Propuesta: Henry pasa **solo
  la primera fila** (los títulos) de cada archivo, sin datos de clientes; el lector reconoce los
  títulos en español y en inglés y la tarea T-291 se ajusta a esos títulos antes de construir.
- **PA-H26-2**: ¿se importa el historial (citas pasadas, visitas) para la fidelidad? Propuesta: no;
  solo clientes y citas futuras. La tarjeta de fidelidad empieza en cero en la app (no hay manera
  de saber qué premios ya se dieron en Fresha).
- **PA-H26-3**: ¿qué pasa con Fresha después? Propuesta: Henry desactiva las reservas en línea de
  Fresha el día que importa las citas, cambia el enlace de "Reservar" en Google, Instagram y
  WhatsApp a gammaclub.co y cancela Fresha cuando no queden citas allá. Es operación, no código.
- **PA-H26-4**: ¿se mantiene la vitrina de Fresha para clientes nuevos? Propuesta: no, porque
  desactivar las reservas apaga también la vitrina; si Henry ve que llegan muchos clientes por ahí,
  lo decide antes de desactivar.

Fuera de alcance del Hito 26: conexión automática con Fresha (no tiene API pública), sincronizar en
los dos sentidos, importar ventas, pagos, tarjetas de regalo, productos o el historial de visitas,
importar desde otras apps distintas de Fresha.

### REQ-101 · Web de Gamma Club en gammaclub.co — S
**Como** dueño de Gamma Club, **quiero** que https://www.gammaclub.co muestre una web de la
barbería con todo lo que ofrecemos, **para** que quien nos busque en Google o abra el enlace de
Instagram entienda qué es el club, vea servicios, precios, barberos y ubicación, y reserve una
cita o tome turno sin preguntar por WhatsApp.

- REQ-101.1 La portada `/` DEBE mostrar la web del negocio de `HOME_SLUG` (Gamma Club) en lugar de
  llevar directo a `/gamma-club`. Cambia REQ-080.2. `/gamma-club` sigue siendo la página de la fila
  y de tomar turno, sin cambios. SI el negocio de `HOME_SLUG` no existe, ENTONCES `/` DEBE mostrar la
  portada genérica de hoy (nombre de la app y "Entrar").
- REQ-101.2 Arriba (sin bajar en un celular de 360 × 640) DEBE verse: el logo y el nombre del
  negocio, una frase de qué es ("Cuidado personal premium en San Remo, Sabaneta" o la descripción
  del negocio, REQ-097), la foto de portada (REQ-087), si está **abierto o cerrado** ahora con la hora
  de cierre o de la próxima apertura, y dos botones: **"Reservar una cita"** (a `/<slug>/cita`, solo
  si se pueden reservar citas, REQ-050.1) y **"Tomar turno"** (a `/<slug>`). Si no se pueden reservar
  citas, "Tomar turno" queda como único botón principal.
- REQ-101.3 La web DEBE tener, en este orden, las secciones: **Servicios** (los activos, con foto,
  descripción, duración y precio en COP, REQ-086/REQ-096), **Cómo funciona** (turno con el QR o el
  enlace, cita a hora fija, te avisamos cuando te toca), **Nuestro equipo** (barberos activos con su
  foto o iniciales), **Fidelidad** (la regla del negocio, ej. "Cada 10 cortes, uno gratis", REQ-019;
  oculta si la fidelidad está apagada), **Menú** (productos a la venta con foto y precio, REQ-038;
  oculta si no hay), **Horario y ubicación** (horario de la semana, dirección y botón "Cómo llegar"
  a Google Maps) y **Contacto** (WhatsApp del local, Instagram y "Déjanos tu reseña", REQ-036, este
  último solo si hay enlace).
- REQ-101.4 Los datos de servicios, precios, barberos, horario, fidelidad, menú, fotos y
  descripción DEBEN salir de la base (lo que el dueño ya edita en la app), no estar escritos en el
  código: si el dueño cambia un precio, la web lo muestra en máximo 5 minutos sin desplegar.
- REQ-101.5 El encabezado DEBE tener un enlace discreto **"Entrar"** a `/entrar` para el dueño y los
  barberos; en el celular, el encabezado DEBE dejar siempre a mano "Reservar" o "Tomar turno"
  (barra fija abajo al bajar de la primera pantalla).
- REQ-101.6 La web NO DEBE mostrar celulares de clientes ni de barberos, la fila con nombres ni
  datos de la caja. Puede mostrar cuántas personas esperan ahora ("3 en la fila"), como la portada
  de hoy.
- REQ-101.7 SEO local: la página DEBE tener título y descripción propios ("Gamma Club · Barbería en
  Sabaneta"), imagen para compartir (Open Graph) con la portada, `lang="es-CO"`, dirección canónica
  `https://www.gammaclub.co/`, datos estructurados `BarberShop` (nombre, dirección, horario,
  teléfono, rango de precios, imagen) y `sitemap.xml` y `robots.txt` que dejan indexar `/` y la
  página pública del negocio y NO DEBEN dejar indexar `/admin`, `/app`, `/entrar`, `/t/`, `/c/` ni
  `/regalo/`.
- REQ-101.8 Analítica: la web DEBE contar visitas con Vercel Web Analytics, solo en `/` y en las
  páginas públicas del negocio, sin cookies ni identificadores, y con la dirección limpia de tokens
  (como `redactVitalsUrl`, ADR-043). Las pantallas del personal (`/admin`, `/app`) NO DEBEN medirse.
  Cuenta como medición anónima de NFR-005. Se apaga con una variable de entorno.
- REQ-101.9 La web DEBE seguir el manual de marca (REQ-091, `docs/marca/`) y los tokens del sistema
  visual (REQ-078): navy como color principal, rojo solo de acento, Montserrat, botones ≥ 48 px,
  contraste ≥ 4.5:1, y verse bien desde 360 px hasta escritorio (desde 1024 px en dos columnas donde
  aplique).
- REQ-101.10 Rendimiento: Lighthouse móvil de `/` ≥ 80 en rendimiento y ≥ 90 en SEO y accesibilidad
  (NFR-001); imágenes con tamaño y carga diferida bajo la primera pantalla.
- REQ-101.11 Todo texto visible en español colombiano (NFR-006), con tuteo.
- REQ-101.12 (ADR-078) La web DEBE verse como una marca premium: héroe navy a pantalla
  completa con la foto del local, menú flotante redondeado, títulos grandes, una franja con los
  servicios que corre de forma continua y bloques que aparecen al bajar. Excepción solo para la web
  a REQ-078.13: la franja dura 40 s en bucle y la aparición va atada al desplazamiento (solo
  `transform` y `opacity`); con movimiento reducido no hay franja ni aparición. Sigue sin
  degradados, desenfoque ni fuentes descargadas (REQ-078.14).

Preguntas del Hito 27 (cerradas: Henry aprobó las propuestas el 2026-11-18, ADR-077):
- **PA-H27-1**: ¿dónde viven el WhatsApp del local, el Instagram y el enlace de Google Maps? Propuesta:
  **constantes en `src/lib/brand.ts`** (Henry me pasa el número de WhatsApp del local y el enlace de
  Maps); la dirección sale de la base. Sin migración. Pasarlos a "Negocio" queda para después.
- **PA-H27-2**: ¿qué fotos? Propuesta: las que ya están en la app (portada, fotos de servicios y de
  barberos). Si Henry quiere una galería de cortes de @urusbarbershop.col, me manda hasta 6 fotos y
  van en `public/web/` como WebP; sin ellas, no hay galería.
- **PA-H27-3**: analítica. Vercel Web Analytics viene con un cupo de eventos según el plan; en ADR-054
  se apagó Speed Insights por costo. Propuesta: encenderla y revisar el uso al mes; si cobra, se
  apaga con la variable (REQ-101.8).
- **PA-H27-4**: ¿se muestra la membresía o las tarjetas de regalo? Propuesta: **no**, están apagadas
  (REQ-079); la sección sale sola el día que se enciendan, en otro hito.
- **PA-H27-5**: el pie "Fila con TurnOS" (PA-H21-3): propuesta, se queda pequeño en el pie de la web.

Fuera de alcance del Hito 27: vender TurnOS a otros negocios; formulario de contacto o datos
guardados; blog; varios idiomas; pagos en línea; editar los textos de la web desde la app (salvo lo
que ya se edita: servicios, descripción, fotos, horario); dominio nuevo (es la raíz de
gammaclub.co, que ya existe).

### REQ-102 · "Trabaja con nosotros": atraer y recibir postulaciones de barberos y estilistas — S

Propuesta (Hito 28, ADR-079). Henry quiere llevar a la web el aviso "Oportunidad laboral · Buscamos
Barberos & Estilistas" y que quien quiera trabajar en Gamma Club pueda postularse desde el celular.

- REQ-102.1 La web DEBE tener la página pública `/trabaja-con-nosotros`, con el estilo de la
  portada (REQ-101.12): héroe "Oportunidad laboral · Buscamos Barberos & Estilistas", "Barbería
  premium para él · Blower, corte y estilo para ella", "Espacio de cuidado personal en San Remo,
  Sabaneta", fotos del local, y los beneficios "Horario flexible", "% negociable" y "Únete al
  club" con su frase. Sobre el pago NO DEBE mostrar cifras: solo "% negociable".
- REQ-102.2 La página DEBE explicar qué buscamos, cómo es el proceso (paso a paso, con el tiempo de
  respuesta) y responder preguntas frecuentes (PA-H28-1, PA-H28-2), y DEBE tener en el héroe y al
  final los botones "Postularme" (lleva al formulario) y "Escribir por WhatsApp" (abre WhatsApp al
  +57 320 714 5752 con un mensaje listo).
- REQ-102.3 El formulario DEBE pedir: nombre, celular (Colombia por defecto; otro país permitido,
  como REQ-081), "Soy barbero / estilista / las dos", años de experiencia, Instagram o enlace con
  su trabajo (opcional), disponibilidad ("Tiempo completo", "Medio tiempo", "Fines de semana") y
  un mensaje opcional (máx. 500), más la autorización de datos (Ley 1581) con enlace a la política.
  Sin la autorización NO DEBE enviarse.
- REQ-102.4 Cuando la persona envía datos válidos, el sistema DEBE guardar la postulación en el
  negocio y mostrar "¡Listo! Recibimos tu postulación. Te escribimos por WhatsApp en los próximos
  días."; con un dato inválido DEBE marcar el campo con un mensaje claro y no perder lo escrito.
- REQ-102.5 Si el mismo celular se postula otra vez en 30 días, el sistema DEBE actualizar la
  postulación existente (no duplicarla) y mostrar el mismo "¡Listo!". DEBE limitar los envíos (3
  por celular al día, 10 por IP por hora) y descartar en silencio los envíos de robots (campo
  trampa oculto).
- REQ-102.6 El dueño DEBE ver en el menú "Postulaciones" (con el número de nuevas) la lista de
  postulaciones, de la más nueva a la más vieja, con nombre, rol, experiencia, disponibilidad,
  Instagram, mensaje y fecha; y por cada una "Escribir por WhatsApp" (con un saludo listo),
  "Marcar contactada", "Descartar" y "Borrar" (supresión, con confirmación).
- REQ-102.7 Las postulaciones NO DEBEN verse fuera del dueño de su negocio (RLS forzada; `anon`
  sin acceso; barberos sin acceso) y DEBEN borrarse solas a los 12 meses.
- REQ-102.8 La portada DEBE enlazar a la página desde el menú, el pie y una franja "¿Eres barbero o
  estilista? Trabaja con nosotros", y en el celular (donde el menú de secciones no se ve) también
  desde el héroe, visible sin bajar; la página DEBE estar en el `sitemap`, con título,
  descripción y datos estructurados `JobPosting` (sin salario). (Lo del héroe: pedido de Henry,
  2026-11-21, T-315.)
- REQ-102.9 La página DEBE verse bien desde 360 px sin desborde, con botones ≥ 48 px y contraste
  ≥ 4.5:1, y todo texto en español colombiano con tuteo.

Preguntas del Hito 28 (cerradas: Henry aprobó las propuestas el 2026-11-20, ADR-079):
- **PA-H28-1** ¿Qué buscamos? Propuesta: "Mínimo 1 año de experiencia (o portafolio que lo
  muestre)", "Buena actitud y puntualidad", "Ganas de crecer con el club"; y para estilistas,
  "Blower, corte y peinado". ¿Herramientas propias?
- **PA-H28-2** Proceso. Propuesta: (1) Te postulas aquí; (2) Te escribimos por WhatsApp en máx.
  3 días hábiles; (3) Vienes al local a conocernos y haces una prueba de corte; (4) Acordamos
  horario y porcentaje.
- **PA-H28-3** ¿El WhatsApp del aviso (320 714 5752) es el mismo para todas las postulaciones? Se
  guarda como `HIRING_WHATSAPP_E164` en `brand.ts`, aparte del WhatsApp del local.

Fuera de alcance del Hito 28: subir fotos o CV; aviso automático por WhatsApp al dueño (hasta que
Meta apruebe, ADR-031); varias vacantes con fechas; publicar en portales de empleo.


---

### REQ-103 · Web de Gamma Club: fotos protagonistas, acordeones y menú por categoría — S

Henry (2026-11-21), al revisar la web en el celular: en Servicios y en Nuestro equipo la foto debe
ser lo principal y la descripción debe abrirse con "Ver más" (acordeón); el Menú mezcla lo que se
vende, y debe separarse por categoría. Escogió "Por categoría" y "Descripción nueva" para los
barberos.

- REQ-103.1 Cuando un servicio tiene foto, la portada DEBE mostrarla como lo principal de la
  tarjeta (al menos el 60 % de su alto, sin texto encima salvo nombre y precio), y el nombre, el
  precio y la duración DEBEN verse sin abrir nada.
- REQ-103.2 Cuando un servicio tiene descripción, su tarjeta DEBE tener un botón "Ver más" (≥ 48 px)
  que abre y cierra la descripción en acordeón, sin JavaScript (`<details>`/`<summary>`), y dice
  "Ver menos" abierto; sin descripción, no hay botón.
- REQ-103.3 El dueño DEBE poder escribir en Barberos una descripción opcional por barbero (máx.
  200 caracteres, se guarda sin espacios sobrantes; vacía = sin descripción).
- REQ-103.4 En "Nuestro equipo" la foto del barbero DEBE ser lo principal de la tarjeta y, si tiene
  descripción, un "Ver más" (≥ 48 px) DEBE abrirla en acordeón como en REQ-103.2. La descripción
  DEBE salir de `get_public_site` solo para barberos activos; nunca su celular ni su PIN.
- REQ-103.5 El Menú DEBE agrupar los productos a la venta por su categoría de la vitrina (REQ-065),
  un subtítulo por categoría en el orden del menú del dueño (el primer producto de cada una),
  con precio; los que no tienen categoría van al final en "Otros". Si solo hay una categoría, no se
  muestra subtítulo.
- REQ-103.6 La portada DEBE seguir viéndose bien desde 360 px sin desborde y con los acordeones
  usables con teclado y lector de pantalla.

- REQ-103.7 La sección de lo que se vende DEBE llamarse "Productos" (no "Algo rico") y, CUANDO hay
  productos activos de cortesía (REQ-038.3), la portada DEBE mostrarlos aparte en "Cortesía ·
  Mientras esperas, te invitamos", sin precio y con su foto; sin cortesías no sale ese bloque.
  (Henry, 2026-11-21, al ver que el menú mostraba productos de barba bajo "Algo rico"; T-324.)

PA-H29-1 Texto del Menú: se deja "Algo rico mientras esperas" como título y la intro cambia a
"Lo que tenemos a la venta. Se paga en caja." (Propuesta.)
PA-H29-2 El horario de lunes a sábado desde las 10:00 a. m. no es código: Henry lo cambia en
"Horario y QR" y la web, la fila y las citas lo toman de ahí. (Propuesta.)

Fuera de alcance del Hito 29: fotos nuevas (se usan las que ya están), descripción del barbero en
otras pantallas (portada `/gamma-club`, reservar), categorías nuevas en la vitrina.

---

### REQ-104 · Símbolo de Gamma Club según el manual de marca v2.0 — S

Henry (2026-11-28) entregó el manual de marca v2.0
(https://claude.ai/artifact/Q8P5yM5xncXiRNzbq4Yk4b): colores y letra iguales a la v1.0, símbolo
nuevo. Pide cambiar "todo" al manual nuevo, "básicamente los íconos".

- REQ-104.1 El símbolo DEBE dibujarse como en la v2.0: dos hojas que se cruzan en el tornillo,
  inclinadas −12°, y un **aro rojo** abajo que cierra la γ; el tornillo y el filo de la hoja de
  encima van del color del fondo. Es el único acento rojo (Rojo Gamma `#E02B3B` sobre claro,
  `#F0394A` sobre navy). Reemplaza el "tornillo rojo" de la v1.0 en REQ-091.7 y REQ-091.9.
- REQ-104.2 Bajo 40 px DEBE ir la versión simplificada de la v2.0 (hojas anchas sin filo, aro
  grueso), con la misma inclinación.
- REQ-104.3 Los íconos de la app instalada, el favicon y el PNG de 256 px para el logo del negocio
  DEBEN ser el ícono en cuadro navy de la v2.0 (esquinas 24/100, símbolo crema, aro `#F0394A`); el
  enmascarable sigue dejando el símbolo en el 80 % central (REQ-091.8).
- REQ-104.4 Los SVG de `docs/marca/logos/` y su README DEBEN quedar en la v2.0 (positivo,
  negativo, monocromos, cuadro navy y simplificado), con el enlace al manual nuevo.

PA-H30-1 El logo subido del negocio (REQ-087.1) es una imagen en la base: Henry sube el PNG nuevo
de 256 px en "Negocio" después del despliegue. (Propuesta.)

Fuera de alcance del Hito 30: colores, tipografía y los íconos de trazo de la app (no cambian en
la v2.0); uniformes, aviso de fachada y tarjeta de membresía impresos.

---

## 6. Requisitos no funcionales

| ID | Requisito | Criterio verificable |
|---|---|---|
| NFR-001 Rendimiento | Pantallas de cliente y barbero rápidas en móvil | LCP < 3 s en 4G simulado (Lighthouse móvil ≥ 80 en rendimiento); acciones del barbero responden < 1 s en condiciones normales |
| NFR-002 Tiempo real | Cambios de fila visibles a todos los interesados | < 3 s entre el cambio en servidor y la actualización en pantalla (prueba E2E con dos navegadores) |
| NFR-003 Disponibilidad | El negocio no para por una caída corta | Lectura de último estado sin conexión (REQ-011.6); sin dependencia de cron para la operación de la fila |
| NFR-004 Seguridad | Aislamiento por negocio y mínima exposición | RLS en el 100 % de tablas con `business_id` (REQ-031.4); tokens de "Mi turno" ≥ 128 bits aleatorios; sin `service_role` en el cliente; rate limiting en "Tomar turno" (máx. 5 por celular/hora, 30 por IP/hora) |
| NFR-005 Privacidad | Ley 1581 | Aviso versionado y aceptación registrada (REQ-002); supresión (REQ-018.6); pantallas públicas sin celulares (REQ-013.2); sin trackers de terceros en páginas públicas; la medición anónima de velocidad de REQ-075.3 no cuenta como tracker si cumple REQ-075.4 (sin cookies, sin identificadores, sin tokens; ADR-043) |
| NFR-006 Localización | Colombia | `es-CO` en toda la UI; COP sin decimales con punto de miles; `America/Bogota` en servidor y cliente; sin textos en inglés visibles (prueba de lint de textos) |
| NFR-007 Usabilidad | Sin capacitación | Prueba de pasillo: un barbero real completa llamar → en servicio → terminado → cobro sin ayuda en el primer intento; flujo del cliente ≤ 4 campos y 1 pantalla (desde el Hito 20, ≤ 4 campos en 3 pasos de un toque, ADR-063) |
| NFR-008 Accesibilidad | Legible al sol y con una mano | Contraste ≥ 4.5:1; botones ≥ 48 px (40 px en escritorio con mouse, ADR-059); tamaño de fuente base ≥ 16 px; funciona con zoom 200 % |
| NFR-009 Calidad | Pruebas trazables | Cada CA referenciado por al menos una prueba; CI bloquea merge si fallan unit, integración o E2E; cobertura de lógica de dominio (posición, tiempo, comisión, cierre) 100 % de ramas |
| NFR-010 Datos | Integridad | Montos `integer`; estados como `enum`; transiciones validadas en base de datos (no solo en UI); migraciones versionadas; seed idempotente |
| NFR-011 Escala MVP | Un negocio pequeño, varios en el futuro | Diseñado para 50 negocios × 200 turnos/día sin cambios de arquitectura; 5.000 clientes por negocio con búsqueda < 1 s |
| NFR-012 Observabilidad | Saber qué pasó | Historial de estados por turno (REQ-007.7); registro de errores del servidor; página `/salud` para verificar que app y base de datos responden |
| NFR-013 Costo | Cabe en planes gratuitos/baratos al inicio | Vercel Hobby/Pro + Supabase Free/Pro; sin servicios adicionales de pago en el MVP |

---

## 7. Casos borde consolidados

| # | Caso | Comportamiento esperado | Cubierto por |
|---|---|---|---|
| CB-01 | Cliente no llega al ser llamado | Barbero marca "No llegó"; cliente notificado; vuelve al final si retoma | REQ-008 |
| CB-02 | Cliente cancela | Desde "Mi turno"; fila se recalcula en vivo | REQ-005 |
| CB-03 | Barbero se ausenta | Pausa con decisión sobre sus clientes; conservan posición | REQ-010 |
| CB-04 | Cliente repetido en la fila | Mismo celular con turno activo → no se duplica, se muestra el existente | REQ-003.5 |
| CB-05 | Pérdida de conexión | Franja, reintento, recarga completa, acciones idempotentes | REQ-011 |
| CB-06 | Dos barberos llaman al mismo turno | Solo uno lo obtiene; el otro recibe el siguiente | REQ-007.2 |
| CB-07 | Barbero preferido en pausa o ausente | Cliente lo ve como no disponible; si ya estaba en fila, pasa a "el que esté libre" o espera | REQ-010.2, REQ-016.4 |
| CB-08 | Turnos que quedan al cerrar | Cancelados por cierre, cliente avisado | REQ-014 |
| CB-09 | Cliente llega a la hora de cierre | Advertencia antes de confirmar | REQ-017.3 |
| CB-10 | Celular inválido o con formato raro | Normalización y mensaje claro | REQ-003.2 |
| CB-11 | Cliente sin celular en el local | Dueño lo agrega manualmente sin ficha | REQ-012.3 |
| CB-12 | Cambio de precio con ventas previas | Ventas conservan precio histórico | REQ-015.3 |
| CB-13 | Terminado sin cobro | Marcado "Cobro pendiente" | REQ-023.6 |
| CB-14 | Venta equivocada | Anulación con motivo, no edición | REQ-026 |
| CB-15 | Caja cerrada y aparece una venta | Bloqueo; reapertura con motivo | REQ-027.3 |
| CB-16 | Premio de fidelidad y comisión | Comisión sobre precio de lista; negocio asume el premio | REQ-025.4 |
| CB-17 | Cliente pide borrar sus datos | Anonimización conservando montos | REQ-018.6 |
| CB-18 | Nueva versión del aviso de privacidad | Re-aceptación en el siguiente turno | REQ-002.5 |
| CB-19 | Servicio desactivado con turnos activos | Turnos existentes lo conservan | REQ-015.2 |
| CB-20 | Barbero desactivado con turnos asignados | Turnos pasan a "el que esté libre"; sesión cerrada | REQ-016.3 + REQ-010.2 (regla b) |
| CB-21 | Doble envío de "Tomar turno" por respuesta perdida | Regla de turno activo único por celular | REQ-011.5 |
| CB-22 | Dueño que también corta pelo | Ambos roles en una cuenta | REQ-012.5 |

---

## 8. Fuera de alcance del MVP

Explícitamente **no** se construye en el MVP (el modelo de datos sí debe dejarlo posible):

- ~~Reservas con hora fija (citas).~~ Sale de esta lista: Hito 8, REQ-049 (ADR-033).
- ~~Planes familiares por suscripción.~~ Sale de esta lista: Hito 7, REQ-044 (ADR-030).
- Referidos. La ficha de cliente admitirá `referred_by`.
- ~~WhatsApp Cloud API (envío automático).~~ Sale de esta lista: Hito 6, REQ-040 (ADR-027).
- Varios negocios por dueño en la interfaz. La tabla de membresías ya lo permite (REQ-031.3).
- ~~Control de inventario de productos.~~ Sale de esta lista: Hito 13, REQ-070 (ADR-039).
- Pagos en línea, facturación electrónica DIAN, integración con Nequi/bancos.
- Propinas `[PA-23]`.
- Notificaciones push del navegador (el aviso es por WhatsApp).
- Varios idiomas.
- Aplicación nativa iOS/Android.
- Reportes avanzados o exportación a Excel (se evalúa después del Hito 3).

---

## 9. Preguntas abiertas

Necesito tu respuesta para cerrar estos puntos. Donde propongo un valor por defecto, es solo para
no bloquear la lectura; no es decisión tomada.

| ID | Pregunta | Afecta | Valor por defecto propuesto |
|---|---|---|---|
| PA-01 | ¿Cómo entran dueño y barberos? (a) correo + contraseña, (b) enlace mágico al correo, (c) celular + PIN de 4–6 dígitos. Muchos barberos no usan correo; un PIN es lo más simple pero menos seguro. | REQ-030 | (a) para el dueño; barbero con celular + PIN si Supabase Auth lo permite sin SMS de pago, si no, (a) para ambos |
| PA-02 | ¿Nombre público del negocio, slug de la URL y dominio? (ej. `turnos.app/la-barberia`). ¿Tienes dominio? | REQ-001 | `turnos-os.vercel.app/<slug>` temporal |
| PA-03 | ¿El cliente puede pedir más de un servicio al tomar turno (corte + barba)? Afecta el tiempo estimado. | REQ-003.6 | Un solo servicio; "corte + barba" se crea como servicio combinado |
| PA-04 | ¿El barbero puede llamar a alguien que no sea el primero de su lista (saltar)? ¿Y el dueño reordenar la fila? | REQ-007.8, REQ-012.2 | Barbero: solo el primero; dueño: sí puede reordenar y saltar |
| PA-05 | Tiempo de gracia tras llamar antes de habilitar "No llegó", y qué pasa con el cliente que llega tarde: ¿vuelve al final, o se le da una segunda oportunidad después del siguiente? | REQ-008 | 5 min; vuelve al final |
| PA-06 | Cuando un barbero está en pausa o no vino hoy, ¿se oculta del formulario del cliente o se muestra como "no disponible"? | REQ-003.1, REQ-010.1, REQ-016.4 | Se muestra deshabilitado con etiqueta "No está hoy" / "En pausa" |
| PA-07 | ¿Hay clientes de mostrador que no quieren dar celular? ¿Debe el barbero (no solo el dueño) poder agregarlos a la fila y cobrarles? | REQ-012.3, REQ-023.4 | Sí, dueño y barbero pueden agregar "Cliente sin registro" |
| PA-08 | Pantalla del televisor: ¿la quieres en el MVP o se deja para después? ¿Qué debe mostrar: solo nombres o también tiempos? | REQ-013 | Incluida como deseable (D) al final del Hito 1 |
| PA-09 | ¿La duración de un servicio es igual para todos los barberos, o cada barbero tiene su propio tiempo? | REQ-015.4, REQ-004.5 | Igual para todos; el modelo deja campo de ajuste por barbero para después |
| PA-10 | ¿El barbero puede ver el historial completo de un cliente (incluido lo que le hicieron otros barberos y cuánto pagó), o solo lo suyo? | REQ-018.4 | Ve historial de servicios pero no montos de otros barberos |
| PA-11 | Fidelidad: ¿qué cuenta como visita (cualquier servicio, o solo cortes)? ¿El premio es "corte gratis" exactamente, o un valor? ¿Aplica a niños y adultos por igual? | REQ-019 | Todos los servicios suman; premio = un corte sencillo gratis |
| PA-12 | Recordatorios: ¿cuántos días esperar antes de volver a mostrar a un cliente ya recordado? | REQ-020.4 | 7 días |
| PA-13 | ¿Los barberos pueden dar descuentos al cobrar, o solo el dueño? ¿Hay precios distintos para niños? | REQ-023.2 | Barbero: sin descuento salvo premio; precios de niños = servicios aparte |
| PA-14 | ¿Es común que un cliente pague parte en efectivo y parte en Nequi? | REQ-023.5 | Deseable, no imprescindible |
| PA-15 | ¿Quién maneja la plata? Si el cliente paga en Nequi o transferencia, ¿paga a la cuenta del negocio o a la del barbero? Esto cambia el cierre: hay que saber cuánto le debe el negocio al barbero o el barbero al negocio. | REQ-023.7, REQ-027 | Todo entra a la cuenta/caja del negocio; el negocio liquida la comisión al barbero |
| PA-16 | ¿Necesitas control de inventario de helados y bebidas (cuántos quedan)? | REQ-024.1 | No en el MVP. Resuelta: Hito 13, REQ-070…074 (ADR-039) |
| PA-17 | ¿Las ventas de productos dejan algo al barbero que las vende? | REQ-024.3, REQ-067 | ~~No~~ Sí desde el Hito 12 (ADR-038): los productos marcados dejan el % de productos del negocio (10 % por defecto) al barbero de la venta |
| PA-18 | Comisión: el porcentaje configurado, ¿es lo que se lleva el barbero o lo que deja al negocio? ¿Hay valores típicos (50/50, 60/40)? ¿Se calcula sobre el precio antes o después de descuento? | REQ-025.1 | Es la parte del barbero; sobre el precio después de descuento |
| PA-19 | Cuando el corte es gratis por fidelidad, ¿el barbero igual recibe su comisión (la asume el negocio) o también lo regala? | REQ-025.4 | El negocio la asume |
| PA-20 | ¿Se puede corregir algo después de cerrar la caja? ¿Quién puede reabrir? | REQ-026.2, REQ-027.3 | Solo el dueño, con motivo, queda registrado |
| PA-21 | ¿La semana del negocio va de lunes a domingo? ¿Qué día cierran? | REQ-028.1, REQ-017 | Lunes a domingo |
| PA-22 | ¿El nombre de la app instalada en el celular del cliente es "TurnOS" o el nombre de la barbería? | REQ-032.1 | Nombre de la barbería (marca blanca) |
| PA-23 | ¿Hay propinas y deben registrarse? | Fuera de alcance | No en el MVP |
| PA-24 | Trato al cliente en los textos: ¿"tú" o "usted"? | Toda la UI | "Tú" (más corto); el mensaje de WhatsApp sí puede ser más formal |
| PA-25 | ¿Tienes ya el texto de la política de tratamiento de datos, o lo redactamos como plantilla para que lo revise un abogado? | REQ-002 | Plantilla base, marcada "revisar con abogado" |
| PA-26 | ¿Los 5 barberos trabajan todos los días o rotan? ¿Horario típico (ej. 9 a. m. – 8 p. m.)? Sirve para el seed y la ocupación. | REQ-016.4, REQ-028.2, REQ-034 | 9:00–20:00 lunes a sábado, domingo 10:00–16:00 |
| PA-27 | ¿Cuántos negocios esperas tener en TurnOS en el primer año? Define cuánta inversión en el onboarding de dueños (REQ-030.1). | REQ-030 | 1–5; onboarding mínimo |
