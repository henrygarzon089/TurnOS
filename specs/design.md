# TurnOS — Diseño técnico

> Estado: **APROBADO v1.0** (Henry, 2026-10-23)
> Fecha: 2026-10-23
> Depende de: `constitution.md` v1.0, `requirements.md` v1.0, `decisions.md` ADR-001…ADR-015
> Cada sección indica los REQ que cubre. Si algo aquí contradice un REQ, gana el REQ y se corrige
> este documento de forma explícita (P7).

## Índice

1. Arquitectura general y flujo de datos
2. Modelo de datos (tablas, índices, RLS)
3. Máquina de estados del turno
4. Algoritmo de posición y tiempo estimado
5. Comisiones y cierre de caja (con ejemplos)
6. Rutas, server actions, funciones SQL y Realtime
7. Pantallas por rol
8. Estrategia de pruebas
9. Estructura del repositorio
10. Cobertura REQ → sección
11. Hito 5 — Experiencia del cliente
12. Hito 6 — Aviso automático por WhatsApp
13. Hito 7 — Membresía familiar
14. Hito 8 — Citas a hora fija
15. Hito 9 — Tarjetas de regalo (§14 es del Hito 8)
17. Hito 12 — Punto de venta de productos con comisión (§16 es del Hito 11)
18. Hito 13 — Inventario de insumos y vitrina (§16 y §17 son de los Hitos 11 y 12)

---

## 1. Arquitectura general y flujo de datos

Cubre: NFR-001, NFR-003, NFR-004, NFR-011, NFR-013, ADR-001, ADR-008, ADR-009.

```mermaid
flowchart LR
  subgraph Clientes["Navegadores (PWA)"]
    C[Cliente<br/>sin sesión]
    B[Barbero<br/>sesión Auth]
    O[Dueño<br/>sesión Auth]
    TV[Pantalla TV<br/>sin sesión]
  end

  subgraph Vercel["Vercel · Next.js App Router"]
    RSC[Server Components<br/>y Server Actions]
    MW[Middleware<br/>sesión + rol]
  end

  subgraph Supabase
    PG[(Postgres<br/>RLS · funciones · triggers)]
    AUTH[Auth]
    RT[Realtime<br/>Broadcast]
    CRON[pg_cron]
  end

  WA[WhatsApp<br/>wa.me]

  C -- "HTTPS (acciones con token)" --> RSC
  TV -- "HTTPS (clave de pantalla)" --> RSC
  B -- "HTTPS" --> MW --> RSC
  O -- "HTTPS" --> MW
  RSC -- "service_role (solo rutas públicas)<br/>o JWT del usuario" --> PG
  B -. "JWT" .-> AUTH
  O -. "JWT" .-> AUTH
  PG -- "trigger → broadcast queue:&lt;business_id&gt;" --> RT
  RT -- "queue_changed" --> C
  RT -- "queue_changed" --> B
  RT -- "queue_changed" --> O
  RT -- "queue_changed" --> TV
  CRON -- "close_expired_queues() cada 15 min" --> PG
  B -- "abre enlace prellenado" --> WA
  O -- "abre enlace prellenado" --> WA
```

Principios de la arquitectura:

- **Dos caminos de acceso a datos.** El personal (dueño, barbero) consulta Postgres con su JWT y
  las políticas RLS deciden qué ve. Los anónimos (cliente, pantalla) nunca tocan Postgres
  directamente: pasan por server actions que usan `service_role` en el servidor, validan la
  entrada y llaman funciones SQL que encapsulan las reglas (ADR-009).
- **Lectura por relectura.** Realtime solo transporta una señal `queue_changed` por negocio; cada
  pantalla recarga su vista completa (ADR-008). Así la reconexión y los eventos perdidos se
  resuelven con el mismo código (REQ-011.2).
  Con el celular bloqueado o la pestaña en segundo plano el navegador congela el socket y el
  reloj; por eso `subscribeToQueue` también relee en `visibilitychange` (solo al quedar `visible`)
  y en `pageshow` (restaurada desde la caché del navegador), por la misma espera de 300 ms que
  `queue_changed`: varios avisos juntos dan una sola relectura (REQ-011.7).
- **Reglas en la base de datos.** Transiciones de estado, unicidad de turno activo por celular,
  cálculo de comisión y cierre de caja son funciones SQL con pruebas (ADR-011).
- **Lógica pura en TypeScript** para lo que se calcula al vuelo y se muestra: posición, tiempo
  estimado, formato de COP, normalización de celular. Vive en `src/lib/domain/` sin dependencias
  de framework para probarse con Vitest (ADR-013).

Flujo típico "tomar turno → atender":

```mermaid
sequenceDiagram
  participant C as Cliente
  participant S as Server Action
  participant DB as Postgres
  participant RT as Realtime
  participant B as Barbero

  C->>S: joinQueue(slug, nombre, celular, servicio, barbero?)
  S->>S: validar (Zod), normalizar celular, rate limit
  S->>DB: select join_queue(...)
  DB-->>S: ticket {id, public_token} (o el activo existente)
  DB->>RT: broadcast queue:<business_id> {queue_changed}
  S-->>C: redirect /t/<token>
  RT-->>B: queue_changed → recarga "Mi fila"
  B->>S: callNext()
  S->>DB: select call_next(barber_id)
  DB->>RT: queue_changed
  RT-->>C: recarga "Mi turno" → "¡Es tu turno!"
```

---

## 2. Modelo de datos

Cubre: REQ-003, REQ-007.7, REQ-012, REQ-015, REQ-016, REQ-017, REQ-018, REQ-019, REQ-020,
REQ-023…REQ-027, REQ-030, REQ-031, REQ-033, REQ-034, NFR-004, NFR-005, NFR-010, §8 (fuera de
alcance soportado).

Convenciones: nombres en inglés, `snake_case`; `id uuid default gen_random_uuid()`; `created_at
timestamptz default now()`; todas las tablas de negocio tienen `business_id uuid not null
references businesses(id)`; montos `integer` en COP; estados como `enum` de Postgres; fechas de
negocio (`business_day`) como `date` calculada en `America/Bogota`.

### 2.1 Diagrama entidad-relación

```mermaid
erDiagram
  businesses ||--o{ business_hours : tiene
  businesses ||--o{ memberships : tiene
  businesses ||--o{ barbers : tiene
  businesses ||--o{ services : ofrece
  businesses ||--o{ products : vende
  businesses ||--o{ customers : atiende
  businesses ||--o{ tickets : fila
  businesses ||--o{ sales : caja
  businesses ||--o{ cash_closures : cierra
  businesses ||--|| loyalty_programs : configura
  businesses ||--o{ message_templates : plantillas
  businesses ||--o{ privacy_policy_versions : aviso
  barbers ||--o{ tickets : atiende
  barbers ||--o{ barber_status_events : historial
  barbers ||--o{ commission_changes : historial
  barbers ||--o{ invitations : invita
  customers ||--o{ tickets : toma
  customers ||--o{ loyalty_cards : acumula
  customers ||--o{ reminders : recibe
  services ||--o{ tickets : para
  tickets ||--o{ ticket_events : historial
  tickets ||--o| sales : genera
  sales ||--|{ sale_items : lineas
  sales ||--|{ sale_payments : pagos
  loyalty_cards ||--o{ loyalty_stamps : sellos
  loyalty_stamps }o--|| tickets : por
```

### 2.2 Tablas

**`businesses`** — el tenant.

| Columna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| name | text | nombre público |
| slug | text unique | URL pública `/<slug>`; `[a-z0-9-]{3,40}` |
| address | text | |
| timezone | text default 'America/Bogota' | |
| chairs_count | int default 5 | REQ-016.2 |
| default_commission_pct | int default 50 | 0–100, check |
| grace_minutes | int default 5 | REQ-008.1 |
| inactive_days | int default 21 | REQ-020.1 |
| reminder_cooldown_days | int default 7 | REQ-020.4 |
| queue_override | enum('auto','open','closed') default 'auto' | REQ-012.4, REQ-017.2 |
| queue_override_day | date null | el override vale solo ese día |
| screen_key | text | clave de la pantalla TV, 16 chars aleatorios (REQ-013.1) |
| pwa_name | text null | nombre de la app instalada (PA-22); null → `name` |
| created_at | timestamptz | |

**`business_hours`** (business_id, weekday 0–6, opens_at time, closes_at time, is_closed bool).
PK (business_id, weekday). REQ-017.1.

**`memberships`** (user_id uuid → auth.users, business_id, role enum('owner','barber'),
barber_id uuid null → barbers, created_at). PK (user_id, business_id). Un dueño que atiende tiene
`role='owner'` y `barber_id` no nulo (REQ-012.5). Soporta varios negocios por usuario
(REQ-031.3).

**`barbers`**

| Columna | Tipo | Notas |
|---|---|---|
| id, business_id | | |
| user_id | uuid null | null hasta aceptar la invitación |
| display_name | text | |
| phone_e164 | text | |
| commission_pct | int | 0–100 (REQ-025.1) |
| is_active | bool default true | REQ-016.3 |
| status | enum('available','busy','paused','off') default 'off' | `off` = no está hoy |
| present_day | date null | día en que se marcó presente (REQ-016.4); `status='off'` si ≠ hoy |
| sort_order | int | |
| duration_factor | numeric null | reservado (PA-09), no usado en el MVP |

**`invitations`** (id, business_id, barber_id, token text unique, expires_at, accepted_at null).
REQ-030.2.

**`services`** (id, business_id, name, duration_min int check (>0 and %5=0), price int check
(≥0), is_active bool, counts_for_loyalty bool default true, sort_order). REQ-015.

**`barber_services`** (business_id, barber_id, service_id, primary key (barber_id, service_id);
FK compuestas con `business_id` para que barbero y servicio sean del mismo negocio). REQ-035,
ADR-023. Qué servicios hace cada barbero. La migración llena todas las combinaciones existentes
(REQ-035.4); triggers `after insert` en `barbers` y en `services` agregan la fila con todos los
servicios activos / barberos activos (REQ-035.1–35.2: "todos marcados"), y las pantallas guardan
después la selección con `set_barber_services(barber_id, service_ids[])` /
`set_service_barbers(service_id, barber_ids[])`, que reemplazan el conjunto y fallan con
`NO_SERVICES` si un barbero activo queda sin ninguno (REQ-035.3). Helper
`barber_does_service(barber_id, service_id) returns bool` (stable).

**`products`** (id, business_id, name, price int, is_active bool, sort_order). REQ-024.1.

**`customers`**

| Columna | Tipo | Notas |
|---|---|---|
| id, business_id | | |
| phone_e164 | text | unique (business_id, phone_e164) |
| name | text | |
| preferred_barber_id | uuid null | REQ-018.1 (recalculado por trigger, editable) |
| first_visit_at, last_visit_at | timestamptz null | solo turnos `done` |
| visits_count | int default 0 | solo turnos `done` |
| notes | text null | |
| privacy_accepted_at | timestamptz null | REQ-002.3 |
| privacy_version | int null | REQ-002.3 |
| do_not_contact | bool default false | REQ-020.5 |
| referred_by | uuid null | reservado (referidos) |
| anonymized_at | timestamptz null | REQ-018.6: name='Cliente eliminado', phone_e164='deleted:<uuid>' |

**`privacy_policy_versions`** (id, business_id, version int, body text, published_at).
Unique (business_id, version). REQ-002.5.

**`tickets`** — el turno.

| Columna | Tipo | Notas |
|---|---|---|
| id, business_id | | |
| business_day | date | día de negocio en Bogotá |
| sequence | bigint | número correlativo por negocio y día (trigger) |
| queue_order | bigint | = sequence × 1000 al crear; reordenable (ADR-012) |
| display_number | int | número visible "Turno 14" = sequence |
| customer_id | uuid null | null para "cliente sin registro" (REQ-012.3) |
| customer_name | text | copia al momento de crear |
| customer_phone_e164 | text null | copia; null sin registro |
| service_id | uuid | |
| service_name, service_duration_min, service_price | text, int, int | copia (REQ-015.3) |
| preferred_barber_id | uuid null | null = "el que esté libre" |
| assigned_barber_id | uuid null | se fija al llamar |
| status | enum('waiting','called','in_service','done','cancelled','no_show') | §3 |
| public_token | text unique | 22 chars base64url (128 bits) |
| created_at, called_at, started_at, finished_at | timestamptz | |
| cancel_reason | enum('customer','business','closing','barber_removed') null | |
| notified_at, notified_by | timestamptz null, uuid null | REQ-009.3 |
| payment_status | enum('n/a','pending','paid','unpaid') default 'n/a' | REQ-023.6; `pending` al pasar a done |
| scheduled_at | timestamptz null | hora de la cita si el turno viene de una cita llegada a tiempo (§14, ADR-033) |
| source | enum('qr','link','manual') | |

Índices: `(business_id, business_day, status)`, `(business_id, status, queue_order)`,
`(public_token)`, unique parcial **`(business_id, customer_phone_e164) where status in
('waiting','called','in_service') and customer_phone_e164 is not null`** (REQ-003.5, CB-04,
CB-21).

**`ticket_events`** (id, business_id, ticket_id, from_status null, to_status, actor_type
enum('customer','barber','owner','system'), actor_user_id null, reason text null, at). Índice
(ticket_id, at). REQ-007.7, NFR-012.

**`barber_status_events`** (id, business_id, barber_id, status, at). Fuente de los minutos en
servicio para ocupación (REQ-028.2).

**`loyalty_programs`** (business_id PK, enabled bool, visits_required int default 10,
reward_type enum('free_service','discount'), reward_service_id uuid null, reward_amount int null).
REQ-019.1. Qué servicios suman: `services.counts_for_loyalty`.

**`loyalty_cards`** (id, business_id, customer_id, stamps int default 0, status
enum('active','completed','redeemed'), completed_at, redeemed_at, redeemed_sale_id null). Índice
único parcial: un `active` o `completed` por cliente. REQ-019.2–19.6.

**`loyalty_stamps`** (id, business_id, card_id, ticket_id unique, at). Un sello por turno.

**`sales`**

| Columna | Tipo | Notas |
|---|---|---|
| id, business_id | | |
| business_day | date | |
| ticket_id | uuid null unique | REQ-023.4: null para venta sin turno |
| barber_id | uuid null | null en venta solo de productos |
| customer_id | uuid null | |
| services_total | int | suma de líneas de servicio después de descuento |
| products_total | int | |
| discount_total | int | incluye el premio de fidelidad |
| total | int | services_total + products_total |
| commission_pct | int | copia del barbero en ese momento |
| commission_base | int | ver §5 (precio de lista cuando hay premio, REQ-025.4) |
| commission_amount | int | |
| business_amount | int | commission_base − commission_amount |
| loyalty_card_id | uuid null | si se aplicó premio |
| status | enum('active','voided') | REQ-026 |
| voided_reason, voided_by, voided_at | | |
| created_by | uuid | |
| created_at | timestamptz | |

**`sale_items`** (id, business_id, sale_id, kind enum('service','product'), ref_id uuid, name,
qty int, unit_price int, discount int default 0, line_total int, is_reward bool default false).

**`sale_payments`** (id, business_id, sale_id, method enum('cash','nequi','transfer','card'),
amount int). Suma de `amount` = `sales.total` (check por trigger). El MVP escribe una fila; el
modelo ya soporta pago dividido (REQ-023.5).

**`cash_closures`** (id, business_id, business_day, totals jsonb, cash_expected int, cash_counted
int, difference int, closed_by, closed_at, status enum('active','voided'), reopen_reason null,
voided_at null). Índice único parcial (business_id, business_day) where status='active'.
REQ-027. `totals` guarda la foto completa (por medio de pago, por barbero, servicios/productos).

**`commission_changes`** (id, business_id, barber_id, old_pct, new_pct, changed_by, at).
REQ-025.3.

**`message_templates`** (business_id, key enum('notify_2_turns','reminder_inactive','share_queue'),
body text). PK (business_id, key). REQ-033.

**`reminders`** (id, business_id, customer_id, kind enum('inactive'), sent_by, sent_at).
REQ-020.4.

**`rate_limits`** (key text, window_start timestamptz, count int). PK (key, window_start). Sin
`business_id`: es infraestructura. ADR-009.

### 2.3 Funciones auxiliares de seguridad

```sql
-- Negocios a los que pertenece el usuario autenticado
create function auth_business_ids() returns setof uuid language sql stable security definer as $$
  select business_id from memberships where user_id = auth.uid()
$$;
create function is_owner_of(b uuid) returns boolean ...   -- role = 'owner'
create function my_barber_id(b uuid) returns uuid ...     -- memberships.barber_id
```

### 2.4 Políticas RLS por tabla y rol

RLS **activado y forzado** en todas las tablas excepto `rate_limits` (solo `service_role`). La
clave `anon` **no tiene ninguna política**: las páginas públicas pasan por server actions con
`service_role` (ADR-009). `service_role` salta RLS; por eso sus funciones de entrada
(`join_queue`, `get_ticket_by_token`, `get_public_queue`, `get_screen_queue`) reciben el
identificador público y devuelven solo columnas seguras.

| Tabla | Dueño (owner) | Barbero (barber) | Notas |
|---|---|---|---|
| businesses | select, update (sus negocios) | select | insert vía función `create_business()` que también crea la membresía |
| business_hours | all | select | |
| memberships | select (de sus negocios); insert/delete solo por función `accept_invitation` / `remove_barber` | select propia | |
| barbers | all | select todos del negocio; update **solo** `status` de su propia fila (trigger valida que no cambie otra columna) | REQ-010 |
| invitations | all | — | aceptación vía función con `service_role` |
| services, products | all | select | REQ-015, REQ-024 |
| barber_services | all (cambios vía `set_barber_services` / `set_service_barbers`) | select | REQ-035 |
| customers | all | select de su negocio; update `notes` y `preferred_barber_id` | REQ-018.4: la ficha es visible, los montos se filtran en `sales` |
| privacy_policy_versions | all | select | |
| tickets | select/update de su negocio; insert vía `add_manual_ticket`; nunca delete | select de su negocio; cambios de estado **solo** vía `transition_ticket` / `call_next` (no update directo) | Las funciones son `security definer` y validan `my_barber_id` |
| ticket_events | select | select | insert solo por funciones |
| barber_status_events | select | select propias | insert por trigger |
| loyalty_programs | all | select | |
| loyalty_cards, loyalty_stamps | select, update (canje manual REQ-019.5) | select | inserts por trigger/función |
| sales, sale_items, sale_payments | select, insert (vía `register_sale`), update solo `status` (anular, vía `void_sale`) | select **where barber_id = my_barber_id()**; insert vía `register_sale` solo con su `barber_id` | REQ-029.1, REQ-023.7 |
| cash_closures | all (vía funciones `close_cash_day`, `reopen_cash_day`) | — | REQ-027 |
| commission_changes | select; insert por trigger | select propias | |
| message_templates | all | select | |
| reminders | all | — | |

Prueba obligatoria (REQ-031.4): con el JWT de un barbero del negocio A, `select`/`insert`/
`update` sobre `tickets`, `customers`, `sales` del negocio B devuelve 0 filas / error.

### 2.5 Triggers

| Trigger | Tabla | Hace |
|---|---|---|
| `tickets_before_insert` | tickets | asigna `business_day`, `sequence`, `queue_order`, `display_number`, `public_token`, copia precio/duración del servicio |
| `tickets_after_change` | tickets | `realtime.send()` a `queue:<business_id>` con `{type:'queue_changed'}` (ADR-008); si `status→done`: actualiza `customers` (visits, last_visit, preferred) y agrega sello de fidelidad si aplica; `payment_status='pending'` |
| `barbers_after_status_change` | barbers | inserta `barber_status_events`; broadcast `queue_changed` |
| `barbers_commission_change` | barbers | inserta `commission_changes` cuando cambia `commission_pct` |
| `sale_payments_check` | sale_payments | al confirmar venta, suma = total |
| `sales_block_closed_day` | sales | impide insertar/anular en un día con cierre `active` (REQ-027.3, REQ-026.2) |

### 2.6 Ficha de cliente: fusión y alcance del barbero (ADR-016)

**`merge_customers(keep_id, merge_id)`** (solo dueño; REQ-018.5). `keep` es la ficha cuyo nombre
y celular quedan (el dueño la elige; la UI preselecciona la de visita más reciente):

1. Valida: mismo negocio, distintas, ninguna anonimizada; si las dos tienen tarjeta `completed`
   → error `BOTH_REWARDS_PENDING` (P0004).
2. `tickets`, `reminders`, `sales` y `loyalty_cards` `redeemed` de `merge` pasan a `keep`. Las
   ventas cambian solo de `customer_id` (también anuladas o de un día cerrado: el cierre no depende
   del cliente) con un permiso acotado de `sales_guard`: `turnos.internal = '1'`, `customer_id`
   nuevo no nulo y el resto de la fila igual; cualquier otro cambio sigue siendo `SALE_IMMUTABLE`
   (ADR-005). Corrección de 2026-11-04 (`0055_merge_customers_sales.sql`): antes el `delete` de la
   ficha disparaba `on delete set null` en `sales.customer_id`, `sales_guard` lo rechazaba y no se
   podía fusionar a nadie con ventas.
3. Tarjetas abiertas (`active`/`completed`): si solo una existe, pasa a `keep`. Si existen dos, la
   destino es la `completed` (si hay) o la de `keep`; los `loyalty_stamps` de la otra se mueven a
   la destino, `stamps` = suma, se borra la otra; si el programa está activo y
   `stamps ≥ visits_required`, la destino pasa a `completed` (`completed_at = now()`).
4. `keep`: `visits_count` = suma; `first_visit_at` = mín; `last_visit_at` = máx; `notes` =
   unión (`keep` primero); `privacy_version`/`privacy_accepted_at` = los de versión más alta;
   `do_not_contact` = OR; `preferred_barber_id` recalculado con los últimos 5 turnos `done` de la
   ficha unida (salvo `preferred_barber_manual`).
5. Se borra `merge`. Los turnos conservan `customer_name`/`customer_phone_e164` congelados.

Ejemplo: `keep` 3 sellos, `merge` 8 sellos, programa de 10 → una tarjeta con 11 sellos,
`completed` (premio disponible); al canjear se abre una tarjeta nueva en 0.

**`barber_customers(q)`** (barbero; REQ-018.4): clientes con turno activo hoy que eligieron a su
silla o a "el que esté libre", más los que tienen algún turno con `assigned_barber_id` = su
silla; filtro opcional `q` igual que `search_customers`. Devuelve `id, name, phone_last4,
last_visit_at, visits_count, in_queue_today`. `getCustomer` usa la misma regla para decidir si
el barbero puede abrir una ficha.

**Historial** (REQ-018.2): por turno, fecha (`business_day`), servicio, barbero asignado, estado
(`done` → "Terminado", `no_show` → "No llegó", `cancelled` → "Cancelado"; los activos →
"En la fila"), valor = `service_price` solo si `done` (hasta T-043, luego el cobrado en
`sales`) y medio de pago (desde H3). Al barbero se le oculta el valor de turnos que no atendió
él (PA-10). La regla vive en `toHistoryRows` (`src/lib/domain/customer-history.ts`).

---

## 3. Máquina de estados del turno

Cubre: REQ-005, REQ-007, REQ-008, REQ-010, REQ-011.4, REQ-012.2, REQ-014, REQ-016.3, ADR-011.

```mermaid
stateDiagram-v2
  [*] --> waiting : join_queue / add_manual_ticket
  waiting --> called : call_next (barbero) · call_ticket (dueño)
  waiting --> cancelled : cancel (cliente, dueño, cierre, barbero desactivado sin "cualquiera")
  called --> in_service : start_service (barbero/dueño)
  called --> no_show : mark_no_show (barbero/dueño)
  called --> cancelled : cancel (cliente, dueño)
  called --> waiting : uncall (dueño: devolver a la fila)
  in_service --> done : finish (barbero/dueño)
  in_service --> cancelled : cancel (dueño, con motivo)
  done --> [*]
  cancelled --> [*]
  no_show --> [*]
```

Tabla de transiciones (la única fuente; `transition_ticket` la consulta):

| De → A | Actor permitido | Efectos |
|---|---|---|
| waiting → called | barbero (solo el primero de su lista, vía `call_next`), dueño (cualquiera, vía `call_ticket`) | `assigned_barber_id`, `called_at`; barbero sigue `available` hasta iniciar |
| called → in_service | barbero asignado, dueño | `started_at`; barbero → `busy` |
| called → no_show | barbero asignado, dueño | barbero → `available`; evento |
| called → waiting | dueño | limpia `assigned_barber_id`, `called_at`; conserva `queue_order` |
| called → cancelled | cliente (token), dueño | barbero → `available` |
| waiting → cancelled | cliente (token), dueño, sistema (cierre) | motivo obligatorio |
| in_service → done | barbero asignado, dueño | `finished_at`; barbero → `available`; `payment_status='pending'`; trigger de cliente/fidelidad |
| in_service → cancelled | dueño | barbero → `available`; motivo |

Reglas adicionales que `transition_ticket` aplica:

- **Idempotencia** (REQ-011.4): si el turno ya está en `to_status` y la petición trae el mismo
  `actor`, devuelve el turno sin error y sin evento nuevo.
- **Un turno a la vez por barbero** (REQ-007.5): `call_next` falla con `BARBER_BUSY` si el
  barbero tiene un turno `called` o `in_service`.
- **Carrera** (REQ-007.2): `call_next` hace `select … from tickets where status='waiting' and
  (preferred_barber_id = $barber or (preferred_barber_id is null and
  barber_does_service($barber, service_id))) order by queue_order for update skip locked limit 1`.
  Dos barberos simultáneos obtienen turnos distintos. El filtro por servicio es REQ-035.9; un
  turno con `preferred_barber_id = $barber` entra aunque el barbero ya no haga el servicio
  (REQ-035.12).
- **Servicio por barbero** (REQ-035.8, REQ-035.11): `join_queue`, `add_manual_ticket`,
  `transition_ticket` (llamar con un barbero, reasignar) y `reorder`/reasignar fallan con
  `BARBER_CANT_DO_SERVICE` si el barbero elegido no hace el servicio; `join_queue` falla con
  `NO_BARBER_FOR_SERVICE` si hay barberos presentes y ninguno lo hace (REQ-035.7; con nadie
  presente no aplica). `register_sale` no
  valida esto (REQ-035.13).
- **Pausa** (REQ-010): `set_barber_status(paused, reassign boolean)`: falla con `BARBER_BUSY` si
  tiene turno `called`/`in_service`; si `reassign=true`, pone `preferred_barber_id=null` a sus
  `waiting` conservando `queue_order` y escribe un evento `reassigned` por turno.
- **Barbero desactivado** (REQ-016.3, CB-20): igual que pausa con `reassign=true`, más
  `status='off'`, `is_active=false`, y revocación de la sesión (borrar membresía).
- **Cierre** (REQ-014): `close_expired_queues()` cancela `waiting` y `called` con
  `cancel_reason='closing'` para negocios cuyo `closes_at + 60 min` (hoy, Bogotá) ya pasó o cuyo
  `queue_override='closed'` para hoy. También lo invoca "Cerrar fila por hoy". Con
  `queue_override='open'` para hoy (REQ-017.2) no cancela por horario; los turnos de días
  anteriores se cancelan siempre (REQ-014.2). Migración 0029.

Estado del barbero (`barbers.status`):

```mermaid
stateDiagram-v2
  [*] --> off
  off --> available : marcar presente hoy (dueño o barbero)
  available --> busy : start_service
  busy --> available : finish / cancel
  available --> paused : pausar
  paused --> available : volver
  available --> off : terminar jornada / desactivar
  paused --> off : terminar jornada / desactivar
```

---

## 4. Algoritmo de posición y tiempo estimado

Cubre: REQ-004.1, REQ-004.5, REQ-006.1, REQ-009.1, REQ-010.1, REQ-017.3, ADR-012, ADR-013.

Función pura `estimateQueue(input): Estimate[]` en `src/lib/domain/queue-estimate.ts`.

**Entrada**

```ts
type BarberState = { id: string; status: 'available'|'busy'|'paused'|'off';
                     busyUntil?: Date /* started_at + duration, o called_at + duration */ };
type WaitingTicket = { id: string; queueOrder: number; durationMin: number;
                       preferredBarberId: string | null;
                       capableBarberIds: string[] /* REQ-035: quienes hacen su servicio */ };
type Input = { now: Date; barbers: BarberState[]; waiting: WaitingTicket[] /* status waiting, ordenado por queueOrder */ };
```

**Definiciones**

- Barberos **activos** `A` = los que están `available` o `busy` (no `paused`, no `off`).
- `freeAt[b]` = `now` si `available`; `max(now, busyUntil)` si `busy`. Para un turno `called` sin
  iniciar, `busyUntil = called_at + duración` (se asume que empieza ya).
- **Lista del barbero b** (REQ-006.1) = turnos `waiting` con `preferredBarberId = b`, o
  `preferredBarberId = null` y `b ∈ capableBarberIds` (REQ-035.9), en orden de `queueOrder`.
- `puede(W)` = `{W.preferred}` si tiene preferido, si no `W.capableBarberIds` (REQ-035).

**Posición** (REQ-004.1), para el turno T:

- `posición = 1 + |{ W : W.queueOrder < T.queueOrder y puede(W) ∩ puede(T) ≠ ∅ }|`: cuenta los
  que están delante y podrían ocupar a alguno de los barberos que pueden atender a T. Sin
  restricciones (todos hacen todo) se reduce a la regla original: con preferido b cuenta los de b
  y los de "cualquiera"; sin preferido cuenta a todos (REQ-035.10).
- "Personas delante" = posición − 1. "Eres el siguiente" cuando posición = 1.
- La etiqueta **"Avisar"** (REQ-009.1) se muestra cuando `personas delante = 2`.

**Tiempo estimado** por simulación:

```
para cada W en waiting (orden queueOrder):
  candidatos = puede(W) ∩ A
  si candidatos vacío → W.estimate = null: con preferido, "tu barbero no está disponible"
    (REQ-010.3); sin preferido, "Esperando a que haya quién te atienda" (REQ-035.10)
  b* = argmin freeAt[b] sobre candidatos (empate: menor id)
  W.startAt = freeAt[b*]
  freeAt[b*] = W.startAt + W.durationMin
  W.waitMin = ceil5( (W.startAt − now) en minutos )      // ceil5 redondea hacia arriba a múltiplo de 5
```

Si `A` está vacío, todos los estimados son `null` y la UI muestra "No hay barberos atendiendo en
este momento". El estimado para el formulario del cliente (REQ-017.3) se calcula simulando un
turno ficticio al final con la duración del servicio elegido.

**Ejemplo numérico** (REQ-004.5). `now = 10:00`. Barberos: Juan `busy` hasta 10:10, Pedro
`available`, Luis `paused`. Fila (orden): T1 corte 20 min pref=null; T2 barba 15 min pref=Juan;
T3 corte 20 min pref=Luis; T4 corte 20 min pref=null.

| Turno | Candidatos | Empieza | Barbero | Espera | Posición |
|---|---|---|---|---|---|
| T1 | {Juan 10:10, Pedro 10:00} | 10:00 | Pedro (hasta 10:20) | 0 → "Eres el siguiente" | 1 |
| T2 | {Juan 10:10} | 10:10 | Juan (hasta 10:25) | 10 min | 2 (T1 es "cualquiera" y está delante, así que cuenta en la lista de Juan) |
| T3 | {} (Luis en pausa) | — | — | null → "Tu barbero está en pausa" | 2 (T1 es "cualquiera" y está delante; corregido en T-016: antes decía 1) |
| T4 | {Juan 10:25, Pedro 10:20} | 10:20 | Pedro | 20 min | 4 |

Nota: la **posición** es un conteo determinista de quién está delante en la lista relevante; el
**tiempo** es la simulación. Para T2 la posición es 2 (T1 está delante y Juan podría tomarlo) y la
espera 10 min. Mostrar ambos es coherente: "Eres el 2.º · ≈ 10 min".

Complejidad O(|waiting| × |A|): despreciable (fila < 100, barberos ≤ 10).

---

## 5. Comisiones y cierre de caja

Cubre: REQ-019.4, REQ-023, REQ-024, REQ-025, REQ-026, REQ-027, REQ-028, REQ-029, ADR-005,
ADR-007 (PA-15, PA-18, PA-19, PA-20).

### 5.1 Comisión por venta (`register_sale`)

Entradas: líneas de servicio (precio unitario = precio de lista copiado al turno o al catálogo,
descuento ≥ 0, `is_reward`), líneas de producto, `barber_id`, pagos.

```
services_list     = Σ unit_price × qty            (servicios, sin descuentos)
services_discount = Σ discount                    (incluye el valor del premio de fidelidad)
services_total    = services_list − services_discount
products_total    = Σ unit_price × qty            (productos)
discount_total    = services_discount
total             = services_total + products_total

commission_base   = services_total + Σ discount de líneas con is_reward   // = precio de lista del servicio gratis (REQ-025.4)
commission_amount = round( commission_base × commission_pct / 100 )        // redondeo al peso; .5 hacia arriba
business_amount   = commission_base − commission_amount
```

Los productos no entran en esta comisión (PA-17); desde el Hito 12 los productos marcados tienen
la suya aparte (§17.4, ADR-038). Un descuento que no es premio sí reduce la base
(PA-18). Todo se guarda en la venta; cambiar `commission_pct` después no la altera (REQ-025.3).

**Ejemplo A — corte normal.** Corte $ 25.000, barbero Juan 60 %, pago Nequi.
`services_total = 25.000`, `commission_base = 25.000`, `commission_amount = 15.000`,
`business_amount = 10.000`, `total = 25.000`.

**Ejemplo B — corte + gaseosa.** Corte $ 25.000 + gaseosa $ 4.000, Juan 60 %, efectivo.
`services_total = 25.000`, `products_total = 4.000`, `total = 29.000`,
`commission_amount = 15.000`, `business_amount = 10.000`. La gaseosa queda 100 % para el negocio
(se ve en el cierre como "productos").

**Ejemplo C — décimo corte gratis.** Corte $ 25.000 con premio (`is_reward`, descuento 25.000),
Juan 60 %. `services_total = 0`, `total = 0` (no entra plata), `commission_base = 25.000`
(precio de lista, REQ-025.4), `commission_amount = 15.000`, `business_amount = 10.000`.
Interpretación: `business_amount` es la parte del negocio **sobre la base de comisión**, no el
ingreso real. El cierre muestra las dos cosas por separado: ingreso real = Σ `total` (0) y
comisión a pagar = Σ `commission_amount` (15.000); el costo del premio aparece en la línea
"Premios de fidelidad: $ 25.000" y lo asume el negocio (PA-19).

**Ejemplo D — redondeo.** Servicio $ 12.500 al 33 %: `12.500 × 0,33 = 4.125` → 4.125. Servicio
$ 10.000 al 33 %: `3.300`. Servicio $ 7.500 al 45 %: `3.375`. Servicio $ 9.999 al 50 %:
`4.999,5 → 5.000`.

### 5.2 Cierre de caja diario (`close_cash_day(business_day, cash_counted)`)

Sobre las ventas `active` del día (Bogotá):

```
por medio de pago m:        ingreso[m] = Σ sale_payments.amount where method = m
total_vendido             = Σ sales.total
servicios / productos     = Σ services_total / Σ products_total
premios_fidelidad         = Σ discount de líneas is_reward
por barbero b:            servicios_atendidos[b] = nº de ventas con barber_id = b y ≥1 línea de servicio
                          vendido[b]              = Σ services_total
                          comision[b]             = Σ commission_amount
                          negocio[b]              = Σ business_amount
efectivo_esperado         = ingreso['cash']
diferencia                = cash_counted − efectivo_esperado
```

`totals` (jsonb) guarda todo lo anterior; el cierre es inmutable. "Reabrir" (solo dueño, con
motivo) pone `status='voided'` y permite ventas/anulaciones del día de nuevo (REQ-027.3, PA-20).

**Ejemplo de cierre.** Día con 4 ventas:

| Venta | Barbero (%) | Servicios | Productos | Pago | Comisión | Negocio |
|---|---|---|---|---|---|---|
| 1 | Juan 60 | 25.000 | 0 | Nequi 25.000 | 15.000 | 10.000 |
| 2 | Juan 60 | 25.000 | 4.000 | Efectivo 29.000 | 15.000 | 10.000 |
| 3 | Pedro 50 | 40.000 (corte+barba) | 0 | Tarjeta 40.000 | 20.000 | 20.000 |
| 4 | Pedro 50 | 0 (premio, lista 25.000) | 3.000 | Efectivo 3.000 | 12.500 | 12.500 |

Cierre: Efectivo 32.000 · Nequi 25.000 · Transferencia 0 · Tarjeta 40.000 · **Total 97.000**
(servicios 90.000, productos 7.000, premios 25.000). Juan: 2 servicios, $ 50.000 vendidos,
comisión 60 % = **$ 30.000**. Pedro: 2 servicios, $ 40.000 vendidos, comisión = **$ 32.500**.
Efectivo esperado 32.000; si contó 30.000, diferencia **−2.000**. Comprobación manual: Pedro
cobró 40.000 reales y la comisión sobre el corte gratis (12.500) la asume el negocio, tal como
dice PA-19.

### 5.3 Resumen semanal (`weekly_summary(week_start)`)

Semana lunes–domingo (PA-21). Clientes nuevos = clientes cuya `first_visit_at` cae en la semana;
que repiten = clientes con turno `done` en la semana y `first_visit_at` anterior a la semana
(REQ-021). Turnos perdidos = `no_show` + `cancelled` de la semana.

**Ocupación** (REQ-028.2): `minutos_en_servicio = Σ` intervalos `busy` de
`barber_status_events` (desde el evento `busy` hasta el siguiente evento del mismo barbero), para
todos los barberos, dentro de la semana. `minutos_apertura = Σ (closes_at − opens_at)` de los
días no cerrados de `business_hours`. `ocupación = minutos_en_servicio ÷ (minutos_apertura ×
chairs_count)`.

Ejemplo: semana con 6 días × 11 h = 3.960 min de apertura × 5 sillas = 19.800 min-silla.
Minutos en servicio sumados: 7.920 → ocupación **40 %**. Detalle por día y por barbero con la
misma fórmula restringida.

---

## 6. Rutas, server actions, funciones SQL y Realtime

Cubre: REQ-001, REQ-002, REQ-003, REQ-004, REQ-005, REQ-006, REQ-009, REQ-011, REQ-012,
REQ-013, REQ-030, REQ-032, REQ-033, NFR-002, NFR-004.

### 6.1 Rutas (App Router)

| Ruta | Quién | Qué | REQ |
|---|---|---|---|
| `/` | público | Landing mínima + "Entrar" | — |
| `/[slug]` | cliente | Estado del negocio + "Tomar turno" | REQ-001 |
| `/[slug]/turno` | cliente | Formulario (aviso de privacidad incluido) | REQ-002, REQ-003 |
| `/t/[token]` | cliente | "Mi turno" en vivo + cancelar + fidelidad | REQ-004, REQ-005, REQ-019.7 |
| `/[slug]/pantalla?k=<screen_key>` | TV | Pantalla pública | REQ-013 |
| `/[slug]/privacidad` | público | Texto completo del aviso vigente | REQ-002.1 |
| `/entrar` | personal | Login: correo+contraseña o celular+PIN | REQ-030 |
| `/invitacion/[token]` | barbero | Crear PIN y vincularse | REQ-030.2 |
| `/app` | personal | Redirige según rol | |
| `/app/fila` | barbero (y dueño como barbero) | "Mi fila" + acciones | REQ-006…REQ-010 |
| `/app/mis-numeros` | barbero | Mis ventas y comisiones | REQ-025.5, REQ-029 |
| `/app/clientes`, `/app/clientes/[id]` | barbero, dueño | Lista/ficha (barbero sin montos) | REQ-018 |
| `/admin` | dueño | Inicio "Hoy": fila, caja, citas, alertas y recordar (Hito 15, §21; antes llevaba a la fila) | REQ-076 |
| `/admin/fila` | dueño | Fila completa + intervenciones + abrir/cerrar | REQ-012 |
| `/admin/qr` | dueño | QR, enlace, compartir | REQ-001.2–1.3 |
| `/admin/servicios`, `/admin/productos` | dueño | CRUD | REQ-015, REQ-024.1 |
| `/admin/barberos`, `/admin/barberos/[id]` | dueño | CRUD, invitación, comisión, presente hoy | REQ-016, REQ-025 |
| `/admin/horario` | dueño | Horario semanal | REQ-017 |
| `/admin/fidelidad` | dueño | Configuración de tarjeta | REQ-019 |
| `/admin/recordar` | dueño | Clientes inactivos + WhatsApp | REQ-020 |
| `/admin/caja` | dueño | Caja de hoy, nueva venta, anular, cerrar | REQ-023, REQ-024, REQ-026, REQ-027 |
| `/admin/caja/[fecha]` | dueño | Cierre pasado | REQ-027.4 |
| `/admin/semana` | dueño | Resumen semanal | REQ-028 |
| `/admin/mensajes` | dueño | Plantillas | REQ-033 |
| `/admin/privacidad` | dueño | Versiones del aviso | REQ-002.5 |
| `/admin/negocio` | dueño | Datos del negocio, sillas, parámetros | REQ-016.2 |
| `/crear-negocio` | dueño nuevo | Asistente 3 pasos | REQ-030.1 |
| `/salud` | público | `{ok, db:true}` | NFR-012 |

`middleware.ts` protege `/app/*` y `/admin/*` (sesión y rol vía `memberships`).

### 6.2 Server actions (públicas, usan `service_role` + funciones SQL)

| Action | Entrada (Zod) | Función SQL | Salida |
|---|---|---|---|
| `getPublicBusiness(slug)` | slug | `get_public_business` | nombre, abierto?, próximo horario, personas en fila, servicios activos (cada uno con los ids de barberos que lo hacen, REQ-035.6–35.7), barberos presentes (con estado), versión del aviso |
| `joinQueue(slug, {name, phone, serviceId, preferredBarberId?, privacyAccepted})` | validación + `normalizePhoneCO` + rate limit | `join_queue` | `{token}` o `{existingToken}` (REQ-003.5) |
| `getTicketByToken(token)` | token | `get_ticket_by_token` | turno (sin celulares de otros), posición, estimado, barbero, fidelidad |
| `cancelTicketByToken(token)` | token | `transition_ticket(..., 'cancelled', 'customer')` | ok |
| `getScreenQueue(slug, key)` | | `get_screen_queue` | nombres abreviados por barbero |
| `acceptInvitation(token, pin)` | | crea usuario Auth + `accept_invitation` | sesión |

### 6.3 Server actions / RPC del personal (usan el JWT del usuario; RLS aplica)

| Action | Rol | Función SQL | REQ |
|---|---|---|---|
| `getMyQueue()` | barbero | `get_barber_queue(my_barber_id)` | REQ-006 |
| `callNext()` | barbero | `call_next` | REQ-007.1–7.2 |
| `startService(ticketId)`, `finishService(ticketId)`, `markNoShow(ticketId)` | barbero/dueño | `transition_ticket` | REQ-007.3–7.4, REQ-008 |
| `setMyStatus(status, reassign?)` | barbero | `set_barber_status` | REQ-010 |
| `markNotified(ticketId)` | barbero/dueño | update `notified_at` | REQ-009.3 |
| `getBusinessQueue()` | dueño | `get_business_queue` | REQ-012.1 |
| `callTicket`, `uncallTicket`, `cancelTicket`, `reassignTicket`, `moveTicket(ticketId, afterTicketId)` | dueño | `transition_ticket`, `reorder_ticket` | REQ-012.2 |
| `addManualTicket({name, phone?, serviceId, preferredBarberId?})` | dueño/barbero | `add_manual_ticket` | REQ-012.3, REQ-035.8 |
| `setBarberServices(barberId, serviceIds)`, `setServiceBarbers(serviceId, barberIds)` | dueño | `set_barber_services`, `set_service_barbers` | REQ-035.1–35.3 |
| `setQueueOverride('open'|'closed'|'auto')` | dueño | update + `close_expired_queues` si `closed`; "Abrir fila hoy" usa `open` | REQ-012.4, REQ-017.2 |
| `setBarberPresent(barberId, present)` | dueño (o barbero propio) | `set_barber_status('available'|'off')` | REQ-016.4 |
| CRUD servicios, productos, barberos, horario, plantillas, fidelidad, negocio | dueño | inserts/updates con RLS | REQ-015…017, 019, 024, 033 |
| `inviteBarber(barberId)` | dueño | insert `invitations` | REQ-030.2 |
| `searchCustomers(q)`, `getCustomer(id)`, `updateCustomer`, `mergeCustomers`, `anonymizeCustomer` | dueño (barbero: `barber_customers`, ficha de ese conjunto, edita notas y preferido) | `search_customers` (índice trigram), `barber_customers`, `merge_customers`, `anonymize_customer` | REQ-018, §2.6 |
| `getInactiveCustomers()`, `logReminder(customerId)` | dueño | `inactive_customers` | REQ-020 |
| `registerSale(input)` | barbero (propio) / dueño | `register_sale` | REQ-023, REQ-024, REQ-019.4 |
| `voidSale(saleId, reason)` | dueño | `void_sale` | REQ-026 |
| `getCashDay(date)`, `closeCashDay(date, cashCounted)`, `reopenCashDay(date, reason)` | dueño | `cash_day_summary`, `close_cash_day`, `reopen_cash_day` | REQ-027 |
| `getWeeklySummary(weekStart)` | dueño | `weekly_summary` | REQ-028 |
| `getMyNumbers(range)` | barbero | select `sales` (RLS filtra) | REQ-025.5, REQ-029 |

### 6.4 Realtime

Un único canal por negocio: `queue:<business_id>`, tipo Broadcast, público (sin RLS; no
transporta datos personales). Mensajes:

| `type` | Emitido por | Lo consumen |
|---|---|---|
| `queue_changed` | trigger en `tickets` (insert/update de estado, orden, barbero) y en `barbers` (status) | `/t/[token]`, `/app/fila`, `/admin/fila`, `/[slug]`, `/[slug]/pantalla` |

Hook `useQueueSubscription(businessId, reload)`: se suscribe, llama `reload()` al recibir
`queue_changed` (con *debounce* de 300 ms), y al detectar `CHANNEL_ERROR`/`TIMED_OUT` muestra la
franja "Sin conexión" (REQ-011.1) y al reconectar (`SUBSCRIBED`) llama `reload()` (REQ-011.2).
Además, *polling* de respaldo cada 30 s en `/t/[token]` (NFR-003).

### 6.5 Notificaciones (REQ-009.5)

```ts
interface NotificationChannel {
  readonly kind: "wa.me" | "cloud-api";
  buildLink(input: { phoneE164: string; template: string; vars: TemplateVars }): string | null;
}
// MVP: WaMeChannel → `https://wa.me/${phone}?text=${encodeURIComponent(render(template, vars))}`
// Hito 6: CloudApiChannel (envío servidor a servidor, `buildLink` devuelve null), ver §12.3.
```

Plantillas por defecto (editables, REQ-033):

- `notify_2_turns`: "Hola {nombre}, te saluda {negocio}. Faltan 2 turnos para el tuyo (≈ {tiempo}). Ve saliendo. Sigue tu turno aquí: {enlace}"
- `reminder_inactive`: "Hola {nombre}, en {negocio} te extrañamos. ¿Te apartamos un turno? Toma el tuyo sin filas aquí: {enlace}"
- `share_queue`: "Toma tu turno en {negocio} sin esperar en el local: {enlace}"

### 6.6 Seguridad en rutas públicas

- Tokens: `public_token` = 16 bytes aleatorios en base64url; `screen_key` igual (NFR-004).
- Rate limiting en `joinQueue`: función `check_rate_limit(key, limit, window)` sobre
  `rate_limits`; claves `phone:<e164>` (5/h) e `ip:<ip>` (30/h). Supera → error "Demasiados
  intentos, espera un momento".
- Cabeceras: `Cache-Control: no-store` en `/t/*`; `X-Robots-Tag: noindex` en `/[slug]/pantalla`.

---

## 7. Pantallas por rol

Cubre: REQ-001…REQ-013, REQ-018…REQ-020, REQ-023…REQ-029, REQ-032, NFR-007, NFR-008.

Diseño móvil, una columna, acción principal como botón grande inferior fijo, fuente base 16 px,
Tailwind con una paleta sobria (fondo claro, un color de acento, estados con color + icono + texto,
nunca solo color).

### Cliente

**`/[slug]` — Portada de la fila**
```
┌──────────────────────────────┐
│ ✂ Barbería La 33             │
│ Abierto · cierra 8:00 p. m.  │
│                              │
│   4 personas en la fila      │
│   ≈ 35 min de espera         │
│                              │
│ Barberos hoy: Juan · Pedro · │
│ Luis (en pausa)              │
│                              │
│ [     Tomar turno     ]      │  ← botón inferior fijo
└──────────────────────────────┘
```

**`/[slug]/turno` — Formulario** (4 campos + aviso): Nombre · Celular · Servicio (lista con
duración y precio; en gris "Hoy no hay quién lo haga" si ningún barbero presente lo hace,
REQ-035.7) · Barbero (chips: "El que esté libre" seleccionado, luego **los barberos que hacen el
servicio escogido**, REQ-035.6; en pausa o ausentes deshabilitados con etiqueta) · casilla de privacidad con enlace · botón "Confirmar
turno". Si el estimado supera el tiempo hasta el cierre: franja amarilla "Es posible que no
alcancemos a atenderte hoy" (REQ-017.3).

**`/t/[token]` — Mi turno**
```
┌──────────────────────────────┐
│ Barbería La 33 · Turno 14    │
│                              │
│        Eres el 3.º           │
│     2 personas delante       │
│        ≈ 25 min              │
│                              │
│ Corte · con Juan             │
│ Tarjeta: 7 de 10 cortes ●●●●●●●○○○ │
│                              │
│ [ Cancelar mi turno ]        │
│ Actualizado hace 5 s         │
└──────────────────────────────┘
```
Estados: `called` → fondo de acento, "¡Es tu turno! Pasa a la silla de Juan" + vibración;
`in_service` → "Te están atendiendo"; `done` → "¡Gracias por venir!"; `no_show` → "Te llamamos y
no estabas. Puedes tomar un turno nuevo [Tomar turno]"; `cancelled` → motivo en español.

### Barbero

**`/app/fila` — Mi fila**
```
┌──────────────────────────────┐
│ Juan · Disponible  [Pausar]  │
├──────────────────────────────┤
│ AHORA                        │
│ (nadie)                      │
├──────────────────────────────┤
│ SIGUEN (5)                   │
│ 1 Camilo R. · Corte 20' · 8' │
│   te eligió                  │
│ 2 Sara M. · Barba 15' · 12'  │
│   cualquiera                 │
│ 3 Andrés P. · Corte · 15'    │
│   te eligió · [📲 Avisar]     │  ← a 2 de distancia
│ ...                          │
├──────────────────────────────┤
│ [   Llamar al siguiente   ]  │
└──────────────────────────────┘
```
Con turno `called`: tarjeta "Llamado: Camilo R. · hace 3 min" con botones **[Ya está en la
silla]** y **[No llegó]** (este último resaltado al pasar 5 min). Con `in_service`: cronómetro y
botón **[Terminado]** → abre el panel de cobro (Hito 3). Pausar con clientes propios en espera →
hoja inferior con las dos opciones (REQ-010.2). Franja superior "Sin conexión. Reintentando…"
cuando aplica.

**`/app/clientes`**: buscador (nombre o últimos dígitos) y lista. Dueño: todos los clientes.
Barbero: "Hoy en tu fila" y "Atendidos por ti" (§2.6). Cada fila: nombre, `···1234`, visitas,
última visita. **`/app/clientes/[id]`**: datos de la ficha, notas y preferido editables,
historial (§2.6); dueño además: editar nombre y **[Fusionar con otra ficha]** → buscar la otra →
elegir qué celular queda → confirmar.

**`/app/mis-numeros`**: Hoy / Esta semana: servicios, vendido, mi comisión; lista de ventas
propias.

### Dueño

**`/admin` + `/admin/fila`**: estado de cada barbero (chips), lista completa con número, nombre,
servicio, preferido/asignado, estado, espera; menú por turno (Llamar con…, Devolver a la fila,
No llegó, Cancelar, Reasignar, Subir/Bajar); botones "Agregar cliente", "Cerrar fila por hoy" /
"Abrir fila".

**`/admin/caja`**: tarjetas Efectivo / Nequi / Transferencia / Tarjeta / Total; lista de ventas
del día (anular); tabla por barbero (servicios, vendido, comisión, negocio); **[Nueva venta]**;
**[Cerrar caja]** → pide efectivo contado → muestra diferencia → confirma → modo lectura con
**[Compartir por WhatsApp]** y **[Reabrir]**.

**Panel de cobro** (desde "Terminado" o "Nueva venta"): servicio(s) con precio (cambiar/agregar),
productos (+/−), premio disponible → **[Aplicar premio]**, total grande, medio de pago (4 botones),
**[Registrar $ 29.000]**.

**`/admin/recordar`**: parámetro N; lista "Camilo R. · 24 días · 6 visitas · Juan · [📲]";
"No contactar" por cliente.

**`/admin/semana`**: selector de semana; tarjetas Nuevos / Repiten / Servicios / Vendido /
Ocupación %; tabla por barbero; "turnos perdidos".

### Pantalla TV (`/[slug]/pantalla`)

Tres o cinco columnas (una por barbero presente) con "AHORA: Camilo R." y "SIGUEN: Sara M.,
Andrés P."; bloque "El que esté libre: …"; QR en la esquina inferior; letra ≥ 32 px; al llamar,
la tarjeta parpadea 30 s con "Pasa a la silla de Juan".

---

## 8. Estrategia de pruebas

Cubre: NFR-009, NFR-010, REQ-031.4, P8.

| Nivel | Herramienta | Qué cubre | Ejemplos de casos (CA) |
|---|---|---|---|
| **Unit** (TS puro) | Vitest | `src/lib/domain/*`: estimado y posición, normalización de celular, formato COP, cálculo de comisión (espejo en TS para la UI), render de plantillas, redondeo a 5 min | REQ-004.5, REQ-003.2, REQ-025.2, REQ-009.2, NFR-006 |
| **Unit SQL** | pgTAP (en `supabase/tests/`) | funciones: `transition_ticket` (todas las transiciones válidas e inválidas, idempotencia), `call_next` (carrera con dos sesiones), `join_queue` (turno activo único), `register_sale` (fórmulas, ejemplos A–D), `close_cash_day`, `weekly_summary`, `close_expired_queues`, triggers de cliente/fidelidad | REQ-007, REQ-008, REQ-011.4, REQ-014, REQ-019, REQ-023, REQ-025, REQ-027, REQ-028 |
| **Integración** | Vitest + Supabase local (`supabase start`) + seed | server actions contra base real; **aislamiento RLS** con JWT de cada rol (negocio A vs B, barbero vs dueño, columnas prohibidas); rate limiting | REQ-031, REQ-029, NFR-004 |
| **E2E** | Playwright (viewport Pixel 7 e iPhone 13; dos contextos para realtime) | flujos completos: tomar turno → ver posición → barbero llama → cliente ve "es tu turno" → terminado → cobro → cierre; cancelación; no llegó; pausa con reasignación; pérdida de conexión (offline del contexto) ; PWA instalable (manifest) ; pantalla TV | REQ-001…REQ-013, REQ-020, REQ-023, REQ-027, REQ-032, NFR-002 |
| **Lint de textos** | script | ningún texto visible en inglés; todos los montos pasan por `formatCOP` | NFR-006 |
| **Lighthouse CI** | `@lhci/cli` móvil | rendimiento ≥ 80, PWA instalable, accesibilidad ≥ 90 | NFR-001, NFR-008, REQ-032 |

Convención de trazabilidad: cada prueba lleva en su nombre el CA que cubre, p. ej.
`it('REQ-003.5 no duplica turno activo por celular', …)`. Un script `scripts/traceability.ts`
genera la matriz REQ → tareas → pruebas → estado a partir de `tasks.md` y de los nombres de las
pruebas, y falla si un CA de un hito cerrado no tiene prueba.

CI (GitHub Actions): `lint` → `typecheck` → `unit` (+ cobertura del dominio, NFR-009) → pgTAP +
`integration` (Postgres 16 + shim, `scripts/ci-db.sh`) → `e2e` y `lighthouse` contra `supabase
start` dentro del CI, **nunca contra producción** (ADR-022). Merge bloqueado si algo falla.

---

## 9. Estructura del repositorio

```
turnos/
  specs/                      ← esta carpeta
  src/
    app/
      (public)/[slug]/…        /[slug], /turno, /pantalla, /privacidad
      (public)/t/[token]/
      (auth)/entrar, invitacion/[token], crear-negocio
      (staff)/app/…            barbero
      (staff)/admin/…          dueño
      salud/route.ts
      manifest.ts
    components/                ui/ (botones, hojas, franjas), queue/, cash/, customers/
    lib/
      domain/                  queue-estimate.ts, phone.ts, money.ts, commission.ts, templates.ts
      supabase/                client.ts, server.ts (JWT), admin.ts (service_role, solo server)
      notifications/           channel.ts, wa-me.ts
      realtime/                use-queue-subscription.ts
      actions/                 public.ts, queue.ts, cash.ts, customers.ts, admin.ts
    middleware.ts
  supabase/
    migrations/                0001_init.sql, 0002_queue.sql, …
    functions/                 (Edge Functions, si llegan a necesitarse)
    seed.sql
    tests/                     pgTAP
  tests/
    unit/, integration/, e2e/
  scripts/traceability.ts
```

---

## 10. Cobertura REQ → sección

| REQ | Secciones |
|---|---|
| REQ-001 | 6.1, 6.2, 7 (portada), 6.6 |
| REQ-002 | 2.2 (customers, privacy_policy_versions), 6.1, 7 |
| REQ-003 | 2.2 (tickets, índice único parcial), 6.2 `joinQueue`, 6.6, 7 |
| REQ-004 | 4, 6.2 `getTicketByToken`, 6.4, 7 |
| REQ-005 | 3, 6.2 `cancelTicketByToken` |
| REQ-006 | 4 (lista del barbero), 6.3 `getMyQueue`, 7 |
| REQ-007 | 3 (transiciones, carrera, un turno a la vez), 6.3 |
| REQ-008 | 3, 2.2 `grace_minutes`, 7 |
| REQ-009 | 4 (etiqueta Avisar), 6.5, 2.2 `notified_at` |
| REQ-010 | 3 (`set_barber_status`), 4 (barberos activos), 7 |
| REQ-011 | 1, 3 (idempotencia), 6.4, 2.2 índice único |
| REQ-012 | 3 (transiciones del dueño), 6.3, 7, ADR-012 |
| REQ-013 | 6.1, 6.2 `getScreenQueue`, 7 (TV), 6.6 |
| REQ-014 | 3 (`close_expired_queues`), ADR-014 |
| REQ-015 | 2.2 services, 2.5 trigger de copia |
| REQ-016 | 2.2 barbers/memberships, 3 (desactivar), 6.3 |
| REQ-017 | 2.2 business_hours/queue_override, 4 (estimado en formulario) |
| REQ-018 | 2.2 customers, 2.4 RLS, 6.3 |
| REQ-019 | 2.2 loyalty_*, 2.5 trigger, 5.1 ejemplo C, 6.3 `registerSale` |
| REQ-020 | 2.2 reminders/do_not_contact, 6.3, 7 |
| REQ-021 | 5.3 |
| REQ-022 | 2.2 preferred_barber_id, 6.2 `getPublicBusiness` (prellenado desde localStorage + ficha) |
| REQ-023 | 2.2 sales/sale_items/sale_payments, 5.1, 6.3, 7 (panel de cobro) |
| REQ-024 | 2.2 products, 5.1 ejemplo B |
| REQ-025 | 5.1, 2.2 commission_changes, 2.5 |
| REQ-026 | 2.2 sales.status, 2.5 `sales_block_closed_day`, 6.3 |
| REQ-027 | 5.2, 2.2 cash_closures, 7 |
| REQ-028 | 5.3, 2.2 barber_status_events |
| REQ-029 | 2.4 RLS en sales |
| REQ-030 | ADR-010, 2.2 invitations/memberships, 6.1, 6.2 |
| REQ-031 | 2.3, 2.4, 8 (integración) |
| REQ-032 | 6.1 `manifest.ts`, 8 (Lighthouse) |
| REQ-033 | 2.2 message_templates, 6.5 |
| REQ-034 | 9 `supabase/seed.sql`, 8 |
| REQ-035 | 2.2 `barber_services`, 2.4, 3 (servicio por barbero, carrera), 4 (`puede(W)`), 6.2 `getPublicBusiness`, 6.3, 7 (formulario), ADR-023 |
| REQ-036 | 11.1 `businesses.google_review_url`, 11.4 `get_ticket_by_token`, 11.5 |
| REQ-037 | 11.1 `customers.birthday_*`, 11.2, 11.4 `join_queue`/`birthdays_this_week`, 11.5 |
| REQ-038 | 11.1 `products`/`tickets.courtesy_*`, 11.4, 11.5 |
| REQ-039 | 11.1 `barber_photos`, 11.2, 11.3 Storage, 11.4, 11.5 |
| REQ-040 | 12.1, 12.2 `claim_notification`, 12.3, 12.4 |
| REQ-041 | 12.1 `customers.whatsapp_*`, 12.2 `join_queue`, 12.6 |
| REQ-042 | 12.2, 12.5, 12.6 |
| REQ-043 | 12.1, 12.2, 12.3, 12.5, 12.6 |
| REQ-049 | 14.1 `businesses.appointments_enabled`, `barbers.accepts_appointments`, 14.3 `appointment_slots` |
| REQ-050 | 14.1 `appointments`, 14.3 `book_appointment`, 14.5 |
| REQ-051 | 14.3 `get_appointment_by_token`, `cancel_appointment`, 14.5 `/c/[token]` |
| REQ-052 | 14.3 `mark_appointment_arrived`, `call_next`, `close_expired_queues`, 14.5 |
| REQ-053 | 14.4 |
| REQ-054 | 14.1 plantillas, 14.3 `appointments_agenda`, `reassign_appointment`, 14.5 `/admin/citas` |
| REQ-065 | 17.1 `businesses`, `business_pct_changes`, `products`, 17.5 |
| REQ-066 | 17.1 gancho del Hito 13, 17.3 `register_sale`, 17.5 vitrina |
| REQ-067 | 17.1 `sales`/`sale_items`, 17.3 `register_sale`, 17.4 |
| REQ-068 | 17.1 `sales_staff_purchase_ck`, 17.3 `register_sale`, 17.4 ejemplo P, 17.5 |
| REQ-069 | 17.3 `void_sale`, `cash_day_summary`, `weekly_summary`, 17.4 ejemplo R, 17.5 |
| NFR-001…013 | 1, 2.4, 6.4, 6.6, 8 |

---

## 11. Hito 5 — Experiencia del cliente (REQ-036…REQ-039, ADR-025)

Una sola migración `0033_customer_experience.sql` con su pgTAP. Las funciones nuevas siguen
ADR-019 (permisos explícitos: `revoke` de `public`/`anon`, `grant` a quien corresponda).

### 11.1 Datos

| Tabla | Cambio | REQ |
|---|---|---|
| `businesses` | `google_review_url text null check (google_review_url ~ '^https://')` | 036.1 |
| `customers` | `birthday_month smallint null check (1..12)`, `birthday_day smallint null check (1..31)`; `check` de fecha posible con año bisiesto (`make_date(2000, m, d)` no falla); ambos null o ambos con valor | 037.1, 037.3 |
| `products` | `for_sale bool not null default true`, `is_courtesy bool not null default false`, `photo_path text null` | 038.1 |
| `tickets` | `courtesy_product_id uuid null` (FK compuesta con `business_id` a `products`), `courtesy_served_at timestamptz null`, `courtesy_served_by uuid null` | 038.3–038.5 |
| `barber_photos` (nueva) | `id, business_id, barber_id, path text, created_at`; FK compuesta (business_id, barber_id) | 039 |
| enum `message_template_key` | agrega `'birthday'` con plantilla por defecto: "¡Feliz cumpleaños, {nombre}! En {negocio} te deseamos un gran día." (negocios nuevos: `create_business`; los que ya existen: `0034_birthday_template.sql`, porque un valor nuevo de enum no se usa en la misma transacción que lo agrega) | 037.4 |

Los productos existentes quedan `for_sale = true`, `is_courtesy = false` (nada cambia en caja).
El texto por defecto del aviso de privacidad (seed y `/crear-negocio`) agrega el cumpleaños como
dato opcional (REQ-037.6); publicar la versión nueva usa REQ-002.5 sin cambios.

### 11.2 RLS

| Tabla | Dueño | Barbero | REQ |
|---|---|---|---|
| `barber_photos` | all en su negocio | select en su negocio; insert/delete solo con `barber_id` = el suyo | 039.1 |
| `customers.birthday_*` | update (ya tiene) | update con alcance de ficha (ADR-016; el trigger que restringe al barbero admite las dos columnas) | 037.1 |
| `tickets.courtesy_served_*` | vía `mark_courtesy_served` | vía `mark_courtesy_served` (el barbero no tiene update directo sobre `tickets`, igual que 0010) | 038.5 |

Trigger `barber_photos_limit` (`before insert`): más de 12 por barbero → `PHOTO_LIMIT` (P0013),
REQ-039.2. El límite vive en la base, no solo en la UI.

Al anonimizar una ficha (REQ-018.6) un trigger borra también `birthday_month/day` (T-058). Al
fusionar fichas (REQ-018.5) queda el cumpleaños de la que se conserva; si no tiene, el de la otra
(`0035_merge_customers_birthday.sql`, T-060).
`set_ticket_courtesy` fuera de espera → `TICKET_NOT_WAITING` y `mark_courtesy_served` sin bebida →
`NO_COURTESY`, ambos con código P0004 (como `INVALID_TRANSITION`).

### 11.3 Almacenamiento (primer uso de Supabase Storage)

- Bucket `media`, **lectura pública** (las fotos se muestran en páginas públicas sin sesión),
  escritura con políticas de `storage.objects` por ruta: `<business_id>/barbers/<barber_id>/<uuid>.webp`
  (dueño del negocio o ese barbero) y `<business_id>/products/<uuid>.webp` (dueño).
- El celular reduce y convierte a WebP antes de subir (`src/lib/media/resize.ts`, canvas: lado
  mayor ≤ 1080 px, calidad hasta quedar ≤ 300 KB), REQ-039.4. Safari no codifica WebP: ahí sale
  JPEG con el `Content-Type` real, en la misma ruta `.webp` que exigen las políticas (T-061). El
  servidor rechaza tipos que no sean `image/*` y más de 300 KB (límite del bucket).
- Foto de producto (T-061): el navegador la sube al escogerla, con la sesión del dueño, y
  `saveProduct` guarda solo la ruta tras validar que sea del negocio. Quitar o reemplazar la foto
  borra el objeto anterior al guardar; subida y sin guardar queda un huérfano inofensivo.
- Foto de barbero (T-062): el navegador la reduce y `uploadBarberPhoto` la sube desde el servidor
  con la sesión del usuario (mismas políticas), tras revisar permiso (REQ-039.3), tipo y peso y
  contar las 12. Si el trigger la rechaza igual, borra el objeto.
- Borrar una foto borra la fila y el objeto (la acción hace las dos cosas; si falla el objeto,
  la fila igual se borra y queda un huérfano inofensivo).
- Barbero desactivado (REQ-039.6): las lecturas públicas filtran por `barbers.is_active`; las
  fotos no se borran.

### 11.4 Funciones SQL

| Función | Quién | Qué | REQ |
|---|---|---|---|
| `join_queue(..., p_birthday_month, p_birthday_day, p_courtesy_product_id)` | service_role | Guarda el cumpleaños solo si la ficha no tiene (`coalesce`); valida la cortesía (activa, `is_courtesy`, mismo negocio) → `COURTESY_INVALID` (P0012) | 037.2, 038.3, 038.6 |
| `set_ticket_courtesy(p_token, p_product_id null)` | service_role | Solo con el turno en `waiting`; si no → `TICKET_NOT_WAITING`; misma validación | 038.4, 038.6 |
| `mark_courtesy_served(p_ticket_id)` | dueño, barbero | Pone hora y quién; idempotente (si ya está servida no cambia) | 038.5 |
| `birthdays_this_week(p_business_id, p_today null)` | dueño | Clientes con cumpleaños entre hoy y hoy+6 (`business_day_bogota()`), 29-feb → 28-feb en año no bisiesto, sin `do_not_contact` ni anonimizados; devuelve `celebrates_on`. Recibe el negocio como `inactive_customers`; `p_today` solo para pruebas (T-058) | 037.4, 037.5 |
| `customer_has_birthday(p_slug, p_phone)` | service_role | Si la ficha ya tiene cumpleaños, para no volver a pedirlo en el formulario (T-058: `get_preferred_barber` devuelve un uuid y no se cambió su firma) | 037.2 |
| `get_public_business` | service_role | Agrega `products` (a la venta, activos, con `photoPath`), `courtesies` (de cortesía, activos) y `photoCounts` (`{barberId: n}` de los barberos activos con fotos). Las fotos van como ruta del bucket `media`; la URL pública la arma la app (T-058) | 038.2, 038.3, 039.5 |
| `get_barber_photos(p_slug, p_barber_id)` | service_role | Fotos de un barbero activo, de la más nueva a la más vieja | 039.5 |
| `get_ticket_by_token` | service_role | Agrega `courtesy` (nombre, servida?) y `googleReviewUrl` si el turno está `done` | 036.2–036.4, 038.4 |
| Filas del barbero y del dueño | personal | Cada turno trae la bebida y si está servida. No hay funciones `get_*_queue`: las filas leen `tickets` con RLS y `barber_queue_tickets` devuelve `setof tickets`, así que las columnas `courtesy_*` llegan sin cambios (T-058) | 038.5 |

Cada cambio de cortesía (`set_ticket_courtesy`, `mark_courtesy_served`) emite `queue_changed`
(ADR-008), así la fila del barbero y "Mi turno" se releen solos.

### 11.5 Server actions y pantallas

- Públicas (`src/lib/actions/public.ts`): `joinQueue` recibe `birthday` y `courtesyProductId`;
  nuevas `setTicketCourtesy(token, productId|null)` y `getBarberPhotos(slug, barberId)`. Errores
  P0012 → "Esa bebida ya no está disponible" en el campo; P0013 → texto de REQ-039.2.
- Personal: `saveGoogleReviewUrl` (dueño, `/admin/negocio`), `updateCustomer` con día y mes de
  cumpleaños (la ficha guarda todo con un solo botón, T-060), `getBirthdaysThisWeek`
  (`/admin/recordar`, sección "Cumplen esta semana" encima de los clientes inactivos),
  `saveProduct` con `forSale`, `isCourtesy` y foto (`/admin/productos`), `markCourtesyServed`
  (filas), `uploadBarberPhoto` / `deleteBarberPhoto` (`src/lib/actions/photos.ts`; `/app/mis-fotos`
  para el barbero y desde `/admin/barberos` para el dueño).
- Cliente: portada `/[slug]` con "Lo que vendemos" (REQ-038.2); formulario con cumpleaños
  (`customerHasBirthday`, con el celular prellenado o escrito; el campo aparece solo cuando se
  sabe que la ficha no lo tiene, T-060),
  "Bebida de cortesía" y "Ver cortes" (hoja inferior con las fotos, REQ-039.5); "Mi turno" con
  cambio de bebida en espera (las opciones salen de `getPublicBusiness`, releídas al abrir; ya
  servida no se ofrece el cambio, T-061) y, al terminar, "¡Gracias por venir!" + botón de reseña.
- Barbero y dueño: en cada turno, una línea "🥤 <bebida>" con botón "Servida ✓" (≥ 48 px).

### 11.6 Pruebas

- pgTAP `0033_customer_experience.sql`: columnas y checks (fecha imposible, 29-feb válido, URL sin
  `https`), `join_queue` no reemplaza cumpleaños, cortesía inválida (inactiva, no cortesía, otro
  negocio), cambio fuera de `waiting`, `mark_courtesy_served` por barbero e idempotente, límite de
  12 fotos, RLS de `barber_photos` (barbero ajeno no sube ni borra; otro negocio no ve),
  `birthdays_this_week` (borde de semana, 29-feb, no contactar, anonimizado), permisos (ADR-019).
- Unitarias: validación de día/mes, `resize` (cálculo de dimensiones), armado del texto de la
  plantilla de cumpleaños.
- Integración: `joinQueue` con cumpleaños y cortesía contra Postgres local; `setTicketCourtesy`.
- E2E (Pixel 7 + iPhone 13): tomar turno con bebida → el barbero la ve y la marca servida; Mi turno
  terminado muestra reseña; subir foto con confirmación y verla en "Ver cortes".

---

## 12. Hito 6 — Aviso automático por WhatsApp (REQ-040…REQ-043, ADR-027)

Migraciones `0036_whatsapp_notifications.sql`, `0037_notification_queue.sql`, `0038_whatsapp_inbound.sql`,
`0039_whatsapp_screens.sql` y `0040_whatsapp_allowed.sql` con su pgTAP y permisos explícitos (ADR-019).

### 12.1 Datos

| Tabla | Cambio | REQ |
|---|---|---|
| `businesses` | `whatsapp_auto_enabled bool not null default false`, `whatsapp_contact_phone text null` (número que da la respuesta automática) | 043.3, 042.4 |
| `businesses` (`0040`) | `whatsapp_allowed bool not null default false`; `check (not whatsapp_auto_enabled or whatsapp_allowed)` | 043.6 |
| `customers` | `whatsapp_opt_in_at timestamptz null`, `whatsapp_opt_out_at timestamptz null`. Permiso vigente: `opt_in_at` no nulo y (`opt_out_at` nulo o anterior a `opt_in_at`) | 041.2, 042.3 |
| `ticket_notifications` (nueva) | `id, business_id, ticket_id, kind enum('two_left','called'), status enum('skipped','claimed','sent','delivered','failed'), meta_message_id text null, error_code text null, created_at, updated_at`; `unique (ticket_id, kind)`; índices por `meta_message_id` y por `(business_id, created_at)` | 040.3, 040.5, 043.2 |

`unique (ticket_id, kind)` es lo que garantiza "una sola vez": dos ejecuciones simultáneas compiten
por el mismo insert y solo una gana. `skipped` deja constancia de REQ-040.2.

`ticket_notifications` tiene RLS forzada: el dueño lee las de su negocio; nadie escribe por RLS, solo
las funciones `security definer` de abajo.

Las dos fechas de la ficha solo cambian con `service_role` o dentro de una función interna: el trigger
`customers_whatsapp_consent_guard` rechaza al personal, dueño incluido, porque el permiso lo da solo
el cliente (REQ-041.4). Eliminar la ficha borra ambas (REQ-018.6). `merge_customers` deja la fecha más
nueva de cada una, así una baja de la ficha fusionada no se pierde (REQ-042.3).

`whatsapp_allowed` lo cambia solo `service_role` (el operador, con SQL o una migración): el trigger
`businesses_whatsapp_allowed_guard` rechaza al personal, dueño incluido (REQ-043.6, ADR-029). El
`check` impide encender el aviso en un negocio no habilitado aunque el dueño escriba la columna por
la API, así que las funciones de §12.2 que leen `whatsapp_auto_enabled` no cambian. `0040` habilita
a Filo (`slug = 'filo'`); en local no hace nada porque el seed no lo trae.

### 12.2 Funciones SQL

| Función | Quién | Qué | REQ |
|---|---|---|---|
| `join_queue(..., p_whatsapp_opt_in bool)` | service_role | Si viene `true` y el negocio tiene el aviso activo, pone `whatsapp_opt_in_at = now()` en la ficha, también si devuelve un turno que ya existía | 041.2, 043.3 |
| `set_whatsapp_opt_out(p_token)` | service_role | Baja desde "Mi turno" | 042.1, 042.3 |
| `whatsapp_opt_out_by_phone(p_business_id, p_phone)` | service_role | Baja por respuesta "PARAR" | 042.2, 042.3 |
| `claim_notification(p_ticket_id, p_kind)` | service_role | Revisa negocio activo, permiso vigente y tope del mes; inserta `claimed` con `on conflict do nothing`; pone `tickets.notified_at = now()` salvo que el turno ya tenga un aviso manual (`notified_by` no nulo), que se conserva. Devuelve `claimed`, `duplicate`, `no_consent`, `disabled` o `cap_reached` | 040.3, 040.6, 041.5, 043.1, 043.3 |
| `skip_two_left(p_ticket_id)` | service_role | Inserta `skipped` para el turno recién creado | 040.2 |
| `set_notification_status(p_status, p_id, p_meta_message_id, p_error)` | service_role | Actualiza estado por `p_id` o, sin él, por `p_meta_message_id`. Solo avanza (`claimed` → `sent` → `delivered` o `failed`) y devuelve si hubo cambio. Con `failed` limpia `notified_at` solo si `notified_by` es nulo (no borra un aviso manual) | 040.7 |
| `get_notification_queue(p_business_id)` | service_role | Con el aviso activo: negocio, `queue_snapshot`, turnos `waiting` y `called` de hoy con celular, nombre y token, avisos registrados en cualquier estado y `staleClaims`. Apagado: solo `{enabled: false}` | 040.1, 040.3, 040.5, 040.7, 043.3 |
| `notification_id(p_ticket_id, p_kind)` | service_role | Id del aviso recién reclamado, porque `claim_notification` devuelve solo texto | 040.7 |
| `notification_month_stats(p_business_id)` | dueño | `{sent, failed, capReached}`, mes de Bogotá. Recibe el negocio como `birthdays_this_week` | 043.2 |
| `whatsapp_inbound_context(p_phone)` | service_role | `{optOutBusinessIds, contactPhone}` de un mensaje entrante (`0038`, §12.5) | 042.2, 042.4, 042.5 |
| `claim_whatsapp_reply(p_phone)` | service_role | Ventana móvil de 24 h de la respuesta automática (`0038`, §12.5) | 042.4 |
| `customer_has_whatsapp_consent(p_slug, p_phone)` | service_role | ¿La ficha de ese celular tiene permiso vigente? (`0039`, §12.6) | 041.1, 041.3 |
| `get_public_business`, `get_ticket_by_token` | service_role | Agregan `whatsappAutoEnabled` y `whatsappConsent` (activo y con permiso vigente) (`0039`) | 042.1, 043.3 |

El tope cuenta las filas que no son `skipped` del mes, dentro de `claim_notification` con un bloqueo
por negocio (`pg_advisory_xact_lock`) para que no se pase por concurrencia.

Auxiliares de `service_role`: `whatsapp_consent_active(opt_in, opt_out)` (regla de permiso vigente),
`set_whatsapp_opt_in(negocio, celular)` y `notification_cap_reached(negocio)`.

### 12.3 Canal

`NotificationChannel` (§6.5) gana `CloudApiChannel` en `src/lib/notifications/cloud-api.ts`:

- `sendTemplate({ phoneE164, template, params })` → `POST /{phone_number_id}/messages` de la Graph
  API con `fetch`, timeout de 5 s y sin reintentos en línea. Devuelve `{ ok, messageId }` o
  `{ ok: false, code }`. Nunca lanza. `code` es el de Meta o uno de `http_<estado>`,
  `invalid_response`, `timeout` y `network`. El timeout cubre también la lectura del cuerpo. Plantillas
  con idioma `es`, que debe coincidir con el aprobado en Meta.
- `sendText({ phoneE164, body })` para la respuesta automática y la confirmación de baja (dentro de la ventana de 24 h
  que abrió el cliente al escribir).
- Variables de entorno de solo servidor: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`,
  `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`. Las pone Henry en Vercel. Sin cualquiera de las cuatro
  `cloudApiChannelFromEnv()` devuelve null y el canal queda inactivo (REQ-043.3): sin las del webhook
  no llegarían los estados ni "PARAR".
- En pruebas se inyecta un canal falso; ninguna prueba toca la red (REQ-043.4). Los E2E corren el
  servidor real con `WHATSAPP_FAKE_CHANNEL=1`: `cloudApiChannelFromEnv()` devuelve el mismo canal con un
  `fetch` falso, gana sobre las credenciales y se ignora en Vercel (`VERCEL` definido).

Plantillas de utilidad a registrar en Meta (idioma español):

- `turno_faltan_dos`: "Hola {{1}}, en {{2}} ya casi es tu turno (≈ {{3}}). Ve saliendo. Sigue tu turno aquí: {{4}}"
- `turno_te_llaman`: "{{1}}, te están llamando en {{2}}. Tienes {{3}} minutos para llegar. Tu turno: {{4}}"

### 12.4 Quién decide y cuándo se envía

No hay pg_net ni un proceso aparte. El estimado vive en TypeScript (§4), así que la decisión también:

- `pickNotifications(input)` en `src/lib/domain/queue-notifications.ts`, función pura y probada con
  unitarias: recibe el resultado de `estimateQueue`, el celular de los turnos en espera, los turnos
  `called` y los avisos ya registrados en cualquier estado; devuelve qué enviar, primero los llamados.
  No revisa permiso, activación ni tope: eso lo hace `claim_notification`. Regla de "faltan 2": `ahead <= 2`, `waitMin` no nulo y sin motivo de bloqueo
  (`reason` vacío), lo que cubre barbero en pausa y "Esperando a que haya quién te atienda" (REQ-040.4).
- `dispatchQueueNotifications(businessId, deps)` en `src/lib/notifications/dispatch.ts`, con `deps`
  (gateway, canal, `appUrl`) inyectados: si el negocio no tiene el aviso activo sale de una; si no,
  lee `get_notification_queue`, llama `pickNotifications`, hace `claim_notification` y envía solo si
  devolvió `claimed`. Si Meta rechaza, `set_notification_status` con `failed`.
- Se llama con `after()` de Next.js al final de **toda** acción que cambia la fila: tomar turno,
  turno manual, llamar, llamar con barbero, deshacer llamado, iniciar, terminar, no llegó, cancelar,
  reasignar, mover, cambio de estado del barbero y cancelar desde "Mi turno". Va después de responder:
  una falla o demora de Meta no afecta la acción (REQ-040.7). Se centraliza en un helper
  `afterQueueChange(businessId)` (`src/lib/notifications/after-queue-change.ts`) y una prueba revisa
  que cada acción lo use. Usa `cloudApiChannelFromEnv()`: sin credenciales no agenda nada ni toca la
  base (REQ-043.3). `getChannel()` sigue siendo wa.me para el botón manual.
- Tomar turno y turno manual llaman antes `skip_two_left` si el turno quedó con `ahead <= 2` (REQ-040.2),
  con `registerNewTicket(gw, token, existing)` en `src/lib/queue/public-queue.ts`. Una falla ahí no
  hace fallar el turno. Un turno que ya existía no se marca.
- `{tiempo}` de `turno_faltan_dos` es `waitMin` con mínimo 5 ("≈ 0 min" no se entiende).
- La función de cierre automático (`close_expired_queues`) no pasa por aquí y no hace falta: solo
  cancela turnos.
- **Autocorrección**: si una ejecución muere antes de enviar, el `claimed` queda sin mensaje. Una fila
  `claimed` de más de 2 minutos sin `meta_message_id` se marca `failed` (`error_code = stale_claim`)
  al siguiente `dispatchQueueNotifications` y vuelve al botón manual.

### 12.5 Webhook

`src/app/api/whatsapp/webhook/route.ts`:

- `GET`: verificación de Meta con `WHATSAPP_VERIFY_TOKEN`.
- `POST`: valida `X-Hub-Signature-256` (HMAC-SHA256 del cuerpo crudo con `WHATSAPP_APP_SECRET`,
  comparación en tiempo constante); firma inválida → 401 (REQ-043.5). Responde 200 rápido y procesa
  con `after()`. Meta puede repetir eventos, así que todo es idempotente.
- Estados de mensaje: `sent`, `delivered`, `failed` → `set_notification_status` por
  `meta_message_id` (un `delivered` no retrocede a `sent`).
- Mensajes entrantes: `normalizeOptOut(text)` (quita tildes, espacios y mayúsculas) igual a `PARAR` →
  baja y confirmación. Cualquier otro → respuesta automática, como máximo una vez en 24 h por celular
  (REQ-042.4). El contenido del mensaje no se guarda ni se registra.
- `src/proxy.ts` deja pasar esta ruta sin sesión: su `matcher` no incluye `/api`.
- Lógica pura en `src/lib/domain/whatsapp-webhook.ts` (firma, lectura del cuerpo, textos) y eventos en
  `src/lib/notifications/webhook.ts`, con gateway y canal inyectados.

**De qué negocio es un mensaje entrante** (ADR-028). La instalación tiene un solo número (variables de
entorno globales): el `phone_number_id` del evento no distingue negocios y nada liga un celular a uno
solo, porque `customers` es único por `(business_id, phone_e164)`. Migración `0038_whatsapp_inbound`
(solo `service_role`):

- **Baja en todos los negocios.** El cliente no elige negocio al responder "PARAR" a un número
  compartido, así que se retira el permiso en cada ficha de ese celular con permiso vigente, tenga el
  negocio el aviso activo o no. `whatsapp_inbound_context(p_phone)` devuelve
  `{optOutBusinessIds, contactPhone}` y el webhook llama `whatsapp_opt_out_by_phone` por cada negocio.
  Se confirma solo si alguno cambió.
- **Número de contacto.** `contactPhone` sale del negocio que le envió el aviso más reciente a ese
  celular (`sent` o `delivered`). Si nunca recibió uno, del único negocio con `whatsapp_auto_enabled`.
  Si son varios o ninguno, null, y la respuesta omite el número (REQ-042.5).
- **Ventana móvil de 24 h.** `check_rate_limit` usa ventanas fijas que cortan a las 19:00 de Bogotá y
  dejaría pasar dos respuestas a las 18:59 y a las 19:01. `claim_whatsapp_reply(p_phone)` guarda en
  `rate_limits` con la clave `wa-reply:<celular>` y solo devuelve `true` si no hay registro de esa
  clave en las últimas 24 h. `check_rate_limit` deja de limpiar esas claves, porque borra al azar lo
  que tenga más de 2 horas; las vencidas las limpia `claim_whatsapp_reply`.
- **Eventos repetidos.** La baja también gasta la ventana de 24 h: un "PARAR" repetido ya no encuentra
  permiso y sin esto recibiría la respuesta automática. Quien escribe "PARAR" sin tener permiso recibe
  la respuesta automática como cualquier otro mensaje.
- **Supresión.** `anonymize_customer` borra también `wa-reply:<celular>` (REQ-018.6).

El celular llega como `from` sin `+` y se normaliza con `normalizePhoneCO`. Un número no colombiano no
tiene ficha: se ignora, sin respuesta. Límite conocido: un `failed` que llegue antes de que el envío
guarde `meta_message_id` no encuentra la fila y se pierde.

### 12.6 Pantallas

- Formulario de turno: casilla o línea de REQ-041.1/041.3. El estado sale de una acción pública
  análoga a `customerHasBirthday` (`customerHasWhatsappConsent`); `getPublicBusiness` agrega
  `whatsappAutoEnabled` (requiere flag y credenciales). Igual que el cumpleaños, aparece cuando hay un
  celular válido. La casilla marcada vale para ese celular: otro celular la encuentra sin marcar.
- "Mi turno": "No quiero avisos por WhatsApp" (REQ-042.1) con confirmación, también en `in_service`
  (turno activo según REQ-003.5).
- Filas del barbero y del dueño: "Avisado ✓" igual que hoy; el botón sigue (REQ-040.8).
- `/admin/mensajes`: textos automáticos de solo lectura y contadores del mes (REQ-040.9, REQ-043.2),
  solo con el aviso activo y credenciales. Los textos viven en `src/lib/notifications/auto-messages.ts`.
- `/admin/negocio`: interruptor del aviso y número de contacto (REQ-043.3, REQ-042.4). Sin credenciales
  del servidor la sección no aparece y `saveWhatsAppSettings` no deja activar: no habría qué activar.
  Tampoco aparece si el negocio no está habilitado (`whatsapp_allowed`, REQ-043.6), y la acción no
  deja activar.
- Aviso de privacidad por defecto: párrafo de WhatsApp (REQ-041.6) en `default_privacy_text`. Rige para
  negocios nuevos; los que ya existen publican una versión nueva (REQ-002.5).

### 12.7 Pruebas

- pgTAP `0036`: permiso vigente con sus fechas; `claim_notification` en cada resultado, duplicado,
  tope 3.000 y mes siguiente; `failed` no borra un aviso manual; RLS y permisos (ADR-019).
- pgTAP `0038`: a quién se le retira el permiso, número de contacto en cada caso, ventana móvil de
  24 h, que `check_rate_limit` no la borre y supresión.
- pgTAP `0037`: lecturas con el aviso apagado y activo, `claimed` vencidos y permisos (ADR-019).
- pgTAP `0039`: permiso de la ficha, campos nuevos apagado y activo, aviso por defecto y permisos.
- pgTAP `0040`: el dueño no cambia `whatsapp_allowed`, no enciende el aviso sin habilitación y
  `service_role` sí; nace en false.
- Unitarias: `pickNotifications` (2, 1 y 0 delante, salto de 4 a 1, sube y baja, pausa, sin tiempo,
  `no_capable`, sin celular), `normalizeOptOut`, firma del webhook, `CloudApiChannel` con `fetch`
  falso, y que cada acción de la fila llame `afterQueueChange`: corre las acciones con Supabase falso
  y una lista exhaustiva obliga a clasificar cualquier acción nueva.
- Integración: `dispatchQueueNotifications` contra Postgres local con canal falso; webhook de estado
  y de "PARAR".
- E2E (Pixel 7 + iPhone 13): casilla, línea con permiso vigente, baja en "Mi turno", y "Avisado ✓" con
  canal falso. Ninguna manda mensajes reales.

## 13. Hito 7 — Membresía familiar (REQ-044…REQ-048, ADR-030)

Migraciones `0041_memberships.sql` (datos y familia), `0042_membership_sales.sql` (cuota, cobro y
anulación), `0043_membership_reports.sql` (caja, semana, "Mi turno", filas y aviso de privacidad) y
`0044_membership_template.sql` (plantilla de renovación para los negocios que ya existen), cada una
con su pgTAP y permisos explícitos (ADR-019). Todo nace apagado: sin activar el plan nada
cambia en la fila ni en la caja.

### 13.1 Datos

| Tabla | Cambio | REQ |
|---|---|---|
| `membership_plans` (nueva) | `business_id` PK, `enabled bool not null default false`, `price int null check (> 0)`, `cuts_per_period int null check (1..100)`, `discount_pct int null check (0..100)`, `updated_at`; `check (not enabled or (price, cuts_per_period, discount_pct) no nulos)` | 044.1, 044.2 |
| `services` | `counts_for_membership bool not null default false`. `0041` lo pone en true para los servicios que se llaman "Corte" (sin importar mayúsculas) | 044.1 |
| `family_memberships` (nueva) | `id, business_id, holder_customer_id, created_at, created_by`; FK compuestas con `business_id` (`customers_business_id_uniq` nueva). Se llama así porque `memberships` ya es el personal del negocio (§2, `0002`); corrección del 2026-11-02 en T-071, aprobada por Henry. Donde §13 dice "membresía" como tabla, es esta | 046.1 |
| `membership_members` (nueva) | `id, business_id, membership_id, customer_id, added_at, removed_at null`; índice único parcial `(membership_id, customer_id) where removed_at is null`. El titular es un miembro más | 046.1, 046.4 |
| `membership_periods` (nueva) | `id, business_id, membership_id, sale_id unique, starts_on date, ends_on date, cuts_total int, price int, discount_pct int, status enum('active','voided')`. `ends_on = starts_on + 29`. Copia del plan al pagar | 044.4, 045.3 |
| `sale_items` | `kind` agrega `'membership'` (la cuota); columnas `membership_period_id uuid null` y `membership_benefit enum('cut','discount') null` en las líneas de servicio | 045.1, 047.1, 047.2 |
| `sales` | `membership_total int not null default 0` (cuotas). `total = services_total + products_total + membership_total` | 045.1, 048.3 |
| enum `message_template_key` | agrega `'membership_renewal'`: "Hola {nombre}, la membresía familiar en {negocio} vence el {fecha}. Renuévala en tu próxima visita." (negocios nuevos en `create_business`; los existentes, en `0044`, porque un valor nuevo de enum no se usa en la misma transacción que lo agrega, como en `0034`) | 048.4 |

Periodo **vigente** de una membresía en la fecha `d`: el periodo `active` con
`starts_on ≤ d ≤ ends_on`. **Cortes usados** = líneas `membership_benefit = 'cut'` de ese periodo en
ventas `active`. Disponibles = `cuts_total − usados`. No se guarda un contador: anular una venta
devuelve el corte solo (REQ-047.8).

Un celular en una sola membresía vigente (REQ-046.3): al agregarlo, si es miembro sin `removed_at`
de otra membresía con periodo vigente o futuro, `MEMBER_IN_OTHER_FAMILY` (P0004); si la otra no
tiene periodo vigente ni futuro, se le pone `removed_at` allí y entra a la nueva. Máximo 5 sin
`removed_at` → `FAMILY_FULL`.

Anonimizar una ficha (REQ-018.6) le pone `removed_at`; si era titular, la membresía queda sin
titular visible pero conserva periodos y ventas. Fusionar fichas (REQ-018.5) pasa las filas de
`membership_members` y la titularidad a la ficha que se conserva. Si las dos fichas están en
familias distintas con periodo vigente o futuro, `merge_customers` rechaza con `BOTH_IN_FAMILIES`
(P0004), como `BOTH_REWARDS_PENDING`: el dueño primero saca a una de su familia (Henry,
2026-11-02, T-071). Si solo una de las familias la retiene, se queda en esa; si ninguna, en la de la
ficha que se conserva.

Celular inválido en `create_membership` / `add_membership_member` → `INVALID_PHONE` (P0004);
agregar a alguien que ya está en esa familia devuelve su fila sin error.

### 13.2 RLS

| Tabla | Dueño | Barbero |
|---|---|---|
| `membership_plans` | select; cambios solo con `save_membership_plan` | sin acceso |
| `family_memberships`, `membership_members`, `membership_periods` | select; cambios solo con funciones | sin acceso directo: lo que necesita sale de `membership_status` |

`services.counts_for_membership` lo cambia el dueño con la política que ya tiene sobre `services`.

### 13.3 Funciones SQL

- `save_membership_plan(p_business_id, p_enabled, p_price, p_cuts, p_discount_pct)`: solo dueño.
  Encender sin valores o sin ningún servicio con `counts_for_membership` → `PLAN_INCOMPLETE`
  (REQ-044.2). Cambiar valores no toca periodos pagados (REQ-044.4).
- `create_membership(p_business_id, p_holder_phone, p_holder_name)`,
  `add_membership_member(p_membership_id, p_phone, p_name)`, `remove_membership_member(p_member_id)`:
  solo dueño. Crean la ficha si no existe (REQ-046.2), sin permiso de WhatsApp ni fecha de aviso de
  privacidad: esos los da el cliente al tomar turno.
- `register_membership_fee(p_membership_id, p_payments jsonb)`: solo dueño (REQ-045.2), plan
  encendido. Crea una venta sin barbero ni turno, con una línea `kind = 'membership'` por el precio
  del plan, `membership_total = price`, comisión 0, y el periodo: `starts_on` = hoy (Bogotá), o el
  día siguiente al `ends_on` del último periodo `active` si ese termina hoy o después (REQ-045.4).
  Respeta `sales_block_closed_day`.
  Implementado en T-072 (2026-11-02): plan apagado → `PLAN_DISABLED` (P0004); familia que no existe →
  `MEMBERSHIP_NOT_FOUND`; pagos que no suman el precio → `PAYMENTS_MISMATCH`. La venta queda a
  nombre del titular (`customer_id`), la línea se llama "Membresía familiar" con
  `ref_id` = la familia y `membership_period_id` = su periodo. El día cerrado lo rechaza
  `sales_guard` (`CASH_DAY_CLOSED`, P0009), que es lo que la spec llama `sales_block_closed_day`.
  `sale_items_discount_reason_ck` ya acepta sin motivo las líneas con `membership_benefit`
  (REQ-047.3). Un periodo `voided` no cuenta para encadenar.
- `membership_status(p_business_id, p_customer_id, p_day date default hoy)` → jsonb `{membershipId,
  periodId, cutsTotal, cutsLeft, endsOn, discountPct}` o null. Null si el plan está apagado
  (REQ-044.5). La usan el cobro, "Mi turno" y las filas.
- `register_sale` (redefinida): una línea de servicio puede traer `"membership": true`. El servidor
  decide: con cortes disponibles, `membership_benefit = 'cut'` y `discount = unit_price`; sin cortes,
  `'discount'` y `discount = round(unit_price × discount_pct / 100)`. Rechazos: servicio que no gasta
  cortes → `NOT_MEMBERSHIP_SERVICE`; sin periodo vigente o plan apagado → `NO_MEMBERSHIP`; dos
  beneficios en la misma venta (membresía + premio, o dos líneas de membresía) →
  `ONE_BENEFIT_PER_SALE` (REQ-047.5). La línea con membresía no necesita `discount_reason` y el
  barbero puede mandarla (REQ-047.3). `kind = 'membership'` no se acepta aquí: la cuota va por su
  función.
  Implementado en T-073 (2026-11-02): `membership_status` exige ser del negocio (`FORBIDDEN` si no)
  y no se abre a `anon`; cortes disponibles nunca bajan de 0. En `register_sale`: la línea con
  membresía va con `qty = 1` (si no, `ONE_BENEFIT_PER_SALE`); el descuento que mande la pantalla se
  ignora; membresía en un producto → `NOT_MEMBERSHIP_SERVICE` (REQ-047.2); `kind = 'membership'` →
  `INVALID_LINE`; venta sin cliente → `NO_MEMBERSHIP`. Para que dos cobros a la vez no gasten el
  mismo corte, los usados se cuentan otra vez con el periodo bloqueado (`for update`). El descuento
  del plan se redondea al peso, .5 hacia arriba (`membershipDiscount` en `commission.ts`).
- Sello (REQ-047.7): el sello se pone cuando el turno pasa a `done`, antes del cobro. Si la venta
  gasta un corte (`'cut'`) y tiene turno, `register_sale` borra el sello de ese turno y descuenta la
  tarjeta; si ese sello la había completado y el premio no se canjeó, la tarjeta vuelve a `active`.
  Con `'discount'` el sello se queda.
- `void_sale` (redefinida): venta de cuota → solo si el periodo no tiene cortes usados en ventas
  `active` (si no, `MEMBERSHIP_IN_USE`), y el periodo pasa a `voided` (REQ-045.7). Venta con corte →
  el corte vuelve solo, por la definición de "usados" (REQ-047.8), y el sello quitado se repone.
  Implementado en T-073: no se guarda qué sello se quitó. Si la venta tiene una línea `'cut'`, turno
  y cliente, y el turno no tiene sello, se le pone con las reglas de `tickets_after_done` (programa
  encendido, servicio que cuenta para fidelidad, sin premio pendiente); si con él la tarjeta llega a
  la meta, vuelve a `completed`. Una venta con `'discount'` nunca tocó el sello, y anularla no lo toca.
- `cash_day_summary` / `close_cash_day` / `weekly_summary` agregan `membershipFees` (Σ
  `membership_total`) y `membershipCuts` `{count, listValue}` (líneas `'cut'`), REQ-048.3.
- `get_ticket_by_token` agrega `membership` (lo de `membership_status`, sin datos de otros miembros,
  REQ-048.1). Las lecturas de las filas agregan `isMember` (REQ-048.2).
  Implementado en T-075 (2026-11-03), en `0043`: `membership` es lo de `membership_status` sin
  `membershipId` ni `periodId` (`{cutsTotal, cutsLeft, endsOn, discountPct}` o null). Las filas leen
  `membership_member_ids(p_business_id, p_customer_ids uuid[])`: de esos clientes, los miembros sin
  `removed_at` con periodo vigente hoy; vacío con el plan apagado; personal del negocio (`FORBIDDEN`
  si no), nunca `anon`.
- `memberships_expiring(p_business_id)`: membresías cuyo último periodo `active` termina en los
  próximos 7 días y no tiene uno siguiente pagado, con titular y celular (REQ-048.4).
  Implementado en T-074 (2026-11-02): `memberships_expiring(p_business_id, p_today default hoy)`,
  solo dueño (`FORBIDDEN`). "Próximos 7 días" = hoy y los 6 siguientes (Bogotá), como
  `birthdays_this_week`; vencidas no salen. Tampoco salen las familias cuyo titular ya no es miembro
  (no hay a quién escribirle), fue eliminado (REQ-018.6) o está marcado "No contactar" (REQ-020.5).
  Devuelve `membership_id, customer_id, name, phone_e164, ends_on`, la más próxima primero. El valor
  `membership_renewal` del enum y `create_business` con la plantilla van en `0043`; `0044` la agrega
  a los negocios existentes. La plantilla usa la variable nueva `{fecha}` ("8 de noviembre").
- `default_privacy_text` agrega el párrafo de la membresía (REQ-048.5).
  Implementado en T-076 (2026-11-03), en `0043`: `cash_day_summary` y `weekly_summary` redefinidas;
  `close_cash_day` no hace falta redefinirla porque guarda la foto de `cash_day_summary` (las dos
  líneas quedan en `cash_closures.totals`). `membershipCuts` cuenta las líneas `'cut'` de ventas
  `active` y su valor de lista (`unit_price × qty`); un descuento de membresía no es un corte. El
  párrafo del aviso: el titular entrega el nombre y el celular de los miembros solo para reconocerlos
  al cobrar y declara que ellos lo autorizaron.

### 13.4 Comisión (cambia §5.1, ADR-030)

```
services_discount = Σ discount                                   (incluye premio y membresía)
commission_base   = services_total + Σ discount de líneas con is_reward o membership_benefit
membership_total  = Σ line_total de líneas kind = 'membership'   (sin comisión)
total             = services_total + products_total + membership_total
```

**Ejemplo E — corte de membresía.** Corte $ 25.000, Juan 60 %, quedan cortes. `discount = 25.000`,
`services_total = 0`, `total = 0`, `commission_base = 25.000`, `commission_amount = 15.000`. El
cierre lo muestra en "Cortes de membresía: 1 · $ 25.000".

**Ejemplo F — agotados, 20 % de descuento.** Corte $ 25.000, Juan 60 %. `discount = 5.000`,
`services_total = 20.000`, `total = 20.000`, `commission_base = 25.000`, `commission_amount = 15.000`
(no 12.000: ADR-030).

**Ejemplo G — cuota.** Plan $ 80.000, efectivo. `membership_total = 80.000`, `total = 80.000`,
comisión 0, sin barbero. El cierre: "Cuotas de membresía: $ 80.000".

### 13.5 Server actions y pantallas

- `/admin/membresias` (nueva, dueño): plan (precio, cortes, %, servicios que cuentan, interruptor);
  lista de familias con titular, miembros, periodo vigente y cortes; crear familia, agregar o quitar
  miembro, "Cobrar cuota" (medio de pago) y "Vencen esta semana" con botón `wa.me`. Acciones en
  `src/lib/actions/memberships.ts`.
  Implementado en T-074: los cortes de cada familia salen de `membership_status` con el primer
  miembro activo (con el plan apagado no se llama y la tarjeta dice "La membresía está apagada");
  "Pagada hasta" muestra el último periodo pagado por adelantado. La cuota se cobra en un solo medio
  de pago, por el precio del plan.
- Panel de cobro (REQ-023): si `membership_status` trae periodo, "Usar membresía" marcado en la línea
  del servicio que cuenta, con "Corte de membresía (quedan X)" o "Descuento de membresía X %". Si el
  cliente también tiene premio, el premio no se ofrece en esa venta.
  Implementado en T-075 (2026-11-03): "Usar membresía" va marcado en la primera línea cuyo servicio
  gasta cortes (también si el servicio se elige después); se puede pasar a otra línea que gaste
  cortes o desmarcar. "quedan X" son los cortes
  que siguen después de este (lo mismo que verá "Mi turno" después del cobro). Mientras la membresía
  está en uso, el botón del premio no sale; si se desmarca, vuelve. La línea con membresía no lleva
  el descuento manual del dueño. **Decisión de Henry (2026-11-02):** en "Nueva venta" hay un campo
  opcional "Celular del cliente" que busca la ficha (sin anonimizar) y su `membership_status`, y se
  manda a `register_sale` como `p_customer_id`; no crea fichas nuevas (acción `findCheckoutCustomer`).
- "Mi turno": "Membresía familiar: quedan X de N cortes · vence el <día>" (REQ-048.1). El <día> se escribe
  como en la plantilla de renovación ("26 de noviembre"); la línea sale mientras haya periodo vigente,
  también con el turno ya terminado.
- Filas del barbero y del dueño: etiqueta "Membresía" (REQ-048.2).
- Caja de hoy, cierre y semana: líneas "Cuotas de membresía" y "Cortes de membresía" (REQ-048.3).
  Implementado en T-076: recuadro aparte (`MembershipTotals`) solo si hubo cuotas o cortes
  ("Cortes de membresía: 1 · $ 25.000"); también en el texto del cierre por WhatsApp. En las ventas
  del día la línea dice "(membresía)" y un corte en $ 0 "Sin pago (membresía)".
- `/admin/mensajes`: plantilla "Membresía por vencer" editable (REQ-033).

### 13.6 Pruebas

- pgTAP `0041`: plan apagado, `PLAN_INCOMPLETE`, familia de 5, `FAMILY_FULL`,
  `MEMBER_IN_OTHER_FAMILY`, liberar de una familia vencida, quitar miembro, RLS (el barbero no ve
  nada) y permisos.
- pgTAP `0042`: cuota (solo dueño, comisión 0, día cerrado), periodo de 30 días y encadenado, corte
  en $ 0 con comisión sobre lista, descuento al agotar con comisión sobre lista, `ONE_BENEFIT_PER_SALE`,
  premio que queda disponible, sello quitado y repuesto, anular corte devuelve el corte, anular cuota
  con y sin cortes usados, cortes perdidos al vencer, plan cambiado no toca periodos pagados.
- pgTAP `0043`: totales de caja y semana con los ejemplos E–G, `membership_status`, "Mi turno",
  `isMember`, `memberships_expiring` y el aviso por defecto.
- Unitarias: `src/lib/domain/commission.ts` con los ejemplos E y F; textos de las pantallas.
- Integración: acciones de membresía contra Postgres local.
- E2E (Pixel 7 + iPhone 13): el dueño activa el plan, crea una familia y cobra la cuota; el barbero
  cobra un corte de membresía; "Mi turno" muestra los cortes que quedan.

---

## 14. Hito 8 — Citas a hora fija (REQ-049…REQ-054, ADR-033)

Migraciones `0045_appointments.sql` (datos, agenda, reservar y cancelar), `0046_appointments_queue.sql`
(llegada, prioridad, "Llamar al siguiente", cierre y vistas de la fila) y `0047_appointment_templates.sql`
(plantillas para los negocios que ya existen: un valor nuevo de enum no se usa en la misma
transacción que lo agrega, como en `0034` y `0044`), cada una con su pgTAP y permisos explícitos
(ADR-019). Todo nace apagado: sin encender las citas nada cambia en la fila.

Idea central: la **cita** vive en su propia tabla mientras no llega. Al marcar "Llegó" se vuelve un
**turno normal** (§3) con `preferred_barber_id` = su barbero y un `queue_order` que lo pone delante
de los sin cita de ese barbero. Desde ahí, caja, fidelidad, membresía, avisos de WhatsApp y
"Mi turno" funcionan sin cambios.

### 14.1 Datos

| Tabla | Cambio | REQ |
|---|---|---|
| `businesses` | `appointments_enabled bool not null default false` | 049.1 |
| `barbers` | `accepts_appointments bool not null default false` | 049.2 |
| `appointments` (nueva) | `id, business_id, customer_id → customers, customer_name, customer_phone_e164, service_id, service_name, service_duration_min, service_price, barber_id → barbers (not null), any_barber bool` (eligió "El que esté libre"), `starts_at timestamptz, ends_at timestamptz` (= starts_at + duración), `business_day date` (día Bogotá de `starts_at`), `status appointment_status`, `public_token text unique` (22 chars base64url, como `tickets`), `ticket_id uuid null unique → tickets`, `source enum('public','owner')`, `cancel_reason enum('customer','business') null`, `created_by uuid null, created_at, arrived_at, cancelled_at`. FK compuestas con `business_id`. Índices `(business_id, business_day, status)`, `(barber_id, starts_at)` y único parcial `(business_id, customer_phone_e164) where status = 'booked'` | 050.2, 050.5 |
| enum `appointment_status` (nuevo) | `'booked'` (pendiente), `'arrived'`, `'cancelled'`, `'no_show'` | 051, 052 |
| `tickets` | `appointment_id uuid null unique → appointments`; `scheduled_at` = `starts_at` solo si llegó a tiempo (REQ-052.2); null si perdió la hora (REQ-052.3) | 052.2, 052.3 |
| enum `message_template_key` | agrega `'appointment_confirm'` ("Hola {nombre}, tu cita en {negocio} es el {fecha} a las {hora}. Aquí la ves o la cancelas: {enlace}"), `'appointment_reminder'` ("Hola {nombre}, te recordamos tu cita mañana {fecha} a las {hora} en {negocio}. Si no puedes venir, cancélala aquí: {enlace}") y `'appointment_cancelled'` ("Hola {nombre}, tuvimos que cancelar tu cita del {fecha} a las {hora} en {negocio}. Reserva otra aquí: {enlace}"). Negocios nuevos en `create_business`; los existentes en `0047` | 054.5 |

Definiciones (todas en Bogotá):

- **Tolerancia** = 10 minutos (constante; ADR-033).
- Cita **pendiente** = `status = 'booked'`. **Perdió la hora** = pendiente y `now() > starts_at + 10 min`.
- **Hueco ocupado** del barbero b = `[starts_at, ends_at)` de sus citas `booked` que no perdieron la
  hora, y de sus citas `arrived` a tiempo cuyo turno aún no termina (`ticket.status in ('waiting',
  'called','in_service')`).
- Una cita pendiente por celular (REQ-050.5): el índice único parcial. Antes de insertar,
  `book_appointment` pasa a `no_show` las citas del mismo celular que perdieron la hora, para que no
  estorben.
- **Hora libre** de b para el servicio s a la hora h: b activo, `accepts_appointments`, hace s
  (`barber_does_service`), y `[h, h + duración)` no se cruza con ningún hueco ocupado de b.

### 14.2 RLS

| Tabla | Dueño | Barbero |
|---|---|---|
| `appointments` | select de su negocio; cambios solo con funciones | select de las suyas de hoy (`barber_id = my_barber_id(business_id) and business_day = business_day_bogota(now())`), REQ-054.6 |

`anon` sin acceso (ADR-009): la reserva y "Mi cita" usan server actions con `service_role`.
`businesses.appointments_enabled` y `barbers.accepts_appointments` los cambia el dueño con
`save_appointment_settings` (las políticas de update existentes no las exponen al barbero).

### 14.3 Funciones SQL

- `save_appointment_settings(p_business_id, p_enabled, p_barber_ids uuid[])`: solo dueño (REQ-049.6).
  Reemplaza el conjunto de barberos que reciben citas (solo activos). Apagar no toca citas
  existentes (REQ-049.1).
- `appointment_slots(p_business_id, p_service_id, p_barber_id uuid null, p_day date, p_min_start
  timestamptz)` → `table(starts_at timestamptz, barber_ids uuid[])`: horas cada 15 min desde
  `opens_at` del día hasta `closes_at − duración`; filtra `p_day` entre hoy y hoy + 7 (REQ-049.4),
  días `is_closed` o con `queue_override = 'closed'` para ese día (REQ-049.5), `starts_at ≥
  p_min_start` y barberos con hora libre (REQ-049.3). Con `p_barber_id` null devuelve las horas en
  que hay al menos uno. La llaman `public_appointment_slots(p_slug, …)` (service_role, `p_min_start
  = now() + 1 h`) y el dueño (`p_min_start = now()`, REQ-050.6). Citas apagadas → sin filas.
- `book_appointment(p_business_id, p_service_id, p_barber_id null, p_starts_at, p_name, p_phone,
  p_privacy_version, p_source)` → la cita. Pasos: citas encendidas (`APPOINTMENTS_DISABLED`);
  celular válido (`INVALID_PHONE`); la hora está en `appointment_slots` con el mínimo que toca según
  `p_source` (`SLOT_UNAVAILABLE`); `pg_advisory_xact_lock` por barbero (con "cualquiera", por cada
  candidato en orden) y se vuelve a revisar el cruce dentro del candado (`SLOT_TAKEN`, REQ-050.4);
  "cualquiera" → el de menos citas `booked`/`arrived` ese día, empate por `sort_order` (REQ-050.3);
  cita pendiente del mismo celular → devuelve `{token, existing: true}` con la que tiene, como
  `join_queue` (REQ-050.5; corrección de T-078: antes decía error `APPOINTMENT_EXISTS`);
  ficha y aviso de privacidad igual que `join_queue` (REQ-050.2). Público: `public_book_appointment(p_slug, …)`
  con `check_rate_limit` como `join_queue` (REQ-050.7). Dueño: `p_source = 'owner'`, solo `is_owner_of`.
- `get_appointment_by_token(p_token)` → negocio (nombre, slug, dirección), día, hora, duración,
  barbero, servicio, precio, estado, si perdió la hora y el `public_token` del turno si llegó
  (REQ-051.1, 051.4, 051.5). Nunca el celular (REQ-051.6). Solo service_role.
- `cancel_appointment_by_token(p_token)`: pendiente → `cancelled`, `cancel_reason = 'customer'`
  (REQ-051.2); otra cosa → `NOT_CANCELLABLE`. Idempotente si ya está cancelada por el cliente.
- `cancel_appointment(p_id)`: solo dueño; pendiente → `cancelled`, `cancel_reason = 'business'`
  (REQ-054.2).
- `reassign_appointment(p_id, p_barber_id)`: solo dueño; el barbero nuevo debe tener la hora libre
  (`SLOT_TAKEN` / `BARBER_CANT_DO_SERVICE`); pone `any_barber = false` (REQ-054.2).
- `mark_appointment_arrived(p_id)` → el turno. Barbero de la cita o dueño (`FORBIDDEN`); solo
  `booked` del día (`NOT_ARRIVABLE`). Si `any_barber` y su barbero está `paused`/`off`, se cambia por
  un barbero presente que haga el servicio, el que quede libre antes (REQ-052.5); si no hay, se
  queda. Crea el turno con `source = 'manual'`, los datos de la cita, `preferred_barber_id` =
  barbero y `appointment_id`:
  - A tiempo (`now() ≤ starts_at + 10 min`): `scheduled_at = starts_at` y `queue_order` delante de
    todos los `waiting` de hoy sin `scheduled_at` que su barbero podría atender, y detrás de los
    `waiting` con `scheduled_at` < el suyo de ese barbero (REQ-052.2). Se calcula como el punto
    medio entre los dos vecinos, igual que `reorder_ticket`; si no hay hueco entero, se renumera la
    fila de hoy × 1000 conservando el orden.
  - Tarde: turno normal al final (`queue_order` = sequence × 1000, `scheduled_at` null, REQ-052.3).
  La cita pasa a `arrived` con `ticket_id`. Emite `queue_changed` (ADR-008) desde la acción.
  El índice único de celular con turno activo (REQ-003.5) aplica: si ese celular ya tiene turno
  activo, `ALREADY_IN_QUEUE`.
- `barber_next_ticket(p_barber_id)` (nueva, la usan `call_next` y la regla "solo el primero" de
  `transition_ticket`, REQ-007.8): el primer `waiting` de hoy de la lista del barbero (§4, REQ-035.9)
  en orden de `queue_order` tal que `scheduled_at is not null` **o** `now() + duración ≤ próxima`,
  donde `próxima` = el menor `starts_at ≥ now() − 10 min` de sus citas `booked` que no perdieron la
  hora (null → no hay límite) (REQ-052.4). `call_next` lo toma `for update skip locked`; si hay turnos
  pero ninguno cabe → `NEXT_APPOINTMENT` con la hora en el `detail` ("Tu próxima cita es a las
  HH:MM"); si no hay turnos → `NO_TICKETS` como hoy. `call_ticket` del dueño no cambia (REQ-012.2).
- `close_expired_queues()`: además de lo de hoy, pasa a `no_show` las citas `booked` que perdieron
  la hora y son de días anteriores o de un negocio cuyo cierre de hoy ya se procesó (REQ-052.6). No
  toca citas futuras de un día cerrado a mano (ADR-033).
- `appointments_today(p_business_id)` (dueño: todas; barbero: las suyas) → citas `booked` de hoy con
  hora, nombre, servicio, barbero, `late` (perdió la hora) y `barber_unavailable` (barbero `paused`/`off`
  o no presente hoy, REQ-054.4). Base de REQ-052.1.
- `appointments_agenda(p_business_id, p_from date, p_to date)`: solo dueño. Citas de esos días con
  estado, celular, `public_token` y `day_closed` (el día quedó sin horas por REQ-049.5) (REQ-054.1,
  054.3, 054.4).
- `queue_snapshot` agrega `scheduledAt` en cada turno en espera y `appointments` (huecos de §14.4).
  "Mi turno" toma de ahí la hora de su cita ("Cita 10:30"); `get_ticket_by_token` no cambia
  (corrección de T-079). Las filas del barbero y del dueño leen `tickets.scheduled_at` directo (RLS).
- Plantillas: `appointment_templates(negocio)` y un trigger `after insert` en `businesses`, en vez de
  redefinir `create_business` (T-079), para no pisarse con otros hitos que la cambien.
- El turno creado al llegar toma el precio vigente del servicio (trigger de `tickets`, REQ-015.3);
  la cita conserva el de la reserva para "Mi cita".

Errores nuevos (P0004 salvo `FORBIDDEN` y los indicados): `APPOINTMENTS_DISABLED`, `INVALID_NAME`,
`SLOT_UNAVAILABLE`, `SLOT_TAKEN`, `NOT_CANCELLABLE`, `NOT_ARRIVABLE`, `APPOINTMENT_NOT_FOUND` (P0002),
`NEXT_APPOINTMENT` (P0006).

Ayudantes de `0045` (T-078): `appointment_lapsed(starts_at)` (tolerancia), `barber_time_free(barber,
inicio, fin, excluir)` (hueco ocupado de §14.1), `barber_takes_appointments(barber, servicio)` y
`appointment_time_valid(negocio, inicio, duración, mínimo)` (grilla de 15 min, horario, 7 días, días
cerrados). `book_appointment` decide el mínimo por quién llama: `service_role` (portada) = ahora + 1 h;
dueño = ahora. `appointment_slots` también la puede llamar el dueño.

### 14.4 Estimado con citas (cambia §4)

`QueueInput` agrega `appointments: { barberId: string; startAt: Date; endAt: Date }[]` = huecos
ocupados de hoy de citas `booked` que no perdieron la hora (REQ-053.1, 053.2). Las citas llegadas ya
son turnos `waiting` y entran por la regla normal (REQ-053.3).

En la simulación, para un turno **sin** `scheduledAt` y un candidato b:

```
inicio(b, W) = freeAt[b]
mientras exista hueco [s, e) de b con inicio < e y inicio + W.durationMin > s:
  inicio = e
```

`b*` = argmin `inicio(b, W)` (empate: menor id); `W.startAt = inicio(b*, W)`; `freeAt[b*] =
W.startAt + duración`. Un turno con `scheduledAt` (cita llegada) usa `freeAt[b]` sin huecos. Las
posiciones no cambian (§4).

**Ejemplo H** (REQ-053.1). `now = 10:00`. Juan `available`; Pedro `busy` hasta 10:30. Cita
pendiente de Juan a las 10:20 (corte 30 min, hueco 10:20–10:50). Fila: T1 corte 30 min "cualquiera";
T2 barba 15 min pref=Juan.

| Turno | Juan | Pedro | Elegido | Espera |
|---|---|---|---|---|
| T1 | 10:00 + 30 se cruza con 10:20 → 10:50 | 10:30 | Pedro 10:30 | 30 min |
| T2 | 10:00–10:15 cabe antes de 10:20 → 10:00 | — | Juan 10:00 | 0 → "Eres el siguiente" en tiempo, posición 2 |

"Llamar al siguiente" de Juan a las 10:00 salta a T1 (no cabe) y llama a T2: coincide con el
estimado (REQ-052.4).

### 14.5 Server actions y pantallas

- `src/lib/actions/appointments.ts`: públicas (`getSlots`, `bookAppointment`,
  `cancelAppointmentByToken`) con `service_role` + rate limit; del personal (`markArrived`,
  `cancelAppointment`, `reassignAppointment`, `ownerBookAppointment`, `saveAppointmentSettings`).
  Lógica pura en `src/lib/domain/appointments.ts`: horas a mostrar ("10:15 a. m."), texto de los
  `wa.me` con las plantillas y el archivo `.ics` (RFC 5545, `DTSTART`/`DTEND` en UTC, `UID` = token).
- `/[slug]`: botón "Reservar cita" bajo "Tomar turno" si las citas están encendidas (REQ-050.1).
- `/[slug]/cita`: un paso por pantalla en el mismo formulario: servicio → barbero o "El que esté
  libre" → día (chips hoy…+7, sin los cerrados) → hora (chips) → nombre, celular, aviso de
  privacidad → "Reservar". Errores: "Esa hora se acaba de ocupar" (recarga horas), "Ya tienes una cita"
  (enlace a la suya).
- `/c/[token]` "Mi cita" (REQ-051): datos, "Agregar al calendario" (`/c/[token]/calendario`, route
  handler que devuelve `text/calendar`), "Cancelar cita" con confirmación; si llegó, redirige a
  `/t/<token del turno>`; si se canceló, perdió la hora o no vino, el estado y "Reservar otra".
  `noindex`, sin celular.
- `/app/fila` (barbero): sección "Mis citas de hoy" arriba de la fila con hora, nombre, servicio y
  "Llegó" (REQ-052.1); el turno de cita lleva la etiqueta "Cita 10:30". "Llamar al siguiente" muestra
  "Tu próxima cita es a las 10:30" con `NEXT_APPOINTMENT`.
- `/admin/fila` (dueño): "Citas de hoy" con todas, "Llegó" y el aviso de barbero ausente o en pausa
  (REQ-054.4).
- `/admin/citas` (chip "Citas" en el menú): encender/apagar y barberos que reciben citas (REQ-049),
  "Nueva cita" (REQ-050.6, con `wa.me` de confirmación), lista de hoy a +7 por día (REQ-054.1) con
  "Pasar a otro barbero" y "Cancelar" (+ `wa.me`), "Citas de mañana" con `wa.me` (REQ-054.3) y avisos
  (REQ-054.4).
- `/admin/mensajes`: las tres plantillas nuevas (REQ-054.5).
- "Mi turno": "Cita 10:30" cuando el turno viene de una cita a tiempo. La pantalla del local no
  cambia: solo muestra turnos (REQ-051.6).
- Estimados (`/[slug]`, formulario, "Mi turno", filas): el servidor arma `appointments` con
  `appointments_today` y lo pasa a `estimateQueue` (§14.4).

### 14.6 Pruebas

- pgTAP `0045`: apagadas (sin horas, `APPOINTMENTS_DISABLED`), barberos que reciben citas, horas cada
  15 min dentro del horario y antes del cierre, mínimo 1 h y máximo 7 días, día cerrado y fila
  cerrada a mano, cruce con otra cita, "cualquiera" con el de menos citas, `SLOT_TAKEN`,
  `APPOINTMENT_EXISTS`, ficha y privacidad, rate limit, dueño sin mínimo de 1 h, cancelar por token y
  por el dueño, pasar a otro barbero, RLS (barbero solo las suyas de hoy; `anon` nada) y permisos.
- pgTAP `0046`: "Llegó" a tiempo (orden delante de sin cita, detrás de cita anterior), tarde (al
  final, hora libre), "cualquiera" con barbero en pausa, `call_next` salta al que no cabe,
  `NEXT_APPOINTMENT`, la cita llegada se llama aunque no quepa nadie, el dueño fuerza, cierre → no
  vino, `appointments_today` con avisos, `appointments_agenda` y `day_closed`.
- pgTAP `0047`: plantillas en negocios nuevos y existentes.
- Unitarias: `estimateQueue` con el ejemplo H y la cita que perdió la hora; `.ics`; textos `wa.me`.
- Integración: acciones de citas contra Postgres local (reservar, carrera, cancelar, llegó).
- E2E (Pixel 7 + iPhone 13): el dueño enciende citas; el cliente reserva desde la portada, ve "Mi
  cita" y la cancela; el barbero marca "Llegó" y la llama primero.

---

## 15. Hito 9 — Tarjetas de regalo (REQ-055…REQ-059, ADR-034)

> §14 es del Hito 8 (citas), que se diseña en paralelo. Migraciones `0050_gift_card_enums.sql`
> (valores nuevos de enum, que no se pueden usar en la misma transacción que los agrega, como
> `0043`/`0044`), `0051_gift_cards.sql` (datos, venta, consulta y lista), `0052_gift_card_checkout.sql`
> (pago en `register_sale`, cuota y anulación) y `0053_gift_card_reports.sql` (caja, semana, aviso de
> privacidad y plantilla), cada una con su pgTAP y permisos explícitos (ADR-019). `0054` queda libre.
> Sin vender ninguna tarjeta nada cambia en la caja.

### 15.1 Datos

| Tabla | Cambio | REQ |
|---|---|---|
| enum `payment_method` | agrega `'gift_card'` ("Tarjeta de regalo") | 057.1 |
| enum `sale_item_kind` | agrega `'gift_card'` (la venta de la tarjeta) | 055.2 |
| enum `message_template_key` | agrega `'gift_card'`: "Hola {nombre}, aquí está tu tarjeta de regalo de {negocio} por {valor}: {enlace} Vence el {fecha}." | 056.1 |
| `gift_cards` (nueva) | `id, business_id, code text, token text unique default gen_public_token(16), sale_id uuid unique not null, buyer_customer_id uuid not null, recipient_name text null check (1..40), amount int check (amount between 10000 and 500000 and amount % 1000 = 0), sold_on date, expires_on date, status enum gift_card_status ('active','voided'), created_at, created_by`; `unique (business_id, code)`; `check (code ~ '^[A-HJKMNP-Z2-9]{8}$')`; `check (expires_on = (sold_on + interval '1 year')::date)`; FK compuestas con `business_id` | 055.3–055.6 |
| `sales` | `gift_card_total int not null default 0 check (>= 0)`. `sales_total_ck`: `total = services_total + products_total + membership_total + gift_card_total` | 055.2 |
| `sale_payments` | `gift_card_id uuid null` FK a `gift_cards`; `check ((method = 'gift_card') = (gift_card_id is not null))`; índice por `gift_card_id` | 057.1 |

**Saldo** de una tarjeta = `amount − Σ sale_payments.amount` de sus pagos en ventas `active`. No se
guarda un contador: anular una venta devuelve el saldo solo (REQ-058.2), como los cortes de la
membresía (§13.1). **Estado** que se muestra, en este orden: `voided` → "Anulada"; `expires_on <
hoy` → "Vencida"; saldo 0 → "Agotada"; si no, "Vigente". Se puede usar hasta el `expires_on`
incluido (REQ-055.5): vendida el 2026-11-03 vence el 2027-11-03; vendida el 29 de febrero vence el
28 de febrero (lo que da `interval '1 year'` en Postgres).

**Fusionar fichas** (REQ-018.5): `gift_cards.buyer_customer_id` no deja borrar la ficha de quien
compró. Hoy `merge_customers` ya falla con `SALE_IMMUTABLE` para cualquier ficha con ventas (la FK
`sales.customer_id … on delete set null` intenta cambiar la venta y `sales_guard` lo rechaza), así que
no se redefine en `0051`; el arreglo de ese bug debe mover también las tarjetas (T-090). Hecho en
`0056_merge_customers_gift_cards.sql` (2026-11-04): `merge_customers` pasa las tarjetas que compró la
ficha fusionada a la que queda (saldo, código y token no cambian).

**Código** (REQ-055.4): 8 caracteres del alfabeto `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (31 símbolos,
sin `0 O 1 I L`), al azar con `gen_random_bytes`; si choca con otro del negocio, se genera otro. Se
muestra como `K7QM-4XPA`; al escribirlo se pasa a mayúsculas y se quitan espacios y guiones
(`normalizeGiftCardCode` en `src/lib/domain/giftCard.ts`, y lo mismo en SQL). El **token** del
enlace es otro, de 16 bytes, como el de "Mi turno" (P1): saber el código no da el enlace.

### 15.2 RLS

| Tabla | Dueño | Barbero |
|---|---|---|
| `gift_cards` | select; cambios solo con funciones | sin acceso directo: lo que necesita sale de `gift_card_lookup` |
| `sale_payments.gift_card_id` | como hoy (`sale_payments`) | como hoy |

`anon` no tiene acceso; la página pública lee con `service_role` y `get_gift_card_by_token` (ADR-009).

### 15.3 Funciones SQL

- `sell_gift_card(p_business_id, p_amount, p_buyer_phone, p_buyer_name, p_recipient_name,
  p_payments jsonb)` → jsonb `{saleId, giftCardId, code, token, expiresOn}`. Solo dueño (`FORBIDDEN`).
  Valor fuera de rango o no en miles → `INVALID_AMOUNT`; celular inválido → `INVALID_PHONE`; pagos
  que no suman el valor → `PAYMENTS_MISMATCH`; un pago con `'gift_card'` → `INVALID_PAYMENT`
  (REQ-057.7). Busca o crea la ficha del comprador como `create_membership` (sin permiso de WhatsApp
  ni fecha de aviso). Crea la venta sin barbero ni turno, a nombre del comprador, con una línea
  `kind = 'gift_card'` "Tarjeta de regalo" por el valor (`ref_id` = la tarjeta),
  `gift_card_total = amount`, comisión 0, y la tarjeta con `sold_on = business_day` de la venta. El
  día cerrado lo rechaza `sales_guard` (`CASH_DAY_CLOSED`).
- `gift_card_lookup(p_business_id, p_code)` → jsonb `{giftCardId, code, recipientName, balance,
  expiresOn, status}` o null si no existe. Personal del negocio (dueño o barbero; `FORBIDDEN` si no).
  No devuelve datos del comprador. La usa el panel de cobro al escribir el código (REQ-057.1).
- `register_sale` (redefinida): un pago puede ser `{"method": "gift_card", "amount": n, "code":
  "K7QM4XPA"}`. Con la tarjeta bloqueada (`for update`, REQ-057.8) y el saldo recalculado: no existe
  en el negocio → `GIFT_CARD_NOT_FOUND`; anulada → `GIFT_CARD_VOIDED`; vencida (`expires_on <
  business_day`) → `GIFT_CARD_EXPIRED`; `amount` mayor que el saldo (o saldo 0) →
  `GIFT_CARD_INSUFFICIENT`; dos pagos con tarjeta → `ONE_GIFT_CARD_PER_SALE` (todos P0004). El pago
  se guarda con `gift_card_id`. La suma de pagos sigue siendo igual al total (`PAYMENTS_MISMATCH`). La
  comisión no cambia (REQ-057.5): se calcula con las líneas, no con los pagos.
- `register_membership_fee` (redefinida): un pago `'gift_card'` → `INVALID_PAYMENT` (REQ-057.7).
- `void_sale` (redefinida): venta con línea `'gift_card'` → solo si la tarjeta no tiene pagos en
  ventas `active` (si no, `GIFT_CARD_IN_USE`), y la tarjeta pasa a `voided` (REQ-058.1). Venta pagada
  con tarjeta → el saldo vuelve solo por la definición de saldo (REQ-058.2). Las demás reglas de
  REQ-026 (solo del día, motivo, quién) no cambian.
- `gift_cards_list(p_business_id)` → filas `id, code, recipient_name, buyer_name, buyer_phone,
  amount, balance, sold_on, expires_on, status, token` (el estado que se muestra, §15.1), las más
  nuevas primero. Solo dueño. El total "Saldo por usar" = Σ saldo de las vigentes (lo suma la
  pantalla) (REQ-059.3).
- `get_gift_card_by_token(p_token)` → jsonb `{businessName, slug, recipientName, code, amount,
  balance, expiresOn, status}` o null. Solo `service_role`. Sin comprador ni ventas (REQ-056.3).
- `cash_day_summary` / `close_cash_day` / `weekly_summary`: `byMethod.giftCard`, `giftCardsSold`
  (Σ `gift_card_total`), `giftCardsRedeemed` (Σ pagos `'gift_card'`) y `moneyIn` = `total −
  giftCardsRedeemed` (REQ-059.1, REQ-059.2). `cashExpected` sigue siendo solo efectivo. En el detalle
  del día el medio se llama "Tarjeta de regalo". `close_cash_day` guarda la foto de
  `cash_day_summary`, como en T-076.
- `default_privacy_text` agrega el párrafo de la tarjeta (REQ-059.4); `create_business` crea la
  plantilla `'gift_card'`, y `0053` se la agrega a los negocios que ya existen.

### 15.4 Caja y comisión (ejemplos)

La tarjeta no cambia la fórmula de §5.1/§13.4: es un medio de pago más. Venderla es una venta aparte,
como la cuota de la membresía:

```
gift_card_total = Σ line_total de líneas kind = 'gift_card'      (sin comisión, sin barbero)
total           = services_total + products_total + membership_total + gift_card_total
moneyIn (día)   = Σ total − Σ pagos 'gift_card'                  (plata que entró de verdad)
```

**Ejemplo H — vender.** Tarjeta de $ 50.000, pagada por Nequi. `gift_card_total = 50.000`,
`total = 50.000`, comisión 0. Saldo de la tarjeta: 50.000.

**Ejemplo I — usar en parte.** Otro día: corte $ 25.000 con Juan (60 %), pagado $ 20.000 con la
tarjeta y $ 5.000 en efectivo. `services_total = 25.000`, `total = 25.000`, `commission_base =
25.000`, `commission_amount = 15.000`. Saldo: 50.000 − 20.000 = 30.000. Ese día: "Pagado con
tarjeta de regalo $ 20.000", "Entró en plata $ 5.000", efectivo esperado $ 5.000.

**Ejemplo J — mismo día.** Se vende la tarjeta de H (Nequi 50.000) y se usa enseguida para un corte
de $ 25.000 con Juan, todo con la tarjeta. Cierre: total vendido 75.000; tarjetas vendidas 50.000;
pagado con tarjeta 25.000; entró en plata 50.000 (Nequi); efectivo esperado 0; comisión de Juan
15.000. Comprobación a mano: los 50.000 que entraron pagan los 15.000 de Juan y quedan 25.000 de
saldo por usar.

**Ejemplo K — con membresía.** Miembro sin cortes, plan con 20 %: corte $ 25.000 con descuento
5.000 → `services_total = 20.000`, pagado todo con la tarjeta. Comisión sobre la lista (§13.4):
15.000. La tarjeta paga lo que queda después del beneficio (REQ-057.6).

**Ejemplo L — anular.** Se anula la venta de I: la tarjeta vuelve a 50.000 (REQ-058.2). La venta de
H solo se anula si la tarjeta no tiene pagos activos; si I sigue activa → `GIFT_CARD_IN_USE`.

### 15.5 Server actions y pantallas

- `/admin/regalos` (nueva, dueño), chip "Tarjetas de regalo" en el menú: formulario "Vender tarjeta"
  (valor, nombre y celular de quien compra, "Para" opcional, medio de pago); al vender, tarjeta con el
  código y el botón "Enviar por WhatsApp" (plantilla `'gift_card'` al celular del comprador, con el
  enlace `/regalo/<token>`); lista de §15.3 con "Saldo por usar" arriba y el mismo botón en las
  vigentes (REQ-056.4). Acciones en `src/lib/actions/giftCards.ts`; mapeos puros en
  `src/lib/domain/giftCard.ts`.
- `/regalo/[token]` (nueva, pública, sin cuenta): negocio, "Para", código grande, saldo, "Vence el
  <día>" o "Vencida"/"Agotada"/"Anulada", y las condiciones (REQ-056.2). Token desconocido → 404.
  Se agrega a las rutas públicas de `src/proxy.ts` si hace falta.
- Panel de cobro (REQ-023): el selector de medio de pago agrega "Tarjeta de regalo"; al elegirlo
  sale el campo "Código", que llama `gift_card_lookup` y muestra "Saldo $ X · vence el <día>" o el
  error; el monto se llena con el menor entre el saldo y lo que falta por pagar, y el resto va con
  otro medio (pago mixto, REQ-023.5).
- Caja de hoy, cierre (también el texto por WhatsApp) y Semana: recuadro "Tarjetas de regalo" con
  "Vendidas" y "Pagado con tarjeta", y la línea "Entró en plata", solo si hubo alguna de las dos.
- Anular: el mensaje de `GIFT_CARD_IN_USE` es "Esta tarjeta ya se usó: primero anula las ventas que
  la usaron."
- `/admin/mensajes`: plantilla "Tarjeta de regalo" editable (REQ-033), variables `{nombre}`,
  `{negocio}`, `{valor}`, `{enlace}`, `{fecha}`.

### 15.6 Pruebas

- pgTAP `0051`: venta (solo dueño, comisión 0, ficha creada, día cerrado), rango y miles del valor,
  `INVALID_PAYMENT`, código con el alfabeto y único, token distinto del código, vencimiento a un año
  (también 29 de febrero), `gift_card_lookup` sin datos del comprador, lista con estados, RLS (el
  barbero no ve `gift_cards`) y permisos (`anon` nada, `get_gift_card_by_token` solo `service_role`).
- pgTAP `0052`: pago parcial y total (ejemplo I), mixto, cada rechazo, una tarjeta por venta, con
  membresía y con premio (ejemplo K), cuota con tarjeta rechazada, dos cobros a la vez (el segundo
  ve el saldo del primero), anular devuelve el saldo y `GIFT_CARD_IN_USE` (ejemplo L), vencida.
- pgTAP `0053`: cierre y semana con el ejemplo J (`moneyIn`, efectivo esperado), aviso por defecto y
  plantilla en negocios nuevos y existentes.
- Unitarias: `giftCard.ts` (normalizar y formatear el código, estado, texto de WhatsApp, saldo por
  usar); `commission.ts` sin cambios (ejemplo I lo confirma).
- Integración: acciones de tarjetas contra Postgres local.
- E2E (Pixel 7 + iPhone 13): el dueño vende una tarjeta y abre su página; el barbero cobra un corte
  con parte en tarjeta y parte en efectivo; la Caja de hoy muestra las líneas nuevas.

---

## 16. Hito 11 — Limpieza y bioseguridad (REQ-060…REQ-064, ADR-037)

> Migraciones `0057_cleaning.sql` (datos, listas, activación, RLS y bucket), `0058_cleaning_records.sql`
> (registros, avisos y panel) y `0059_cleaning_review_tasks.sql` (revisión, historial, tareas y
> purga), cada una con su pgTAP y permisos explícitos (ADR-019). Con el módulo apagado nada cambia.
> No toca la fila, la caja ni `create_business`.

### 16.1 Datos

| Tabla | Cambio | REQ |
|---|---|---|
| `businesses` | `cleaning_enabled bool not null default false`, `cleaning_enabled_on date null` (primer día en que se encendió; no cambia al apagar y volver a encender), `cleaning_purged_on date null` (§16.3) | 060.1, 062.8, 064.6 |
| enum `cleaning_kind` (nuevo) | `'opening'`, `'closing'`, `'deep'`, `'between_clients'` | 060.2 |
| `cleaning_checklist_items` (nueva) | `id, business_id, kind cleaning_kind, label text check (1..80, sin espacios a los lados), sort_order int, created_at`; índice `(business_id, kind, sort_order)` | 060.2, 060.3 |
| `cleaning_records` (nueva) | `id, business_id, kind cleaning_kind check (kind <> 'between_clients'), business_day date, week_start date` (lunes de `business_day`), `done_by uuid` (auth.users), `barber_id uuid null` (null = dueño), `created_at, is_complete bool, is_late bool default false, items jsonb, photo_paths text[] default '{}', photos_purged_at timestamptz null`. Índices únicos parciales: `(business_id, kind, business_day) where kind in ('opening','closing')` y `(business_id, week_start) where kind = 'deep'` | 061.1–061.4, 061.8 |
| `cleaning_inspections` (nueva) | `id, business_id, done_by, created_at, items jsonb, photos_purged_at timestamptz null` | 063.1–063.3 |
| `cleaning_missed_acks` (nueva) | `business_id, business_day date, note text null check (≤ 200), acked_by, acked_at`; PK `(business_id, business_day)` | 062.3 |
| `cleaning_tasks` (nueva) | `id, business_id, name text check (1..80), every_days int check (1..730), is_active bool default true, created_at` | 064.1 |
| `cleaning_task_runs` (nueva) | `id, business_id, task_id, done_on date, note text null check (≤ 200), attachment_path text null, created_by, created_at`; `check (done_on <= business_day_bogota(created_at))` | 064.2, 064.3 |

**Copia de los puntos** (REQ-060.4). `cleaning_records.items` es un arreglo
`[{label, done, note}]` y `cleaning_inspections.items` es `[{group, label, ok, note, photoPath,
barberId}]` (`group` ∈ `closing`, `between_clients`). Las etiquetas se copian en el servidor desde
`cleaning_checklist_items` al enviar: el cliente manda ids, no textos. Cambiar una lista solo toca
`cleaning_checklist_items`. Quitar un punto lo borra de verdad, porque ningún registro apunta a él.

**Puntos por defecto** (REQ-060.2), en este orden. Se siembran con `cleaning_seed_lists`, que solo
inserta en las listas vacías:

- Apertura: Ventilar · Preparar la solución desinfectante del día, marcada con la fecha · Dotación y
  toallas limpias en cada estación · Baño limpio con jabón y toallas · Calentador de toallas
  encendido · Revisar la nevera de bebidas.
- Cierre: Barrer y trapear · Desinfectar todas las herramientas y desechar la solución · Lavacabezas
  y desagüe · Espejos, mesones, sillas y rincón de niños · Baño completo · Basura separada por colores
  · Toallas a lavar · Apagar equipos. El punto "Foto del local limpio" del documento de Henry es la
  foto obligatoria (REQ-061.4), no una casilla.
- Limpieza profunda: Sillas a fondo, con mecanismos · Desagües, vidrios, zonas altas y lámparas ·
  Debajo de muebles y detrás de estaciones · Nevera, plantas y fechas de vencimiento.
- Entre clientes: Pelo barrido · Herramientas lavadas y desinfectadas · Máquinas con Cool Care ·
  Cuchilla nueva · Silla desinfectada · Capa, papel cuello y toalla · Manos o guantes.

**Día de negocio abierto**: `cleaning_is_open_day(p_business_id, p_day)` es verdadero si el horario
de ese día de la semana no está cerrado y el dueño no lo cerró a mano (`queue_override = 'closed'`
con `queue_override_day = p_day`). Lo usan el aviso de apertura (REQ-062.1) y "Sin registrar"
(REQ-062.3). Un cierre manual que después se reemplaza no se recuerda: se acepta, porque el dueño
puede marcar el aviso como visto.

**Semana**: `week_start = date_trunc('week', business_day)::date` (lunes). La profunda se exige
desde la semana en que se encendió el módulo, y la semana en curso solo cuenta como "Sin profunda"
cuando ya terminó (REQ-062.4).

### 16.2 RLS

| Tabla | Dueño | Barbero |
|---|---|---|
| `cleaning_checklist_items` | select; cambios con `cleaning_save_list` | sin acceso directo (los puntos llegan con `cleaning_today`) |
| `cleaning_records` | select | sin acceso directo (`cleaning_today`) |
| `cleaning_inspections`, `cleaning_missed_acks`, `cleaning_tasks`, `cleaning_task_runs` | select; cambios con funciones | ninguno (REQ-063.4) |

`anon` no tiene acceso. Todas las escrituras van por funciones `security definer`.

### 16.3 Almacenamiento privado

- Bucket nuevo `cleaning`, **privado** (`public = false`), con `file_size_limit` de 5 MB y tipos
  `image/webp`, `image/jpeg` y `application/pdf`. El de las fotos de cortes (`media`, §11.3) es
  público y no sirve aquí (REQ-064.5).
- Rutas y políticas de `storage.objects`, con `cleaning_can_access(name)` (la misma regla para subir y
  abrir; borrar, solo el dueño):
  - `<business_id>/records/<business_day>/<uuid>.webp`: suben el dueño y los barberos activos; leen
    el dueño y los barberos activos.
  - `<business_id>/inspections/<uuid>.webp` y `<business_id>/tasks/<task_id>/<uuid>.(webp|pdf)`:
    solo el dueño.
- El navegador sube directo a Storage con la sesión del usuario, como la foto de producto (T-061).
  Así un PDF de 5 MB no pasa por la función de Vercel, que acepta hasta 4,5 MB. Las fotos se reducen
  con `src/lib/media/resize.ts` (≤ 1080 px, ≤ 300 KB, REQ-061.5). El servidor solo guarda rutas,
  después de revisar que empiecen por el negocio y la carpeta correctos (`INVALID_PATH`).
- Para mostrar las fotos y adjuntos, el servidor crea URL firmadas de 1 hora con la sesión del usuario.
  Las políticas deciden quién puede abrir cada una.
- `<input type="file" accept="image/*" capture="environment">` abre la cámara (REQ-061.5); el
  adjunto de las tareas usa `accept="image/*,application/pdf"` sin `capture`.
- **Purga a los 90 días** (REQ-064.6). Desde SQL no se pueden borrar objetos de Storage, así que hay
  dos partes:
  1. Lectura: toda función que devuelve fotos de un registro o una revisión con `created_at` de hace
     más de 90 días devuelve `photosPurged: true` y ninguna ruta. La pantalla muestra "Foto borrada
     (más de 90 días)". Esto se cumple el día 90 aunque el borrado físico se atrase.
  2. Borrado: `purgeCleaningPhotos(businessId)`, en `src/lib/cleaning/purge.ts`, pide
     `cleaning_photos_to_purge` (hasta 200 rutas), las borra con el cliente `service_role` de Storage
     y llama `mark_cleaning_photos_purged`. Corre con `after()` al abrir "Limpieza" (barbero o dueño)
     y al abrir el panel del dueño, como máximo una vez por día y negocio (`cleaning_purge_claim`, que
     guarda `businesses.cleaning_purged_on`). No hay cron nuevo. Si falla, se reintenta al día
     siguiente.

### 16.4 Funciones SQL

| Función | Quién | Qué | REQ |
|---|---|---|---|
| `cleaning_set_enabled(p_business_id, p_enabled)` | dueño | Enciende o apaga; la primera vez pone `cleaning_enabled_on = business_day_bogota()` y llama `cleaning_seed_lists` | 060.1, 060.2 |
| `cleaning_save_list(p_business_id, p_kind, p_items jsonb [{id null, label}])` | dueño | Reemplaza la lista en ese orden: conserva los ids que vienen, crea los nuevos y borra los que faltan. Vacía → `LIST_EMPTY`; etiqueta fuera de 1..80 → `INVALID_LABEL` | 060.3 |
| `cleaning_today(p_business_id)` | dueño, barbero activo | jsonb `{enabled, businessDay, isOpenDay, opensAt, closesAt, closingFrom, opening, closing, deep, lists}`: cada registro de hoy y de la semana con quién, hora, `isComplete` y `isLate`; `lists` son los puntos actuales con su id; `openingPending` (REQ-062.1). Si el módulo está apagado: `{enabled: false}` | 061.11, 062.1 |
| `submit_cleaning_record(p_business_id, p_kind, p_items jsonb [{id, done, note}], p_photo_paths text[])` | dueño, barbero activo | Valida y guarda (§16.5). Devuelve `{id, isComplete, isLate}` | 061.1–061.10, 060.4, 060.5 |
| `cleaning_owner_summary(p_business_id)` | dueño | `{enabled, openingPending, missedClosings: [{day}], deepPending, deepMissedWeeks: [weekStart], flagged: [{id, kind, day, doneBy, isLate, isComplete, notes}], tasksDue: [{id, name, nextDue, overdue}]}`. `missedClosings`: días abiertos desde `cleaning_enabled_on` hasta ayer, sin cierre y sin `cleaning_missed_acks`, como máximo los últimos 14 | 062.3–062.5, 064.4 |
| `ack_missed_closing(p_business_id, p_day, p_note)` | dueño | Marca visto. Día con cierre o que no estaba abierto → `NOT_MISSED` | 062.3 |
| `submit_cleaning_inspection(p_business_id, p_items jsonb [{id, ok, note, photoPath, barberId}])` | dueño | Exige todos los puntos actuales de Cierre y Entre clientes, cada uno con `ok` booleano (`INSPECTION_INCOMPLETE`); `barberId` solo en fallas y de un barbero activo del negocio (`INVALID_BARBER`); lista cambiada → `LIST_CHANGED` | 063.1–063.3 |
| `cleaning_history(p_business_id, p_weeks int default 8, p_today null)` | dueño | Por semana: `deepDone`, `missedClosings`, `inspections`, y por barbero (y "Dueño"): `complete`, `incomplete`, `late`, `failures` (fallas con su `barberId`) más `generalFailures`. Con la lista de registros y revisiones (id, tipo, día, quién, estado) | 063.5 |
| `cleaning_record_detail(p_id)` / `cleaning_inspection_detail(p_id)` | dueño | Puntos, notas, quién, hora y rutas de fotos (o `photosPurged`) | 063.6, 064.6 |
| `save_cleaning_task(p_business_id, p_id null, p_name, p_every_days, p_is_active)` | dueño | Crea o edita | 064.1 |
| `record_cleaning_task_run(p_business_id, p_task_id, p_done_on, p_note, p_attachment_path)` | dueño | Fecha futura → `INVALID_DATE`; ruta fuera de `<negocio>/tasks/<task_id>/` → `INVALID_PATH` | 064.2, 064.3 |
| `cleaning_tasks_list(p_business_id, p_today null)` | dueño | Tareas con `lastDone`, `nextDue`, `status` (`overdue`, `soon` ≤ 7 días, `ok`) y sus registros, los más nuevos primero | 064.4 |
| `cleaning_photos_to_purge(p_business_id, p_limit)` / `mark_cleaning_photos_purged(p_business_id, p_record_ids, p_inspection_ids)` / `cleaning_purge_claim(p_business_id)` | service_role | §16.3 | 064.6 |

La hora sale de `cleaning_now()`: es `now()`, salvo en las pruebas pgTAP, que la fijan con
`set_config('turnos.test_now', …)`. Ese valor solo se respeta si `session_user = 'postgres'`; la app
entra como `authenticator` y no puede cambiarlo. Por eso las funciones no reciben un `p_today`.

El dueño se reconoce con `is_owner_of` y el barbero con `my_barber_id` más `barbers.is_active`. Un
barbero inactivo, o alguien de otro negocio, recibe `FORBIDDEN` (`42501`, como en `0051`). Los demás
errores usan `P0004`.

### 16.5 Reglas de `submit_cleaning_record`

En orden; el primer error gana:

1. Módulo apagado → `CLEANING_DISABLED`. Tipo `'between_clients'` → `INVALID_KIND`.
2. Ya existe el de hoy (apertura o cierre) o el de esta semana (profunda) → `ALREADY_RECORDED`, con
   `detail` `{doneBy, at}` para el texto de REQ-061.2. El índice único cubre la carrera entre dos
   celulares: el segundo recibe el mismo error.
3. Cierre de un barbero antes de `closes_at − 1 h` de hoy → `CLOSING_TOO_EARLY`, con `detail`
   `{from}`. En un día cerrado por horario no hay hora mínima. El dueño no tiene hora mínima
   (REQ-061.7). La medianoche la impone `business_day`: después de las 12 el día ya es otro
   (REQ-061.10).
4. Los ids de `p_items` no son exactamente los puntos actuales de la lista → `LIST_CHANGED`
   (REQ-060.5).
5. Punto sin marcar sin nota (o nota de más de 200) → `NOTE_REQUIRED`.
6. Cierre sin exactamente 1 foto → `PHOTO_REQUIRED`. Apertura o profunda con más de 3 →
   `TOO_MANY_PHOTOS`. Ruta fuera de `<negocio>/records/` → `INVALID_PATH`.
7. Guarda con la copia de las etiquetas; `is_complete = todos marcados`; en la apertura,
   `is_late = now() > opens_at de hoy + 30 min` (falso en un día cerrado por horario).

### 16.6 Server actions y pantallas

- Acciones en `src/lib/actions/cleaning.ts`. La lógica pura va en `src/lib/domain/cleaning.ts`:
  validar el formulario antes de enviar, textos de error, armar "La apertura de hoy ya la registró
  <nombre> a las <hora>", estado de una tarea, semana de una fecha y lista de sugerencias.
- **Barbero**: `/app/fila` muestra arriba el aviso "Apertura pendiente" con el botón "Registrar
  apertura" y, en la barra, el botón "Limpieza" (solo con el módulo encendido). `/app/limpieza`
  muestra tres tarjetas, Apertura, Cierre y Profunda de la semana. Cada una dice "Hecha por Carlos ·
  9:05 a. m.", "Incompleta" o "Tarde", o trae el botón para llenarla. El formulario es una lista de
  casillas de ≥ 48 px, y al desmarcar un punto aparece el campo "¿Por qué?". Después vienen las fotos
  y "Enviar". El dueño usa la misma pantalla desde `/admin/limpieza`.
- **Dueño**: tarjeta "Limpieza" en `/admin` con `cleaning_owner_summary`: apertura pendiente,
  cierres sin registrar (botón "Visto" con nota), profunda pendiente o semanas sin profunda,
  incompletos y tarde de 7 días, y tareas vencidas o por vencer. `/admin/limpieza` tiene pestañas
  **Hoy** (registrar), **Revisión** (nueva revisión con "Bien" o "Falla" por punto, nota, foto y
  barbero), **Tareas** (lista con estado, "Registrar" con fecha, nota y adjunto, sugerencias),
  **Historial** (8 semanas con detalle) y **Listas** (interruptor y edición de las 4 listas con
  subir, bajar, renombrar, quitar y agregar).
- Mensajes: `ALREADY_RECORDED` → REQ-061.2; `CLOSING_TOO_EARLY` → "El cierre se registra desde las
  7:00 p. m."; `LIST_CHANGED` → "La lista cambió. Vuelve a abrirla"; `PHOTO_REQUIRED` → "Falta la
  foto del local"; `NOTE_REQUIRED` → "Escribe por qué no se hizo"; falla de subida → REQ-061.6;
  archivo no válido en tareas → "Sube una foto o un PDF".
- Sin Realtime: las pantallas releen al abrir y después de enviar (la limpieza no cambia a cada
  minuto).

### 16.7 Pruebas

- pgTAP `0057`: columnas y checks, siembra (cuenta y orden; no duplica al apagar y encender),
  `cleaning_save_list` (conserva ids, borra, vacía, etiqueta larga), RLS (el barbero no ve tablas,
  otro negocio no ve nada), bucket privado y políticas por ruta (el barbero no sube a
  `inspections/` ni `tasks/`) y permisos (ADR-019).
- pgTAP `0058`: cada regla de §16.5 en orden, copia de etiquetas tras editar la lista, apertura
  tarde, cierre del dueño a cualquier hora, la medianoche, la profunda por semana, `cleaning_today`
  (apertura pendiente antes y después de la hora, día cerrado por horario y a mano, módulo apagado),
  `cleaning_owner_summary` (sin registrar desde el encendido, visto, semana sin profunda, marcados de
  7 días) y barbero inactivo.
- pgTAP `0059`: revisión (completa, falla con barbero, barbero de otro negocio), historial por semana
  y barbero, tareas (vencida sin registros, `soon`, fecha futura, varios registros), purga (rutas de
  más de 90 días, `photosPurged` en los detalles, el claim una vez por día) y los adjuntos de
  tareas, que nunca se purgan.
- Unitarias: `cleaning.ts` (validación, textos, semana, estado de tarea, sugerencias) y
  `purge.ts` con un Storage falso.
- Integración: acciones contra Postgres local (registrar, revisión, tareas, purga con Storage falso).
- E2E (Pixel 7 + iPhone 13): el dueño enciende Limpieza; el barbero ve "Apertura pendiente", la
  registra incompleta con nota y desaparece el aviso; el cierre pide foto; el dueño ve el incompleto
  en el panel y hace una revisión con una falla asignada que aparece en el historial.

---

## 17. Hito 12 — Punto de venta de productos con comisión (REQ-065…REQ-069, ADR-038)

> §16 es del Hito 11 (limpieza), en paralelo. Migraciones `0060_pos_products.sql` (datos e
> historial), `0061_pos_register_sale.sql` (`register_sale` con la comisión de productos y la compra
> de un barbero) y `0062_pos_reports.sql` (caja y semana), cada una con su pgTAP y permisos explícitos
> (ADR-019). Sin marcar ningún producto, la caja no cambia: la comisión de productos da 0 (como hoy).

### 17.1 Datos

| Tabla | Cambio | REQ |
|---|---|---|
| `businesses` | `product_commission_pct int not null default 10 check (between 0 and 100)`, `staff_discount_pct int not null default 20 check (between 0 and 100)` | 065.1, 068.1 |
| `business_pct_changes` (nueva) | `id, business_id, kind enum business_pct_kind ('product_commission','staff_discount'), old_pct int, new_pct int, changed_by uuid, at timestamptz default now()`; la llena un trigger `after update` en `businesses` cuando cambia alguno de los dos (como `barbers_commission_change`, §2.5) | 065.4 |
| `products` | `commissionable boolean not null default false` ("Da comisión al que vende"), `category text null check (length(trim(category)) between 1 and 30)` | 065.2, 065.3 |
| `sale_items` | `commissionable boolean not null default false`: copia de `products.commissionable` al vender, solo en líneas `product`; `check (kind = 'product' or not commissionable)` | 065.5, 067.2 |
| `sales` | `product_commission_pct int not null default 0 check (0..100)`, `product_commission_base int not null default 0 check (>= 0)`, `product_commission_amount int not null default 0 check (>= 0)`, `staff_buyer_id uuid null` (FK compuesta con `business_id` a `barbers`), `staff_discount_total int not null default 0 check (>= 0)` | 067.2, 068.2 |

Checks nuevos en `sales`:
- `sales_staff_purchase_ck`: `staff_buyer_id is null or (barber_id is null and ticket_id is null and
  services_total = 0 and membership_total = 0 and gift_card_total = 0 and product_commission_amount
  = 0)` (REQ-068.3, REQ-068.4).
- `sales_product_commission_ck`: `barber_id is not null or product_commission_amount = 0`
  (REQ-067.3).
- `staff_discount_total = 0 or staff_buyer_id is not null`.

`products_total` pasa a ser `Σ line_total` de las líneas `product` (antes `Σ unit_price × qty`: es
lo mismo mientras no haya descuento, y solo la compra de un barbero lo tiene). `discount_total`
sigue siendo solo de servicios; el descuento de empleado va en `staff_discount_total`. `commission_*`
y `business_amount` siguen siendo **solo de servicios**, con el mismo significado (§5.1, §13.4); la
comisión de productos va en sus tres columnas propias, así ningún reporte viejo cambia de número.

**Gancho del Hito 13.** Las líneas de producto siguen llevando `ref_id = products.id` y `qty`
(REQ-066.6). El stock de la vitrina lo maneja el Hito 13 con sus propios triggers sobre `sale_items`
y sobre el cambio de `sales.status`; este hito no los define ni los llama.

### 17.2 RLS

| Tabla | Dueño | Barbero |
|---|---|---|
| `businesses` (columnas nuevas) | como hoy: lee y cambia | lee (como hoy) |
| `business_pct_changes` | select; insert solo por trigger | sin acceso |
| `products` (columnas nuevas) | como hoy | select (como hoy): la vitrina se lee con RLS |
| `sales`, `sale_items` (columnas nuevas) | como hoy | como hoy: solo sus ventas (`barber_id = my_barber_id()`); la compra de un barbero tiene `barber_id` null, así que el barbero que compra no la ve (REQ-068.5) |

### 17.3 Funciones SQL

- `register_sale` (redefinida en `0061`; firma nueva con `p_staff_buyer_id uuid default null` al
  final, así que se borra la anterior y se repiten los `grant`/`revoke` de ADR-019):
  - Producto: además de `is_active`, exige `for_sale` (si no → `PRODUCT_NOT_FOUND`, REQ-066.1); copia
    `products.commissionable` a la línea.
  - Quién vendió: igual que hoy (REQ-023.7). Barbero → la venta queda a su nombre aunque mande otro
    `p_barber_id` (`FORBIDDEN`). Dueño con `p_barber_id` null y solo productos → "Nadie (el
    negocio)". La pregunta sin valor por defecto (REQ-066.3) la hace la pantalla.
  - Comisión de productos (si `v_barber` no es null y no es compra de barbero): `pct =
    businesses.product_commission_pct` de ese momento, `base = Σ line_total` de las líneas
    `commissionable`, `amount = round(base × pct / 100)` (al peso, .5 hacia arriba; mismo
    `round(numeric)` que §5.1). Si no, las tres en 0.
  - Compra de un barbero (`p_staff_buyer_id` no null): solo dueño (`FORBIDDEN`); el % de descuento
    de empleado en 0 → `STAFF_DISCOUNT_OFF`; barbero que no es del negocio o no está activo →
    `BARBER_NOT_FOUND`; `p_ticket_id` o `p_barber_id` no null, o una línea que no es `product` →
    `INVALID_STAFF_PURCHASE` (P0004). Cada línea lleva `discount = round(unit_price × qty × pct /
    100)` con `discount_reason = 'Compra de barbero'`; `staff_discount_total = Σ discount`; cliente
    null; comisión 0. Los pagos se validan como siempre (pueden incluir tarjeta de regalo).
- `void_sale`: sin cambios. Anular saca la venta de todos los totales porque los reportes solo suman
  ventas `active` (REQ-069.1).
- `cash_day_summary` (redefinida en `0062`; `close_cash_day` guarda su foto, como en T-076):
  - `barbers[]` agrega `productsSold` (Σ `product_commission_base`), `productCommission` (Σ
    `product_commission_amount`), `productPct` (el % si todas sus ventas del día tienen el mismo; si
    no, null) y `toPay` (`commission + productCommission`). Un barbero sale si tiene servicios,
    comisión o comisión de productos.
  - Totales nuevos: `productCommission` (Σ) y `staffPurchases: {count, total, discount}` (ventas con
    `staff_buyer_id`). `products` sigue siendo Σ `products_total` (incluye "Nadie" y compras de
    barberos, REQ-069.3).
  - Las ventas del día agregan `staffBuyerName` y `productCommission`.
- `weekly_summary` (redefinida en `0062`): `barbers[]` agrega `productCommission` y `toPay`; totales
  `productCommission` y `staffPurchases` (REQ-069.4).
- "Mis números" lee `sales` con RLS (como hoy) y suma `product_commission_amount` aparte (REQ-069.5);
  no hace falta función nueva.

### 17.4 Comisión y caja (ejemplos)

```
product_commission_base   = Σ line_total de líneas product con commissionable    (si hay barbero y no es compra de barbero)
product_commission_amount = round(product_commission_base × product_commission_pct / 100)
a pagar al barbero        = commission_amount (servicios, §5.1/§13.4) + product_commission_amount
staff discount por línea  = round(unit_price × qty × staff_discount_pct / 100)
```

**Ejemplo M — corte + vitrina.** Juan 60 %, productos 10 %. Corte $ 25.000 + cera $ 35.000 (da
comisión) + gaseosa $ 4.000 (no da). `services_total = 25.000`, `products_total = 39.000`, `total =
64.000`; servicios: `commission_amount = 15.000`; productos: `base = 35.000`, `amount = 3.500`. A
pagar a Juan: 18.500.

**Ejemplo N — el dueño vende para Pedro.** Cera $ 35.000 + aceite $ 42.500, "¿Quién vendió?" Pedro.
Sin servicios: `commission_amount = 0`; `base = 77.500`, `amount = 7.750`. Total 77.500.

**Ejemplo O — "Nadie (el negocio)".** La misma venta de N sin barbero: comisión de productos 0; los
77.500 son del negocio.

**Ejemplo P — compra de un barbero.** Juan compra una cera de $ 35.000 con 20 %: `discount = 7.000`,
`line_total = 28.000`, `products_total = 28.000`, `staff_discount_total = 7.000`, `total = 28.000`,
comisión 0, `barber_id` null. En el cierre: "Compras de barberos $ 28.000 (descuento $ 7.000)".

**Ejemplo Q — redondeo.** Base $ 12.345 al 10 %: `1.234,5 → 1.235`. Un solo redondeo por venta:
tres productos de $ 4.005 al 10 % dan `round(12.015 × 0,10) = round(1.201,5) = 1.202`, no `3 × 401 =
1.203`.

**Ejemplo R — cierre.** Día con M, N, O y P. Total vendido: 64.000 + 77.500 + 77.500 + 28.000 =
247.000 (servicios 25.000, productos 222.000). Juan: "1 servicio, $ 25.000 vendidos, comisión 60 % =
$ 15.000 · productos $ 35.000, comisión 10 % = $ 3.500 · total a pagar $ 18.500". Pedro: "productos
$ 77.500, comisión 10 % = $ 7.750 · total a pagar $ 7.750". Compras de barberos $ 28.000 (descuento
$ 7.000). Comprobación a mano: las comisiones (15.000 + 3.500 + 7.750 = 26.250) salen de la plata del
negocio; la compra de Juan no le suma nada a Juan.

### 17.5 Server actions y pantallas

- `/admin/negocio`: dos campos nuevos, "Comisión por productos (%)" y "Descuento de empleado (%)",
  con ayuda corta ("Se aplica a las ventas desde hoy").
- `/admin/productos`: casilla "Da comisión al que vende" y campo "Categoría" (con sugerencias de las
  que ya existen en el negocio).
- Vitrina (`src/components/cash/ProductShowcase.tsx`, nueva): cuadrícula de 2 columnas en el celular
  (3 en pantallas anchas), cuadro con foto o nombre, precio y + / − (botones ≥ 48 px), pestañas si
  hay categorías (REQ-066.2), barra fija abajo con el total y "Continuar". La usan "Nueva venta" y el
  panel de cobro del turno en vez de la lista de productos de hoy.
- "Nueva venta" del dueño: "¿Quién vendió?" con botones por barbero activo y "Nadie (el negocio)",
  ninguno marcado; "Confirmar" deshabilitado hasta escoger (REQ-066.3). Si `staff_discount_pct > 0`,
  interruptor "Compra de un barbero" que cambia la pregunta a "¿Qué barbero compra?", oculta los
  servicios y muestra cada línea con el descuento. "Nueva venta" del barbero: sin pregunta, dice
  "Venta a tu nombre".
- Caja de hoy, cierre (y su texto por WhatsApp), Semana: el renglón por barbero de REQ-069.2 y el
  recuadro "Compras de barberos" solo si hubo. Mapeos puros en `src/lib/domain/commission.ts`
  (`productCommission`, `staffDiscount`) y `src/lib/domain/cashReport.ts` (o donde viva hoy el texto
  del cierre).
- "Mis números": "Comisión de servicios", "Comisión de productos" y "Total", hoy y semana, y en el
  detalle por venta la comisión de productos de cada una.
- Acciones: `registerSale` en `src/lib/actions/cash.ts` agrega `staffBuyerId`; `updateBusiness` y
  `upsertProduct` en `src/lib/actions/admin.ts` agregan los campos nuevos.

### 17.6 Pruebas

- pgTAP `0060`: columnas, valores por defecto (10 y 20), checks (categoría, `sales_staff_purchase_ck`,
  `sales_product_commission_ck`, `sale_items.commissionable` solo en productos), historial por trigger
  de los dos %, RLS (el barbero no ve `business_pct_changes`) y permisos (`anon` nada).
- pgTAP `0061`: ejemplos M, N, O, P y Q; barbero que manda otro `p_barber_id` → `FORBIDDEN`; producto
  de cortesía (`for_sale = false`) → `PRODUCT_NOT_FOUND`; cambiar la casilla o el % después no cambia
  la venta; con membresía, premio y tarjeta de regalo la comisión de productos no cambia (REQ-067.4);
  cada rechazo de la compra de un barbero (barbero que la intenta, % en 0, con servicio, con turno);
  `ref_id` y `qty` en las líneas (REQ-066.6); anular (REQ-069.1).
- pgTAP `0062`: cierre y semana con el ejemplo R (`productCommission`, `toPay`, `staffPurchases`), la
  compra no cuenta como del barbero que compra, y el día sin productos marcados igual a antes.
- Unitarias: `commission.ts` (ejemplos M…Q) y el texto del cierre (REQ-069.2, REQ-069.3).
- Integración: `registerSale` con `staffBuyerId` y las acciones de negocio y productos contra Postgres
  local.
- E2E (Pixel 7 + iPhone 13): el dueño vende una cera desde la vitrina escogiendo barbero y ve la
  comisión en la Caja de hoy; el barbero agrega una cera al cobro de su corte y la ve en "Mis números";
  el dueño registra una compra de barbero.

---

## 18. Hito 13 — Inventario de insumos y vitrina (REQ-070…REQ-074, ADR-039)

> §16 y §17 quedan para los Hitos 11 (limpieza) y 12 (punto de venta), que se diseñan en paralelo.
> Migraciones `0063_inventory.sql` (datos, sitios, catálogo y RLS), `0064_inventory_movements.sql`
> (entradas, transferencias, reposición y resumen), `0065_inventory_sales_hook.sql` (vitrina desde
> la caja y la cortesía), `0066_inventory_counts.sql` (conteos, alerta y rendimiento sugerido) y
> `0067_inventory_reports.sql` (orden de compra, costo por servicio y "Mi estación"), cada una con
> su pgTAP y permisos explícitos (ADR-019). Sin crear ítems nada cambia en la caja ni en la fila.
>
> **Frontera con el Hito 12** (acordada con la coordinadora el 2026-11-04): `products` y la venta
> (`register_sale`, `void_sale`, comisión por producto, descuento de empleado) son del Hito 12. El
> Hito 13 no redefine ninguna de esas funciones: descuenta la vitrina con triggers sobre
> `sale_items` y `sales` (§18.4). Depende solo de que las líneas de producto lleven `kind =
> 'product'`, `ref_id = products.id` y `qty`, como desde `0021`.

### 18.1 Datos

| Tabla | Cambio | REQ |
|---|---|---|
| enum `inventory_group` | `'biosafety','shave_beard','finishing','wash_comfort','machines','facials','manicure','women_chemicals','for_sale'` (en pantalla: Bioseguridad, Afeitado y barba, Acabado, Lavado y comodidad, Cuidado de máquinas, Faciales, Manicure, Mujer y químicos, Productos para la venta) | 070.1 |
| enum `inventory_use` | `'internal','sale'` | 070.1 |
| enum `inventory_location_kind` | `'warehouse','shelf','station'` | 070.3 |
| enum `stock_movement_kind` | `'purchase','transfer','empty','refill','use','adjustment','sale','sale_void','courtesy'` | 071.1 |
| enum `stock_adjustment_reason` | `'initial','expired','damaged','missing','surplus','other'` | 073.6 |
| enum `stock_count_kind` | `'initial','weekly','monthly','closing'` | 073.3, 073.6, 073.7 |
| `businesses` | `inventory_alert_pct int not null default 10 check (between 1 and 100)` | 073.4 |
| `inventory_items` (nueva) | `id, business_id, name text check (1..60), "group" inventory_group, use inventory_use, presentation text check (1..60), unit_label text check (1..20), unit_cost int not null default 0 check (>= 0), supplier text null check (1..60), min_qty int check (>= 0), max_qty int check (>= min_qty), shelf_min int null check (>= 0), station_qty int not null default 0 check (>= 0), product_id uuid null, is_active bool default true, sort_order int, created_at`; `check (use = 'sale' or (product_id is null and shelf_min is null))`; `check (use = 'internal' or station_qty = 0)`; `unique (business_id, product_id)`; FK compuesta `(business_id, product_id)` a `products` | 070.1, 070.2, 070.4 |
| `inventory_locations` (nueva) | `id, business_id, kind, barber_id uuid null, status text check in ('open','closing','closed') default 'open', created_at`; `check ((kind = 'station') = (barber_id is not null))`; único parcial `(business_id, kind)` where `kind <> 'station'`; único parcial `(business_id, barber_id)` where `kind = 'station'` | 070.3, 073.7 |
| `inventory_usage` (nueva) | `business_id, item_id, service_id, services_per_unit int null check (>= 1)` (null = "Midiendo"); PK `(item_id, service_id)`; FK compuestas | 073.1 |
| `stock_movements` (nueva) | `id, business_id, item_id, kind, from_location_id uuid null, to_location_id uuid null, qty int check (> 0), unit_cost int null, reason stock_adjustment_reason null, sale_id uuid null, sale_item_id bigint null, ticket_id uuid null, count_id uuid null, created_by uuid null, created_at`; `check (from_location_id is not null or to_location_id is not null)`; único parcial `(sale_item_id, kind)` where `sale_item_id is not null`; único parcial `(ticket_id)` where `kind = 'courtesy'`; índices `(business_id, item_id)`, `(from_location_id)`, `(to_location_id)`, `(sale_id)` | 071.1, 072.1, 072.2, 072.4 |
| `stock_counts` (nueva) | `id, business_id, location_id, kind stock_count_kind, window_start timestamptz null, counted_at timestamptz default now(), created_by` | 073.3, 073.6 |
| `stock_count_lines` (nueva) | `count_id, business_id, item_id, system_qty int, counted_qty int check (>= 0), difference int` (= counted − system)`, reason stock_adjustment_reason null, services int null, expected_use numeric(10,2) null, real_use int null, measuring bool not null default false, alert bool not null default false`; PK `(count_id, item_id)` | 073.3–073.6 |

**Stock** de un ítem en un sitio = Σ `qty` de los movimientos con `to_location_id` = el sitio − Σ
`qty` de los que tienen `from_location_id` = el sitio. No se guarda un contador (como el saldo de la
tarjeta, §15.1); `inventory_stock(p_business_id)` devuelve `(location_id, item_id, qty)`.
`stock_movements` es inmutable: un trigger rechaza `update` y `delete` (`STOCK_IMMUTABLE`), como
`sales_guard`. Cada movimiento, por tipo:

| Tipo | Origen → destino | Lo crea |
|---|---|---|
| `purchase` | — → bodega | entrada a bodega (`unit_cost` = precio pagado por unidad) |
| `transfer` | bodega ↔ vitrina, bodega → estación, estación → bodega | transferencia; cierre de estación |
| `empty` | estación → — | reposición: el envase vacío que entrega el barbero (consumo) |
| `refill` | bodega → estación | reposición: el lleno |
| `use` | estación → — | conteo de estación con faltante (consumo) |
| `adjustment` | — → sitio o sitio → — | conteo con diferencia (con `reason`); el conteo inicial usa `'initial'` |
| `sale` / `sale_void` | vitrina → — / — → vitrina | trigger de la caja (§18.4) |
| `courtesy` | vitrina → — | trigger de la cortesía servida (§18.4) |

**Sitios** (REQ-070.3): `0063` crea la bodega y la vitrina de cada negocio existente y un trigger
`after insert` en `businesses` las crea en los nuevos (como las plantillas de citas, sin tocar
`create_business`). Un trigger en `barbers` (`after insert or update of is_active`) abre la estación
del barbero activo (la crea, o pasa a `'open'` la suya si estaba cerrada) y pasa a `'closing'` la de
un barbero que se desactiva (REQ-073.7). `0063` crea las estaciones de los barberos activos.

**Dotación** (REQ-070.4): la de toda estación es `station_qty` de cada ítem activo de uso interno
con `station_qty > 0`. Los ítems "Para la venta" viven en bodega y vitrina; los de uso interno en
bodega y estaciones (no en vitrina).

### 18.2 RLS

| Tabla | Dueño | Barbero |
|---|---|---|
| `inventory_items`, `inventory_locations`, `inventory_usage`, `stock_movements`, `stock_counts`, `stock_count_lines` | select; cambios solo con funciones | sin acceso directo: lo suyo sale de `my_station` |
| `businesses.inventory_alert_pct` | update como el resto de `businesses` | select |

`anon` no tiene acceso (REQ-074.5). `authenticated` no tiene `insert`/`update`/`delete` directos
sobre las tablas nuevas: todo pasa por funciones `security definer` que validan `is_owner_of`.

### 18.3 Funciones SQL

Todas `security definer`; las del dueño fallan con `FORBIDDEN` (P0001) si quien llama no es dueño
del negocio (errcode `42501`, como en la caja). Los rechazos de negocio son P0004.

- `save_inventory_item(p_business_id, p_item jsonb)` → uuid. Crea o edita (con `id`). Mínimo >
  máximo, `station_qty` en un ítem de venta o `product_id`/`shelf_min` en uno interno →
  `INVALID_ITEM`; producto de otro negocio o ya enlazado → `PRODUCT_TAKEN`. Desactivar
  (`is_active = false`) no borra nada (REQ-070.6).
- `set_item_usage(p_item_id, p_usage jsonb)` → reemplaza las filas de `inventory_usage` del ítem
  con `[{serviceId, servicesPerUnit | null}]`. Ítem de venta → `INVALID_ITEM`; servicio de otro
  negocio → `FORBIDDEN`; rendimiento < 1 → `INVALID_YIELD`.
- `station_allowance(p_business_id)` → filas `item_id, qty`: la dotación de toda estación (REQ-070.4).
  Personal del negocio (la usa también `my_station`).
- `register_stock_purchase(p_item_id, p_qty, p_unit_cost)` → movimiento `purchase` a la bodega y
  `inventory_items.unit_cost = p_unit_cost` (REQ-071.2). Cantidad ≤ 0 o precio < 0 →
  `INVALID_QTY`.
- `transfer_stock(p_item_id, p_from_location_id, p_to_location_id, p_qty)` → movimiento `transfer`.
  Solo las rutas de §18.1 y según el uso del ítem (un ítem de venta no va a estación, uno interno no
  va a vitrina) → si no, `INVALID_TRANSFER`. Más que el stock del origen → `INSUFFICIENT_STOCK`.
  Estación que queda por encima de la dotación → `OVER_ALLOWANCE`. Estación cerrada →
  `STATION_CLOSED` (REQ-071.3, REQ-071.5).
- `refill_station(p_barber_id, p_item_id, p_qty, p_empty_returned bool)` → `p_empty_returned`
  falso → `EMPTY_REQUIRED`. Si no: movimiento `empty` (estación → —, `p_qty`) y `refill` (bodega →
  estación, `p_qty`) en la misma transacción, con las mismas validaciones de `transfer_stock`
  (REQ-071.4). El stock de la estación no cambia: lo vacío sale y lo lleno entra. Lo vacío no
  puede ser más que el stock de la estación (`INSUFFICIENT_STOCK`): a una estación incompleta se le
  completa la dotación con `transfer_stock`.
- `inventory_overview(p_business_id)` → jsonb para el panel: por ítem, stock en bodega, vitrina y
  cada estación; `negative` (algún sitio < 0, REQ-072.3); `shelfToFill` = `shelf_min − vitrina` si
  la vitrina está en el mínimo o por debajo (REQ-072.5); las alertas del último conteo de cada
  estación abierta (REQ-073.4) y las estaciones `'closing'` (REQ-073.7). Las sugerencias de
  rendimiento (REQ-073.5) las trae aparte `inventory_yield_suggestions` (0066). Solo dueño.
- `record_stock_count(p_location_id, p_lines jsonb)` → jsonb con el conteo y sus líneas.
  `[{itemId, counted, reason?}]`. Debe traer una línea por cada ítem activo del sitio (estación: los
  de la dotación; bodega: todos; vitrina: los de venta) → si falta alguno, `MISSING_LINES`. El tipo
  sale del sitio: el primer conteo de un sitio es `'initial'`; después, estación `'open'` →
  `'weekly'`, estación `'closing'` → `'closing'`, bodega o vitrina → `'monthly'`. Por línea,
  `system_qty` = stock calculado y `difference = counted − system_qty`:
  - `'initial'`: la diferencia va como `adjustment` con `reason = 'initial'`.
  - bodega o vitrina (`'monthly'`): si la diferencia ≠ 0 se exige `reason` (no `'initial'`) →
    `REASON_REQUIRED`; va como `adjustment`.
  - estación (`'weekly'`): faltante → `use` (consumo); sobrante → `adjustment` con `'surplus'`.
    `window_start` = `counted_at` del conteo anterior de la estación (REQ-073.3). Por ítem:
    `services` = Σ `qty` de las líneas `kind = 'service'` de ventas `active` del barbero con
    `created_at` en `(window_start, counted_at]` cuyo `ref_id` está en `inventory_usage` del ítem;
    `expected_use` = Σ por servicio (cantidad ÷ `services_per_unit`), con 2 decimales;
    `real_use` = Σ `empty` de la ventana + el faltante del conteo (0 si sobra); `measuring` = algún
    servicio del ítem en "Midiendo" (sin rendimiento); `alert` = no `measuring` y `real_use >
    expected_use × (1 + inventory_alert_pct / 100)` y `real_use − expected_use ≥ 1` (REQ-073.4,
    §18.5).
  - estación `'closing'`: como `'weekly'` (con alerta), y después lo contado vuelve a la bodega
    (`transfer`) y la estación queda `'closed'` (REQ-073.7).
  Solo dueño; la hace con el barbero al lado, pero la registra el dueño.
- `inventory_yield_suggestions(p_business_id)` → filas `item_id, name, windows, services,
  real_use, suggested` para los ítems con algún servicio en "Midiendo" y 4 o más líneas
  `measuring` con `real_use > 0`, de cualquier estación; `suggested = greatest(1, floor(Σ services
  ÷ Σ real_use))` (REQ-073.5). `accept_yield(p_item_id, p_services_per_unit)` pone ese rendimiento
  en las filas "Midiendo" del ítem.
- `purchase_order(p_business_id)` → filas `supplier, item_id, name, presentation, on_hand,
  min_qty, max_qty, qty, unit_cost, amount` para los ítems activos con `bodega + vitrina ≤
  min_qty`, `qty = max_qty − (bodega + vitrina)` y `amount = qty × unit_cost`, ordenadas por
  proveedor (sin proveedor al final) y nombre (REQ-074.1). Un ítem con `max_qty = 0` no aparece.
- `service_supply_cost(p_business_id)` → filas `service_id, name, cost, incomplete` para los
  servicios activos: `cost = round(Σ unit_cost / services_per_unit)` sobre sus ítems activos con
  rendimiento; `incomplete` si alguno está en "Midiendo" (REQ-074.3).
- `my_station(p_business_id)` → jsonb para el barbero que llama (`my_barber_id`; si no es barbero,
  `FORBIDDEN`): por ítem de la dotación, nombre, unidad, dotación y stock de su estación; sus
  reposiciones de los últimos 30 días (fecha, ítem, cantidad); y las líneas de su último conteo
  (servicios, esperado, real, alerta). Sin precios, sin bodega ni vitrina ni otras estaciones
  (REQ-074.4).

### 18.4 Vitrina desde la caja y la cortesía (`0065`)

- `stock_on_sale_item` — `after insert on sale_items for each row when (new.kind = 'product')`: si
  hay un ítem activo con `product_id = new.ref_id` en el negocio, inserta `sale` (vitrina → —,
  `new.qty`, `sale_id`, `sale_item_id`). No valida stock: la vitrina puede quedar negativa
  (REQ-072.3). Un producto sin ítem enlazado no hace nada. No toca `register_sale`.
- `stock_on_sale_void` — `after update of status on sales for each row when (old.status =
  'active' and new.status = 'voided')`: por cada `sale` de esa venta inserta `sale_void` (— →
  vitrina, misma cantidad y `sale_item_id`) con `on conflict do nothing` sobre el único parcial
  `(sale_item_id, kind)`. Así anular dos veces no devuelve dos veces, y cualquier otro `update` de
  `sales` no dispara (REQ-072.2). No toca `void_sale`.
- `stock_on_courtesy` — `after update of courtesy_served_at on tickets for each row when
  (old.courtesy_served_at is null and new.courtesy_served_at is not null)`: si
  `courtesy_product_id` tiene ítem enlazado, inserta `courtesy` (vitrina → —, 1, `ticket_id`); el
  único parcial por `ticket_id` evita el doble descuento (REQ-072.4).

Si el Hito 12 cambia la forma de las líneas de producto, debe avisar: este gancho depende de `kind`,
`ref_id` y `qty`.

### 18.5 Ejemplos

**Ejemplo M — conteo semanal con alerta.** Negocio al 10 %. Dotación: 1 caja de guantes (Barba
rinde 50), 1 cera mate (Corte rinde 40). Entre el lunes pasado y hoy, Juan registró en caja 30
cortes y 12 barbas, y entregó 1 caja de guantes vacía y 1 cera vacía (dos reposiciones). Hoy se
cuentan 1 caja de guantes (calculado 1) y 0 ceras (calculado 1).
- Guantes: esperado 12 ÷ 50 = 0,24; real 1 (el vacío) + 0 = 1. `1 > 0,264` pero `1 − 0,24 = 0,76 <
  1` → sin alerta: con unidades enteras, una caja abierta no es exceso.
- Cera: esperado 30 ÷ 40 = 0,75; real 1 (vacío) + 1 (faltante) = 2. `2 > 0,825` y `2 − 0,75 = 1,25
  ≥ 1` → **alerta** "Revisar con Juan". El faltante queda como `use`.

**Ejemplo N — rendimiento sugerido.** Gel en "Midiendo" para Corte. Cuatro conteos semanales (de
cualquier estación) con consumo: 160 cortes y 4 geles en total → sugerido `floor(160 ÷ 4) = 40`. Con
solo 3 conteos con consumo todavía no sugiere.

**Ejemplo O — costo por servicio.** Barba gasta guantes ($ 30.000 la caja, rinde 50 → 600), papel
cuello ($ 8.000 el rollo, rinde 100 → 80) y aceite ($ 25.000, rinde 50 → 500): "Barba: $ 1.180 en
insumos". Si la cuchilla estuviera en "Midiendo": "$ 1.180 · Incompleto".

**Ejemplo P — orden de compra.** Cera mate: mínimo 3, máximo 10, bodega 2 + vitrina 0 = 2 ≤ 3 →
pedir 8 × $ 18.000 = $ 144.000. Agua: mínimo 12, máximo 48, bodega 20 + vitrina 6 = 26 > 12 → no
aparece.

**Ejemplo Q — vitrina.** Vitrina con 2 aguas; se venden 3 en un cobro → vitrina −1, en rojo
(REQ-072.3). Se anula la venta → vitrina 2. Se intenta anular otra vez → sigue en 2.

### 18.6 Server actions y pantallas

- Acciones en `src/lib/actions/inventory.ts`; reglas puras en `src/lib/domain/inventory.ts` (alerta
  de §18.3, consumo esperado, texto de la orden de compra para WhatsApp, etiquetas de grupos y
  motivos, plantilla básica).
- `/admin/inventario` (nueva, dueño), chip "Inventario" en el menú: resumen con alertas de conteo
  ("Revisar con Juan: cera mate"), "Surtir vitrina", stock negativo, estaciones por cerrar y
  rendimientos sugeridos; acciones rápidas "Entrada a bodega", "Reponer" (barbero, ítem, cantidad,
  casilla "Recibí el envase vacío") y "Transferir".
- `/admin/inventario/catalogo`: lista por grupo; formulario del ítem (REQ-070.1/070.2, selector de
  producto para los de venta); "Servicios que lo gastan" con rendimiento o "Midiendo"; botón
  "Agregar plantilla básica" (guantes por caja de 50 pares, cuchillas por paquete de 10, papel cuello
  por rollo de 100; sin servicios, que el dueño escoge).
- `/admin/inventario/conteo`: escoger sitio (bodega, vitrina o estación); formulario con todos los
  ítems del sitio y lo calculado al lado; motivo cuando hay diferencia en bodega o vitrina; al
  guardar, resultado por ítem (servicios, esperado, real, alerta).
- `/admin/inventario/compra`: orden de compra agrupada por proveedor, total estimado y botón
  "Compartir por WhatsApp" (texto plano, `wa.me` sin número).
- `/admin/inventario/costos`: costo de insumos por servicio.
- `/admin/negocio`: campo "Alerta de consumo (%)".
- `/app/estacion` (nueva, barbero), chip "Mi estación": dotación, stock, reposiciones y último
  conteo, solo lectura (REQ-074.4).

### 18.7 Pruebas

- pgTAP `0063`: sitios en negocios nuevos y existentes; estación al crear, activar y desactivar un
  barbero; checks de `inventory_items`; `save_inventory_item` y `set_item_usage` (rechazos, producto
  de otro negocio); RLS (el barbero no ve las tablas, otro negocio tampoco) y permisos (`anon` nada).
- pgTAP `0064`: entrada con precio; transferencias válidas e inválidas; `INSUFFICIENT_STOCK`,
  `OVER_ALLOWANCE`, `STATION_CLOSED`; reposición con y sin vacío; movimientos inmutables; resumen.
- pgTAP `0065`: ejemplo Q (venta, negativo, anular dos veces, otro `update` de `sales` no mueve
  stock); producto sin ítem; cortesía una sola vez; `register_sale` y `void_sale` sin cambios.
- pgTAP `0066`: ejemplo M (con venta anulada y venta de otro barbero fuera de la cuenta), conteo
  inicial, mensual con motivo, `MISSING_LINES`, cierre de estación, ejemplo N y `accept_yield`.
- pgTAP `0067`: ejemplos O y P; `my_station` (solo lo suyo, sin precios; el dueño o un barbero de
  otro negocio → `FORBIDDEN`).
- Unitarias: `inventory.ts` (regla de alerta del ejemplo M, consumo esperado, texto de la orden,
  plantilla básica).
- Integración: acciones de inventario contra Postgres local.
- E2E (Pixel 7 + iPhone 13): el dueño crea un ítem, registra una entrada, repone con envase vacío y
  cuenta la estación con alerta; el barbero ve "Mi estación".

## 19. Hito 14 — Rendimiento percibido y medición (REQ-075, ADR-043)

> Aprobado por Henry (2026-11-06, PR #109, ADR-043). Sin migraciones ni cambios de datos. Solo frontend y una dependencia.

### 19.1 Esqueletos (REQ-075.1, REQ-075.2)
- Un `loading.tsx` por ruta de REQ-075.1. Next lo usa como `Suspense` de la página: lo manda primero
  en el HTML (también al abrir el link directo, por streaming) y lo reemplaza cuando el Server
  Component trae los datos (`cacheComponents: false` no lo impide).
- Componente `src/components/ui/Skeleton.tsx`: `<SkeletonBlock className="h-12 w-full" />` (`bg-line`
  redondeado, `motion-safe:animate-pulse`, sin texto) y `<SkeletonScreen>` (contenedor con
  `aria-busy="true"` y `<span className="sr-only">Cargando…</span>`). Cada `loading.tsx` arma la
  forma con bloques: título, tarjeta del turno actual, 3 filas de la lista, botón primario abajo.
- **Layout del personal.** Un `loading.tsx` solo envuelve la página, no el layout de su segmento.
  `(staff)/layout.tsx` y `(staff)/admin/layout.tsx` esperan `getStaffSession()` antes de pintar: al
  abrir el link directo de `/app/fila`, `/admin/fila` o `/admin/caja` la pantalla seguiría en blanco
  durante esa espera. Por eso el `await` de la sesión pasa a un componente `StaffGate` (misma
  lógica: sin sesión → `redirect`) dentro de `<Suspense fallback={<StaffShellSkeleton />}>` en
  `(staff)/layout.tsx`; `StaffShellSkeleton` es el encabezado y tres bloques. `admin/layout.tsx` hace
  lo mismo con su verificación de rol. Navegando dentro de la app el layout ya está pintado y solo
  se ve el `loading.tsx` de la página.
- `(public)/[slug]/layout.tsx` solo espera dentro de `generateMetadata`, que Next 16 manda en
  streaming a los navegadores: no bloquea el esqueleto.
- El service worker no cambia: sin red sigue la última copia (REQ-011.6); el esqueleto solo se ve
  con red lenta.
- Pruebas: unitaria de `SkeletonScreen` (`aria-busy`, "Cargando…", clase `motion-safe:`, sin texto
  de datos). E2E: la consulta lenta es del servidor a Supabase, no del navegador, así que frenar la
  red con Playwright no la simula en la carga inicial. Se navega dentro de la app (clic en un
  enlace) y se demora con `page.route` la petición de datos de la página (`?_rsc=`); se ve el
  esqueleto y después la pantalla. Para el link directo basta comprobar que el HTML inicial ya trae
  el esqueleto (`aria-busy`) antes del contenido.

### 19.2 Velocidad real (REQ-075.3, REQ-075.4)
- Opción elegida por Henry (ADR-043, 2026-11-06): `@vercel/speed-insights` con `<SpeedInsights beforeSend={…} />` en
  `src/app/layout.tsx`. El script se sirve desde el mismo dominio (`/_vercel/speed-insights/…`), no
  pone cookies y solo envía en producción.
- `beforeSend` usa la función pura `redactVitalsUrl` (`src/lib/domain/vitals.ts`, con pruebas):
  quita `?…` y `#…`, y cambia el segmento del token por el patrón en `/t/`, `/c/`, `/regalo/` e
  `/invitacion/` (`/t/abc123?x=1` → `/t/[token]`). Cualquier otra ruta pasa sin el query.
- Se revisa en Vercel → Speed Insights, filtrando por `/[slug]` y `/app/fila` (pantallas de NFR-001).
- ADR-054 (2026-11-09): Speed Insights queda sin activar por costo. El componente sigue en el código y
  no envía nada mientras no se active; la referencia de velocidad es Lighthouse móvil del CI
  (`lighthouserc.json`).
- Descartada (ADR-043): `useReportWebVitals` hacia una tabla propia en Supabase.

### 19.3 Región
- Las funciones de Vercel van en la misma región que el proyecto de Supabase (configuración del
  proyecto en Vercel, o `regions` en un `vercel.ts`/`vercel.json` nuevo; hoy el repo no tiene
  ninguno). Cada server action hace varias consultas: si están en continentes distintos, cada una
  suma ~100 ms de viaje. Es configuración, no requisito: no tiene CA ni prueba en la matriz.

## 20. Cambio — Daviplata como medio de pago (REQ-023.1, REQ-027.1, ADR-045)

- **Datos:** `alter type payment_method add value 'daviplata' after 'nequi'` (0068). Ninguna función
  de cobro valida la lista: todas convierten con `(p ->> 'method')::payment_method`, así que
  `register_sale`, `register_membership_fee` y `sell_gift_card` lo aceptan sin cambios.
- **Resumen del día:** 0068 copia `cash_day_summary` de 0062 y solo agrega `'daviplata'` en
  `byMethod` y la etiqueta "Daviplata" en el detalle de ventas (antes un medio desconocido caía en
  "Tarjeta de regalo"). `close_cash_day` guarda esa foto, así que los cierres nuevos ya la traen.
- **Cierres anteriores:** su `totals.byMethod` no tiene `daviplata`; la app lo lee como 0
  (`ClosureTotals.byMethod.daviplata` es opcional).
- **UI:** el orden es Efectivo, Nequi, Daviplata, Transferencia, Tarjeta en el cobro, la cuota de
  membresía, la venta de tarjeta de regalo y Caja de hoy.

## 21. Hito 15 — Inicio "Hoy" del dueño (REQ-076, REQ-077, ADR-046)

> Aprobado por Henry (2026-11-06, ADR-046). Sin migraciones: reúne server actions que ya existen.

### 21.1 Ruta y carga (REQ-076.1, REQ-076.10, REQ-076.11)
- `src/app/(staff)/admin/page.tsx` deja de hacer `redirect("/admin/fila")` y pinta "Hoy". El control
  de rol sigue en `admin/layout.tsx` (barbero → `/app`, REQ-030); `StaffGate` y su esqueleto (§19.1)
  no cambian.
- Cada bloque es un Server Component propio dentro de su `<Suspense fallback={<…Skeleton />}>`:
  `TodayAlerts`, `TodayQueue`, `TodayCash`, `TodayAppointments`, `TodayRemind` y, en escritorio,
  `TodayWeek`. Next los manda en streaming en el orden en que terminan; ninguno espera a otro.
- Cada bloque envuelve su carga en `try/catch` y, si falla, pinta `TodayBlockError` ("No se pudo
  cargar" + "Intentar de nuevo", que hace `router.refresh()`). Un `error.tsx` tumbaría toda la página,
  por eso el error es por bloque.
- Orden en el celular (una columna): alertas, fila, caja, citas, recordar. En ≥ 1024 px, rejilla de
  12 columnas: fila (8) y alertas (4) arriba; caja (4), citas (4) y semana (4) abajo; recordar dentro
  de la columna de alertas.
- `loading.tsx` de `/admin` = forma de la rejilla con `SkeletonBlock` (mismo componente de §19.1).

### 21.2 Fuentes de cada bloque (sin datos nuevos)
| Bloque | Server action existente | CA |
|---|---|---|
| Fila en vivo | `getBusinessQueue()` (`queue.ts`): esperando, estimado y estado por barbero | REQ-076.2 |
| Caja | `getCashDay()` y `getCashDay(hoy − 7)` (`cash.ts`, `cash_day_summary`) | REQ-076.4 |
| Citas | `getAppointmentAgenda()` (`appointments.ts`); oculto si citas está apagado | REQ-076.5 |
| Alertas: caja | nueva lectura `getUnclosedDays()` en `cash.ts`: `sales.business_day` de los últimos 7 días (sin hoy, sin anuladas) que no estén en `cash_closures`, con el cliente de la sesión (RLS) | REQ-076.6 |
| Alertas: limpieza | `getOwnerCleaningSummary()` (`cleaning.ts`); nada si el módulo está apagado | REQ-076.6 |
| Alertas: inventario | `getInventoryOverview()` (`inventory.ts`), ítems con `inventory_is_alert` | REQ-076.6 |
| Alertas: membresías | `memberships_expiring` vía `memberships.ts`, ventana de 7 días | REQ-076.6 |
| Recordar | `getBirthdaysThisWeek()` y `getInactiveCustomers()` (`customers.ts`), solo los conteos | REQ-076.7 |
| Semana | nueva lectura `getWeekDailyTotals()` en `cash.ts`: el `total` de `cash_day_summary` de cada día de lunes a hoy (la cifra de la Caja), con el cliente de la sesión. `weekly_summary.days` solo trae ocupación (ADR-048) | REQ-076.9 |

- La lógica de qué alerta va y en qué orden es pura: `buildOwnerAlerts(input)` en
  `src/lib/domain/owner-alerts.ts` (entra lo que devolvieron las actions, sale una lista ordenada
  `{kind, text, href}`), probada con Vitest. "Todo en orden" cuando la lista está vacía.
- Comparación de caja (PA-H15-1, día completo): el texto es "El jueves pasado (todo el día): $ X",
  con el día de la semana de `src/lib/domain/time.ts`.
- Nombres cortos con `short_name` / el helper que ya usa la fila; ningún bloque recibe celulares
  (REQ-076.2, REQ-076.7).

### 21.3 Tiempo real (REQ-076.3)
- Un componente cliente `TodayLive` usa `use-queue-subscription` (`queue:<business_id>`). El canal ya
  avisa cambios de turnos y de ventas (`notify_queue_changed(…, 'sale')`, 0025). Al recibir la señal,
  con el mismo debounce de 300 ms, hace `router.refresh()`: Next vuelve a pedir la página y solo
  cambian los bloques cuyo resultado cambió. Reconectar también refresca (ADR-008).

### 21.4 Menú del dueño (REQ-077)
- `AdminNav` pasa de chips a una sola lista de grupos `ADMIN_GROUPS` en `src/lib/domain/admin-nav.ts`
  (fuente única para la barra, "Más" y el menú lateral; la prueba verifica que contiene los 19 módulos
  de hoy más "Hoy", REQ-077.4).
- Celular (< 1024 px): barra inferior fija, 5 destinos de ≥ 48 px, con `env(safe-area-inset-bottom)`;
  "Más" abre una hoja inferior con los grupos. El contenido deja espacio abajo para que la barra no
  tape el botón principal.
- Escritorio (≥ 1024 px): menú lateral fijo de 240 px con los grupos; la barra inferior se oculta.
- `aria-current="page"` en el destino actual (prefijo de ruta, como hoy).
- Insignia de "Hoy" (REQ-077.6): el layout del dueño no espera las alertas para pintar el menú; la
  insignia es un Server Component en su propio `Suspense` con fallback vacío, que llama a la misma
  `buildOwnerAlerts`.
- El menú del barbero no cambia.

### 21.5 Pruebas
- Unitarias: `buildOwnerAlerts` (orden, módulo apagado sin alertas, lista vacía), `ADMIN_GROUPS`
  (grupos y módulos), texto de comparación de caja, bloque con error sin tumbar los demás.
- E2E (Pixel 7, iPhone 13, y un escritorio 1280 px): el dueño entra a `/admin` y ve "Hoy"; el barbero
  va a `/app`; un turno tomado en otro navegador aparece en "Hoy" en < 3 s; una venta cambia el total;
  la barra inferior en móvil y el menú lateral en escritorio llevan a cada módulo.


## 22. Hito 16 — Sistema visual nuevo (REQ-078, ADR-047)

> Aprobado por Henry (2026-11-07, ADR-047). Fuente visual: lienzo "TurnOS — Rediseño"
> (https://claude.ai/artifact/VK8TXA9Aw9tnZMnrXZ4kPU) y su copia en `docs/diseno/tableros/` (una
> captura PNG por tablero, PA-H16-3). Sin migraciones ni cambios de flujo.

### 22.1 Tokens (`src/app/globals.css`, `@theme`) (REQ-078.1, REQ-078.2)
| Token | Valor | Uso | Contraste |
|---|---|---|---|
| `surface` | #F5F7FA | fondo de página | — |
| `card` | #FFFFFF | tarjetas, hojas, filas | — |
| `ink` | #14213A | texto principal | 14,96 sobre `surface` |
| `muted` | #4A5872 | texto secundario | 7,17 sobre `card` |
| `line` | #DCE2EA | divisores | decorativo |
| `line-strong` | #8593A8 | borde de campos | 3,12 (no texto) |
| `brand` / `brand-ink` | #0E1E3D / #FFFFFF | acción principal, cabecera | 16,9 |
| `brand-soft` | #E8ECF4 | opción elegida, destino activo | — |
| `accent` / `accent-ink` | #C21E2F / #FFFFFF | **solo** atención ahora | 5,96 |
| `accent-soft` | #FBEAEC | fondo de alerta | `danger` encima: 6,39 |
| `accent-on-brand` | #FF5A68 | punto "en vivo" sobre azul marino | 5,44 |
| `warn-on-brand` | #F2C46D | "En pausa" en el televisor (sobre azul marino, T-176) | 10,14 |
| `ok-on-brand` | #7FD39A | "Libre" en el televisor (sobre azul marino, T-176) | 9,19 |
| `called` | #C21E2F | "¡Es tu turno!" y turno llamado (antes era el amarillo #fef3c7) | 5,96 |
| `danger` | #A8182A | texto y contorno destructivo, errores | 6,39 sobre `accent-soft` |
| `ok` / `ok-soft` | #1E6B3A / #E6F2EA | terminado, cuadra | 6,52 |
| `warn` / `warn-soft` | #8A4B00 / #FBF0DC | sin conexión, por vencer | 6,8 |
| `skeleton` | #E3E8EF | esqueletos | — |
| `flash` | #FFF6D6 | fila nueva por tiempo real | — |

- Esquinas: `xs` 5 (chips), `sm` 8 (opciones), `md` 10 (botones, campos, paneles), `lg` 20 (hojas
  inferiores). Sin `rounded-full` salvo puntos e interruptores.
- Sombra solo en hojas y diálogos (`shadow-overlay`); tarjetas con borde `line`, sin sombra.
- Tipografía `system-ui`: número del turno 120 px, cifra de caja 40, título 28, encabezado 20,
  botón 18, cuerpo 16, meta 14. Cifras con `tabular-nums`.
- `tests/unit/design-tokens.test.ts` lee `globals.css`, calcula el contraste de cada par de la tabla
  y falla si alguno baja del mínimo (REQ-078.2).

### 22.2 Migración sin sorpresas (ADR-047)
1. Agregar `brand` con el azul actual (#1d4ed8) y cambiar todos los usos de `accent` a `brand`
   (`rg "(bg|text|border|ring|outline|from|fill|stroke)-accent"`). A la vista no cambia nada.
2. Cambiar `ring-blue-200` y demás colores de paleta por tokens (REQ-078.1).
3. Poner los valores nuevos de la tabla; `accent` pasa a rojo y se usa solo donde REQ-078.3 lo
   permite.
- `scripts/lint-design.ts` (`pnpm lint:design`, en CI junto a `lint:texts`) falla si en `src/`
  aparece: clase de paleta Tailwind (`-(slate|gray|blue|red|green|amber|yellow)-\d{2,3}`), hex suelto
  en `.tsx`, `gradient`, `backdrop-blur`/`backdrop-filter`, `next/font` o `fonts.googleapis`
  (REQ-078.1, REQ-078.14), o `bg-accent` fuera de la lista de archivos permitidos (REQ-078.3).

### 22.3 Componentes base (`src/components/ui/`)
| Componente | Estados | CA |
|---|---|---|
| `Button` (`primary`, `secondary`, `danger`, `text`; tamaño `giant` 80 px) | normal, tocado, foco visible, deshabilitado, guardando ("Guardando…"), error | 078.3, 078.5, 078.9 |
| `Field`, `PhoneField` (+57, formato 3XX XXX XXXX), `MoneyField` (`parseCOP`), `PinField` (6 casillas, solo puntos) | vacío, foco, error con texto, deshabilitado | 078.5, 078.7 |
| `OptionList` (servicio, barbero, medio de pago) | elegido = borde 2 px `brand` + `brand-soft` + marca; nunca solo color | 078.5 |
| `StatusChip` | en espera, llamado (rojo relleno), en servicio, terminado, cancelado, no vino, cita | 078.3 |
| `Sheet` (móvil) y `Dialog` (escritorio) | confirmación de destructivos; foco al primer campo; Esc / deslizar cierra | 078.3, 078.13 |
| `Skeleton`, `EmptyState`, `ErrorState`, `OfflineBar`, `Toast` (con "Deshacer") | — | 078.8–078.11 |
| `FlashRow` | entra con `flash` y se desvanece 1,2 s | 078.12 |
| `Icon` | SVG de trazo 1,75 px en línea, `currentColor` | 078.14 |

- Los que ya existen (`ui/Skeleton.tsx` de §19.1, `ui/ConnectionBanner.tsx` y los diálogos de
  confirmación de cada módulo) se reescriben con estas piezas, no se duplican.
- Movimiento: utilidades `motion-enter` (translateY 8 px + opacidad, 200 ms) y `motion-sheet`
  (translateY 100 % → 0, 250 ms) con `@media (prefers-reduced-motion: reduce)` que deja solo
  opacidad (REQ-078.13).

### 22.4 Pantallas y su tablero del lienzo
| Superficie | Rutas | Tablero | Tarea |
|---|---|---|---|
| Cliente | `/[slug]`, `/[slug]/turno`, `/t/[token]`, `/[slug]/cita`, `/c/[token]`, `/regalo/[token]`, `/[slug]/privacidad`, `/[slug]/pantalla` | Cliente-Negocio, Cliente-MiTurno, Cliente-Cita, Cliente-Escritorio, Cliente-Pantalla | T-162 |
| Barbero | `/app/fila` (con cobro), `/app/clientes`, `/app/mis-numeros`, `/app/limpieza`, `/app/estacion`, `/app/mis-fotos` | Barbero-Fila, Barbero-Cobro, Barbero-Otros | T-163 |
| Acceso | `/entrar`, `/invitacion/[token]`, `/crear-negocio` | Acceso | T-164 |
| Dueño: Hoy y menú | `/admin` | Dueno-Hoy, Dueno-Hoy-Movil (Hito 15, §21) | T-150…T-153 |
| Dueño: fila y caja | `/admin/fila`, `/admin/caja`, `/admin/caja/[fecha]` | Dueno-Fila, Dueno-Caja, Dueno-Caja-Movil | T-165 |
| Dueño: módulos | `/admin/{citas,semana,fidelidad,recordar,membresias,regalos}` (T-166); `/admin/{limpieza,productos,inventario/*,barberos,servicios,horario,qr,mensajes,negocio,privacidad}` (T-167) | Dueno-Operacion, Dueno-Clientes, Dueno-Local, Dueno-Config | T-166, T-167 |

- Cada tablero trae notas "Carga primero", "Se reserva" y "Movimiento": son la guía para el
  esqueleto y el orden de `Suspense` de cada pantalla.
- Si un tablero muestra un dato o botón que la app no tiene, no se construye: se anota en la tarea.

### 22.5 Pruebas
- Unitarias: contraste de tokens; `maskPhone` en cada lista; `PinField` nunca pinta dígitos; `Button`
  en guardando no dispara dos veces.
- `pnpm lint:design` en CI.
- E2E (Pixel 7, iPhone 13, 360 px y escritorio 1280 px; tablet 768 para "Hoy" y caja): por cada ruta
  de §22.4, sin desplazamiento horizontal, ≤ 1 botón principal visible, botones ≥ 48 px, CLS ≤ 0,1
  medido con `PerformanceObserver` sobre "Slow 4G", estado sin conexión con `context.setOffline`, y
  con `reducedMotion: 'reduce'` las transiciones no usan `transform`.
- Revisión visual: captura de cada ruta junto al tablero en el PR (no bloquea CI).

### 22.6 Barbero fiel al tablero (ADR-051, REQ-078.16…20)

Comparación del 2026-11-08 contra Barbero-Fila, Barbero-Cobro y Barbero-Otros. "No se construye" =
el tablero lo muestra y la app no tiene el dato o la función.

**Marco del barbero (T-169).** Sin franja azul en el layout: cada pantalla empieza con su título
(como el tablero). Solo Mi fila tiene franja azul marino de 56 px: nombre del barbero en negrita y su
estado ("Disponible", "En pausa") en texto suave; a la derecha "Pausar"/"Volver" en contorno claro.
"Salir" pasa a "Más". Menú de abajo con ícono SVG de trazo encima de cada texto (Mi fila, Clientes,
Números, Limpieza, Más) y punto rojo en Limpieza si falta la de apertura. "Más" abre una hoja con
Mis fotos, Mi estación, "Nueva venta" y "Salir". No se construye: "Silla N" (la app no tiene sillas).

**Mi fila (T-169).** De arriba abajo:
1. Aviso de limpieza (44 px, ámbar, solo si falta): "Falta la limpieza de apertura" · "Hacerla".
2. Bloque del turno (110 px reservados), según el estado:
   - Silla libre con gente: rótulo "SIGUE"; número (48 px, negrita) y nombre (20 px); debajo
     "<servicio> · esperando hace N min". Botón principal "Llamar a <número>".
   - Llamado: rótulo "LLAMASTE A"; borde izquierdo rojo de 4 px; número y nombre; insignia roja
     "Llamado" y "hace N min". Botones "Empezar corte" (principal) y "No vino" (contorno).
   - En servicio: rótulo "ATENDIENDO"; número y nombre; insignia azul marino "En servicio" y
     "desde <hora> · N min". Botón "Terminar y cobrar" (abre el cobro).
   - Vacío: "Nadie en tu fila por ahora" y el texto del tablero sobre "el primero libre" y el QR;
     botón "Llamar al siguiente" deshabilitado.
3. Cobros pendientes (si hay): una fila de 60 px "N cobros pendientes" con flecha; abre una hoja
   con la lista y "Cobrar" en cada uno (REQ-078.18).
4. "DESPUÉS · N MÁS": filas de 60 px a todo el ancho con divisores: número en negrita, nombre, y a
   la derecha "Cita <hora>" en recuadro si es cita o el servicio en texto suave. Turno nuevo entra
   al final con fondo ámbar que se desvanece (REQ-078.12). Sin el primero (ya está en "Sigue").
   Tocar una fila abre una hoja con el turno y "Avisar por WhatsApp" (antes "📲 Avisar" en cada
   fila; la función se queda, sin emoji).
5. Zona del botón fija sobre el menú: 80 px (+56 px si hay "No vino"). Sin red, el botón queda
   deshabilitado con "Sin señal no podemos avisarle. Reintentamos solos." debajo; con red, la línea
   pequeña "Actualizado hace N s" (REQ-011.6) en el mismo lugar.
- "Llamar a <número>" manda el id del turno: `call_next(p_barber_id, p_expected uuid default null)`
  (migración `0069_call_expected`). Si `p_expected` no es null y el turno que tocaría es otro,
  levanta `NOT_NEXT` sin cambiar nada; la acción muestra "Ese turno ya no es el siguiente." y relee.
- "Sigue" es el turno que `call_next` llamaría ahora: `my_next_ticket()` (0069) devuelve
  `barber_next_ticket` (0046) del barbero en sesión, que salta a quien no cabe antes de una cita.
  Tocar "Sigue" abre la misma hoja que las filas de "Después" (REQ-009.4).
- No se construye: "7 de 10 cortes" en "Sigue" ni "le llegó el WhatsApp" (la fila no trae ese
  dato), la nota del cliente en "Atendiendo" (no hay notas de cliente).

**Cobro (T-170).** `CheckoutSheet` en pantalla completa por debajo de 640 px (hoja centrada desde
640 px), para el barbero y para "Nueva venta" del dueño:
- Encabezado: flecha "Volver", "Cobrar a <nombre>" y "<número> · terminó <hora>" (sin turno:
  "Nueva venta").
- SERVICIO: una fila "<servicio> $ <precio>" por línea (tocarla cambia el servicio en una hoja);
  fila "Descuento" con el campo de plata a la derecha (y su motivo debajo si es > 0); interruptor
  "Corte gratis · lleva X de 10" cuando hay premio, "Usar membresía · <familia>" cuando aplica;
  "+ Agregar servicio" como enlace.
- PAGO CON: fila "Tarjeta de regalo" con "Agregar" (abre el código y saldo).
- DE LA VITRINA: solo los productos elegidos, filas de 56 px con miniatura 40×40, nombre, − n + y
  precio; "+ Agregar producto" abre una hoja con la vitrina (categorías y lista); "¿Quién vendió?
  <nombre>" a la derecha (tocar cambia).
- MEDIO DE PAGO: rejilla de 3 columnas: Efectivo, Nequi, Daviplata, Transf., Tarjeta (elegido con
  borde y fondo suave).
- "Cobrar después" y "No se cobró" como enlaces de texto al final del contenido.
- Pie fijo de 128 px: "Total" y la cifra (40 px), botón "Cobrar $ …" ("Guardando…" al enviar).
- Error: recuadro con borde rojo "No quedó cobrado." y la explicación; el botón vuelve a "Cobrar".
- No se construye: "Dividido" general (la app solo divide lo que falta de una tarjeta de regalo).

**Las demás del barbero (T-171).**
- Clientes: buscador con lupa ("Buscar por nombre o celular"); una lista a todo el ancho: nombre en
  negrita, "*** <últimos 4>" · "hace N semanas", a la derecha "X/10" de fidelidad e insignia
  "Familia" si tiene membresía. Los de hoy en la fila primero, sin tarjetas. `barber_customers`
  (0070) trae `stamps`, `stamps_required` y `has_membership`; sin los 3 primeros dígitos del
  tablero (REQ-018.4: el barbero solo ve los últimos 4).
- Detalle del cliente: "‹ Clientes", nombre y celular completo; filas Fidelidad ("X de 10 · faltan
  N"), Cumpleaños y Membresía; "NOTA PARA EL PRÓXIMO" (las notas de la ficha, REQ-018.4) con
  "Editar" que abre una hoja con nota, preferido y cumpleaños; "ÚLTIMOS CORTES" con fecha ·
  servicio · barbero y precio (precio solo de los suyos; los no terminados dicen "No llegó" o
  "Cancelado", REQ-018.2). El dueño conserva su ficha de siempre.
- Mis números: pestañas "Hoy", "Semana" y "Mes" (control segmentado, una sola consulta desde el
  día 1 o el lunes, lo que sea antes); "Tu comisión hoy/de la semana/del mes" en grande (54 px) y
  "de $ X en servicios · N %"; filas Servicios, Comisión de servicios (REQ-069.5), Cortes gratis
  dados, Productos vendidos ("n · $ comisión de productos") y Compras tuyas con descuento (en rojo,
  negativo, solo si hay); "POR SERVICIO" con nombre, cantidad y plata; "VENTAS DE LA SEMANA" como
  filas. Las compras con descuento las lee `my_staff_purchases(p_from)` (0070): el RLS de `sales`
  no se las deja ver porque la venta va sin barbero.
- Mis fotos: rejilla de 3 columnas con casillas cuadradas numeradas (`aspect-ratio`), botón
  principal fijo "Subir foto" (un `<label>` sobre un `input type=file` oculto, REQ-078.20), "N de 12"
  y "Toca una foto para borrarla" (confirma en un diálogo, no en el del navegador). La foto escogida
  se confirma en la hoja "Nueva foto" (REQ-039.3). No se construye: ordenar arrastrando (las fotos
  no tienen orden guardado). `/admin/barberos` usa el mismo componente sin el botón fijo.
- Limpieza: control segmentado Apertura / Cierre / Profunda; lista con casillas de 48 px; "FOTO DE LA
  ESTACIÓN" con recuadro punteado de 150 px "Tomar foto" que se vuelve la vista previa; botón fijo
  "Enviar (faltan N y la foto)" deshabilitado (gris) hasta completar. Los puntos empiezan sin
  marcar; para mandar uno sin hacer (REQ-061.3) se toca "No se hizo" y se escribe "¿Por qué?": ese
  ya no cuenta como faltante. "la foto" solo falta en el cierre (REQ-061.4: en apertura y profunda
  es opcional). Arranca en la primera que falta; las hechas dicen quién y a qué hora. La lista es
  la misma para el dueño en `/admin/limpieza`.
- Mi estación: filas a todo el ancho con el insumo y "N de M <unidad>" (en ámbar "Por reponer" si
  tiene menos de su dotación); la ayuda "Cuando se te acabe algo, entrega el envase vacío en la
  caja"; reposiciones y último conteo como filas. No se construye: botón "Se acabó" ni la fila "En
  camino" (la reposición la registra el dueño al recibir el envase, REQ-071.4; no hay pedidos).

### 22.7 Cliente fiel al tablero (ADR-052, REQ-078.21…26)

Comparación del 2026-11-08 contra Cliente-Negocio, Cliente-MiTurno, Cliente-Cita, Cliente-Escritorio
y Cliente-Pantalla, con el CSS correcto (build local y preview sin caché). "No se construye" = el
tablero lo muestra y la app no tiene el dato o la función.

**CSS publicado (T-172).** `scripts/check-deploy.ts` (`pnpm check:deploy <url>`): baja
`<url>/gamma-club` (o la ruta que se pase; falla si no responde 200 o es "Negocio no encontrado"), toma cada `<link rel="stylesheet">`, baja el CSS y verifica que cada
`--color-*` y `--radius-*` del `@theme` de `src/app/globals.css` aparezca con su valor y que exista la
regla `.bg-brand{`. Sale con código 1 y la lista de lo que falta. Se corre después de cada despliegue
a producción (paso en `docs/estado-del-proyecto.md` y en la guía de despliegue). La lógica que
compara (`compareDeployedCss(themeCss, servedCss)`, `src/lib/design/deploy-css.ts`) es pura y
tiene prueba unitaria.

**Portada y tomar turno en una pantalla (T-173).** `/[slug]` (celular, de arriba abajo):
1. `PublicHeader`: marca 48×48 en `brand`, nombre (20 px negrita) y "Abierto hasta <hora>" en
   `muted` (cerrado: "Cerrado · <próxima apertura>" en `danger`). Sin la dirección (pasa a "Ver
   menú").
2. Bloque en vivo (124 px reservados, tarjeta con borde): punto `called` · "N esperando" (cifra 20 px
   negrita) · "en vivo" a la derecha; una línea por barbero (máx. 5 y "y N más"): nombre a la
   izquierda; a la derecha "n · ~ N min" (`publicBarberLines`), "En pausa" en `warn` o "Libre" en
   `ok`. Sin la línea "Te atenderían de una vez".
3. "¿Qué te vas a hacer?": rejilla 2×N de celdas de 60 px con nombre (negrita) y precio debajo; sin
   la duración (sigue en el `title` y en la confirmación). Elegido: `OptionList` (borde 2 px `brand`
   + `brand-soft`).
4. "¿Con quién?": fichas en una fila con desplazamiento horizontal dentro de su caja (no la página),
   "El primero libre" primero; en pausa deshabilitada con "(en pausa)". "Ver cortes" (REQ-039.5) se
   queda como enlace pequeño debajo de la fila de fichas para el barbero elegido que tenga fotos.
5. "Tu nombre", "Tu celular" (`PhoneField` +57).
6. Lo que la app tiene y el tablero no, en este orden y solo cuando aplica: cumpleaños (REQ-037.2),
   "Bebida de cortesía" (REQ-038.3), aviso de cierre cercano, "Avísame por WhatsApp".
7. Privacidad en una línea: casilla "Acepto el aviso de privacidad (Ley 1581)" con "aviso de
   privacidad" como enlace (REQ-002.1 pide texto corto + enlace; el texto largo actual sale). Ya
   aceptada: "Ya aceptaste nuestra política de datos. Leerla" (REQ-002.4).
8. Barra fija abajo (130 px, el contenido lleva el mismo padding inferior): "Tomar turno" (principal)
   y debajo, en una línea, "Reservar una cita" (si hay citas, REQ-050.1) y "Ver menú" (si hay
   productos a la venta) como enlaces. Guardando: "Guardando…" y campos en solo lectura. Sin red:
   deshabilitado con "Necesitas señal para tomar turno. Lo que escribiste no se borra." Error del
   servidor: recuadro `accent-soft` con borde `danger` encima de la barra: "**No pudimos darte el
   turno.** Revisa la señal y toca "Tomar turno" otra vez. Tus datos siguen ahí."
9. Cerrado: sin formulario; en su lugar "Abrimos: <próxima apertura>." y "Reservar una cita" si hay.
- "Ver menú" abre `Sheet` "Menú" con la dirección del local arriba y "Lo que vendemos" (foto 48×48,
  nombre, precio) y "Se compran en el local." (REQ-038.2).
- `/[slug]/turno` → `redirect('/[slug]')` (se conserva la ruta). `JoinForm` se monta en la portada; los
  E2E que entran por `/turno` cambian a la portada.
- Escritorio (≥ 1024 px, Cliente-Escritorio): encabezado a todo el ancho con "Reservar una cita" y
  "Ver menú" a la derecha; a la izquierda "● N personas esperando ahora" (cifra 64 px) y una tabla
  con BARBERO, ESTADO ("Atendiendo", "En pausa" en `warn`, "Libre" en `ok`), EN FILA y ESPERA APROX.
  ("—" en pausa, "ya" si libre), y debajo "Tomas el turno aquí y te vas a tu casa. Te escribimos por
  WhatsApp cuando falten dos. La lista se actualiza sola."; a la derecha la tarjeta "Tomar turno" con
  el mismo formulario (botón al final, no fijo). Pie "Fila con TurnOS".
- No se construye: "vuelve 4:30 p. m." de la pausa (no hay hora de regreso).

**Mi turno (T-174).** `MyTicket`, de arriba abajo:
1. Encabezado 48 px: marca 28×28, nombre del negocio y a la derecha "● En vivo" (sin red: "sin
   señal" en `muted`, con la franja de REQ-078.10 encima).
2. Tarjeta "Tu turno" (214 px reservados): rótulo "Tu turno", número a 120 px (`clamp` hasta 30 vw),
   `StatusChip` del estado. Sale "Hola, <nombre>".
3. Dos celdas de 104 px: "Vas de" + "N.º" (28 px) + "N antes de ti" ("Eres el siguiente" cuando es
   1.º); "Te toca en" + "~ N min" + "cerca de <hora>" (ahora + espera, `formatTimeBogota`). Sin
   estimado: el texto de hoy ("Tu barbero está en pausa"…) en la celda. Sin red: "a las <hora>" y
   "puede haber cambiado".
4. Fila del barbero: círculo con iniciales (`brand-soft`), nombre (negrita) y "<servicio> · $
   <precio>"; "El primero libre" mientras no hay asignado.
5. Barra de 4 pasos (4 px, `brand` lleno hasta el paso actual) con En espera, Tu turno, En servicio,
   Listo.
6. "Puedes esperar en tu casa. Te escribimos por WhatsApp cuando falten 2 turnos. Esta página se
   actualiza sola." (con aviso por WhatsApp; si no, sin la frase de WhatsApp).
7. Lo de la app que el tablero no tiene: "Ya tienes un turno en la fila. Este es.", "Cita <hora>",
   bebida (ícono SVG de taza en vez del emoji) con "Cambiar bebida", aviso por WhatsApp, membresía,
   cortes de fidelidad (en espera), "Actualizado hace N s".
8. Barra fija: "Cancelar turno" (contorno rojo) y "Ver menú del local" (enlace, abre la misma hoja de
   la portada). Hoja de cancelar: "¿Cancelar tu turno <número>?", "Pierdes tu puesto en la fila. Si
   vuelves, tomas turno nuevo al final.", "Sí, cancelar turno" (contorno rojo), "No, seguir en la
   fila".
- Llamado: el bloque `called` reemplaza encabezado y tarjeta (≈ 380 px desde arriba): campana SVG,
  "¡Es tu turno!" (32 px), número (96 px), "Pasa a la silla de <barbero>"; debajo una fila con ícono
  de ubicación "Acércate al local. <barbero> te está esperando."; barra de pasos en "Tu turno"; abajo
  el enlace rojo "No puedo ir: cancelar turno" (abre la misma hoja). Título de la pestaña "¡Es tu
  turno! · <número>" y vibración (ya existen).
- En servicio: tarjeta con el número, `StatusChip` "En servicio" y "Con <barbero> desde <hora>"
  (`started_at`); barra en "En servicio"; si tiene bebida, fila con taza "Tu bebida va por la casa"
  y el nombre de la bebida; "Ver menú del local" en contorno.
- Terminado: sin tarjeta del número; "✓ TERMINADO · <hora>" en `ok` (`finished_at`), "Quedaste
  bien, <nombre>." (28 px), "<número> · <servicio> con <barbero>"; tarjeta "Tus cortes · N de 10"
  con 10 círculos (llenos los sellos, el 10.º punteado) y "Te faltan N cortes para el gratis." (o
  "Tu próximo corte es gratis."); tarjeta "¿Cómo te fue con <barbero>?", "Una reseña en Google
  ayuda a que más vecinos nos encuentren. Toma un minuto." y "Dejar reseña en Google" (solo con
  enlace, REQ-036.3); "Tomar otro turno" como enlace. Cancelado y no vino: como hoy, con el
  encabezado nuevo.
- Migración `0072_public_ticket_times.sql` (0070 la tomó T-171): `get_ticket_by_token` agrega
  `startedAt`, `finishedAt` y `servicePrice` (columnas que ya existen en `tickets`). Solo cambia la
  función; pgTAP en `supabase/tests/0072_public_ticket_times.sql`.
- No se construye: prefijo "A" del número, "Silla 3" (sin sillas).

**Cita, Mi cita, tarjeta de regalo y privacidad (T-175).**
- Reservar (`AppointmentForm`): encabezado con flecha "Reservar una cita". Filas de 52 px "Servicio
  <nombre> Cambiar" y "Barbero <nombre> Cambiar" (cada "Cambiar" abre un `Sheet` con su
  `OptionList`); preseleccionados desde `?servicio=&barbero=` (los manda "Reservar una cita" de la
  portada con lo que el cliente ya eligió) o el primer servicio y "El primero libre". "DÍA": tira
  horizontal de casillas 52×58 (día abreviado arriba, número grande); días sin horas punteados y
  deshabilitados. "HORAS LIBRES · <DÍA N>": rejilla de 3 columnas de 52 px (esqueleto de 3 filas
  mientras llegan). Vacío por barbero: "<barbero> ya no tiene horas <hoy|el día>", "<Mañana|el día>
  tiene N libres, desde las <hora>." si se encuentra otro día en los 7 siguientes, botones "Ver el
  <día>" y "Probar con otro barbero" (abre el selector), y abajo "Mejor tomar turno en la fila".
  "Tu nombre", "Tu celular", privacidad en una línea, botón fijo "Confirmar · <día abreviado> <n>,
  <hora>" (sin hora elegida: "Elige una hora", deshabilitado). "Llega a tu hora: te esperamos hasta
  10 minutos." (REQ-051.1) va bajo la rejilla.
- Mi cita: encabezado con marca y nombre; "TU CITA", el día "Sábado 8 de noviembre" (28 px) y la hora
  "3:30" (56 px) con "p. m." más pequeño; estado (`StatusChip`) si no está confirmada; filas
  Barbero, Servicio (con precio a la derecha) y Dónde (dirección); "Llega a tu hora: te esperamos
  hasta 10 minutos." Barra fija: "Agregar al calendario" (principal, REQ-051.3) y "Cancelar la
  cita" como enlace rojo (abre la hoja de hoy). No se construye: "Ya llegué" (REQ-052.2).
- Tarjeta de regalo: tarjeta `brand` de 218 px con borde derecho `accent` de 4 px: "<NEGOCIO>" y
  "TARJETA DE REGALO" arriba, "Vale por" y el valor original en grande, "Para <nombre>" abajo a la
  izquierda y el código abajo a la derecha (en lugar de "Nº"). Debajo, filas Saldo ("$ saldo" y, si
  se usó una parte, "usó $ <valor − saldo>" en `muted`) y Vence; luego "Se usa al pagar en el local:
  dile al barbero el código de la tarjeta." y las condiciones. No se construye: "De parte de",
  "Mensaje" (REQ-056.3, no hay esos datos), "Compartir por WhatsApp", og:image.
- Privacidad: encabezado con flecha "Aviso de privacidad"; "Versión N · vigente desde <fecha>"
  (`published_at`); el texto del dueño con títulos en negrita cuando una línea termina en ":" o es
  una de las preguntas del tablero. No se construye: "Pedir que borren mis datos" (REQ-018.6).
- Hecho en T-175 (2026-11-09), desvíos aceptados: horas de los 8 días con `getAppointmentWeek`
  (la tira puntea los días sin horas y el vacío ofrece el próximo); con "El primero libre" el vacío
  dice "Ya no quedan horas <día>"; las horas ocupadas no se muestran tachadas (solo hay libres);
  sin "hoy van N antes que tú" en el vacío; Mi cita sin el texto de "Ya llegué"; `StatusChip` con
  `label` opcional; las líneas del aviso se muestran tal cual (sin quitar ":").

**Pantalla del televisor (T-176).** `ScreenBoard`, fondo `brand`, sin desplazamiento:
1. Arriba: marca 80×80 (blanco con texto `brand`), nombre (56 px), a la derecha "● N esperando"
   (punto `accent-on-brand`) y la hora (56 px, se mueve cada minuto).
2. Franja `called` de 196 px durante 30 s tras un llamado (REQ-013.4): "LLAMANDO A", número (120 px),
   nombre corto y "→ <barbero>". Sin llamado reciente, el espacio queda vacío (no salta lo de
   abajo). Con movimiento reducido, sin parpadeo.
3. Una columna por barbero (máx. 5): raya arriba (`accent-on-brand` si está llamando), "<BARBERO>"
   en mayúsculas, estado (Atendiendo, Llamando en `accent-on-brand`, En pausa en `warn-on-brand`,
   Libre en `ok-on-brand`; los colores del tablero, decisión de Henry del 2026-11-11), el número que atiende (72 px) o "—", y los siguientes como filas "Nombre P.
   <número>" o "Cita <hora>". Libre sin fila: "Nadie en su fila. Escanea y pasas ya."
4. "El primero libre": fila bajo las columnas con los siguientes sin barbero (REQ-013.1).
5. Abajo: QR 120×120 en blanco, "Escanea para tomar turno" y "y espera en tu casa. Te avisamos por
   WhatsApp."
- Migración `0071_screen_numbers.sql`: `get_screen_queue` agrega `displayNumber` al actual, a cada
  siguiente y a "el que esté libre", y `scheduledAt` cuando es cita llegada. pgTAP en
  `supabase/tests/0071_screen_numbers.sql`; siguen sin celulares (REQ-013.2).
- No se construye: "SILLA N" (sin sillas).

### 22.8 Dueño fiel al tablero (ADR-053, REQ-078.27…33)

Comparación del 2026-11-08 de `main` contra los tableros Dueno-*, en 1440 px y 390 px. "No se
construye" = el tablero lo muestra y la app no tiene el dato o la función.

**Marco del dueño (T-177).**
- Ancho: el layout del personal da al dueño `lg:max-w-6xl` en **todas** sus pantallas (también
  `/app/clientes`); se quitan los `data-wide` de cada página. `data-tablet` (768 px) se queda para
  "Hoy" y "Caja".
- Barra superior desde 1024 px: azul marino (`bg-brand`), 56 px, a todo el ancho y por encima del
  menú lateral: cuadro blanco con las iniciales del negocio, nombre en blanco negrita, a la derecha
  la fecha larga ("Domingo 8 de noviembre") en texto suave y el nombre del dueño con "▾" que abre
  un menú con "Salir". El menú lateral empieza debajo de la barra.
- En el celular, cada pantalla del dueño empieza con su cabecera azul de 56 px (título y, en "Hoy",
  la fecha corta y "● en vivo"); "Salir" pasa a "Más".
- Menú lateral: activo con raya izquierda de 3 px y fondo suave; a la derecha, el número de
  esperando en Fila y de citas de hoy en Citas (texto suave), e insignia roja `CountBadge` en
  Limpieza (limpiezas con falla o sin hacer) e Inventario (insumos bajo el mínimo). Los conteos
  salen de `loadOwnerAlerts` (ya cacheado por pedido), sin consultas nuevas.

**Hoy (T-178).**
- Escritorio, rejilla de 12 columnas en tres hileras: Fila en vivo (8) + Caja de hoy (4); Piden tu
  atención (8) + Citas de hoy (4) (si citas está apagado, alertas ocupa 12); Ingresos de la semana
  (6) + Para recordar (6).
- Título "Hoy" con "● en vivo · 3:52 p. m." (hora de la última relectura). Acciones: "Fila"
  (contorno, enlace; el tablero dice "Llamar al siguiente", pero el dueño llama desde la fila con
  "Llamar con"), "Cerrar caja" (contorno) y "Nueva venta" (principal).
- Fila en vivo: encabezado "Fila en vivo · N esperando · ~ M min promedio · Abrir la fila"; tabla
  Barbero · Ahora · Desde · En su fila. "Ahora": "Atiende a <n.º> · <nombre corto>" (punto azul),
  "Llamó a <n.º> · <nombre>" (fila con fondo rojo suave), "En pausa" (ámbar) o "Libre" (verde).
  No se construye: columna "Silla" (la app no tiene sillas).
- Caja de hoy: total en 44 px, "El <día> pasado, todo el día: $ …", y filas Efectivo, Nequi,
  Daviplata, "Transferencia y tarjeta" (sumadas) y "De eso, vitrina" en texto suave. Sale "N
  servicios terminados".
- Citas de hoy: hora · cliente · barbero y estado (Atendido verde, Llegó negrita, Pendiente suave).
- Para recordar: hasta 4 personas, rótulo CUMPLE (cumpleaños de esta semana) o NO VUELVE (más de N
  días) en versalitas suaves, nombre en negrita · "el sábado" / "hace 2 meses" y "Escribirle" (abre
  WhatsApp como en Recordar). "Ver todos" lleva a Recordar.
- Ingresos de la semana: "$ … hasta hoy"; barras de lunes a hoy con su cifra en miles encima; hoy
  en azul marino; los días que no han llegado, raya y "—".
- Celular (390): cabecera azul; "Piden tu atención" en bloque rojo suave arriba (si hay); Fila en
  vivo con el número de esperando en 48 px y filas "● <barbero> · <n.º> · N min · N en fila"; Caja
  con "Daviplata · transf. · tarjeta" sumados; Citas; Para recordar (1–2); dos botones fijos
  "Cerrar caja" y "Nueva venta" sobre el menú (sale "Fila", ya está en el menú).
- Tablet (768): dos columnas, alertas y fila a la izquierda, caja, citas y recordar a la derecha;
  los tres botones fijos abajo.

**Fila del dueño (T-179).**
- Escritorio: título "Fila · N esperando · N con "el primero libre"" y a la derecha "Ver pantalla
  del televisor" (contorno) y "Agregar cliente" (principal). Sale la hilera de chips de presentes:
  el estado va en el encabezado de cada carril ("Silla" no se construye: "<nombre>" y "N en fila";
  "en pausa" en ámbar). Carriles de igual ancho con `grid-template-columns: repeat(N, minmax(0, 1fr))`
  y `min-width: 0` (arregla "El primero libre" aplastado). Bloque fijo de 40 px bajo el
  encabezado: "Atiende A11 · Ana M. · 22 min", "Llamó a A14 · Juan P. · 1 min" (rojo suave),
  "Almuerzo · desde 3:18 p. m." (ámbar) o "Libre". Filas de 52 px: número en negrita, nombre, a la
  derecha "Cita 4:15" en recuadro o "nuevo" en ámbar, y "⋯" que abre las acciones que ya existen
  (Subir/Bajar, Llamar con, pasar a otro barbero, Cancelar turno…) en un menú flotante. "Cerrar fila
  por hoy" pasa a ese mismo lugar de acciones de la página (contorno), no fija abajo.
- Cobros pendientes: una fila "N cobros pendientes" sobre los carriles que abre la hoja con la
  lista y "Cobrar" (como el barbero, REQ-078.18).
- Celular: cabecera azul "Fila · N esperando"; pestañas Todos / <barbero> N; el llamado arriba en
  rojo suave; filas de 60 px con "⋯"; botón fijo "Llamar al siguiente de <barbero>" en la pestaña
  de un barbero y "Agregar cliente" en "Todos".
- No se construye: arrastrar para reordenar (siguen Subir/Bajar).

**Caja (T-179).**
- Junto al título: la fecha en un selector ("jue 6 nov. ▾", lleva a `/admin/caja/<fecha>`) y el
  enlace "Cierres anteriores". Franja: Total del día, Efectivo, Nequi, Daviplata, "Transf. y
  tarjeta", Vitrina.
- Ventas (escritorio): buscador "Buscar cliente o concepto", "Todos los barberos ▾", "Todos los
  medios ▾" y "N ventas · N anulada"; tabla con cabecera azul marino Hora · Concepto · Cliente ·
  Barbero · Medio · Valor y "Anular" en texto rojo en la fila; anulada tachada; la nueva por tiempo
  real en ámbar (REQ-078.12). Filtros y búsqueda en el navegador sobre las ventas ya cargadas;
  "Mostrando 10 de N · Ver más". Celular: la lista actual.
- Por barbero: tabla Barbero · Serv. · Comisión con fila Total y la nota de comisión de productos.

**Semana (T-180).** Flechas, "Lun 3 – dom 9 de noviembre"; franja Ingresos (`sold`), Servicios,
Comisiones (suma de `barbers[].commission` + comisión de productos), Queda al negocio (Ingresos −
Comisiones); tabla Barbero · % · Servicios · Comisión serv. · Productos · Compras suyas (negativo) ·
A pagar. Debajo, la ocupación que ya existe y los turnos perdidos. Celular: cifra de ingresos en
grande y "A PAGAR" por barbero. No se construye: "Marcar pagado", "Descargar PDF".

**Citas (T-180).** Encabezado "‹ Sábado 8 de noviembre › Hoy · N citas"; rejilla hora × barbero
con bloques de borde izquierdo azul (verde si llegó) y "No trabaja" en gris; Ajustes al final.

**Clientes, Fidelidad, Recordar, Membresías, Tarjetas de regalo (T-180).**
- Clientes (escritorio): buscador, "Todos ▾", "Barbero: todos ▾", "N clientes"; tabla Nombre ·
  Celular (`maskPhone`) · Última vez (ámbar si pasa de N días) · Barbero habitual · Cortes ·
  Fidelidad (X/10) · Membresía (insignia). Si Fidelidad o Membresía no vienen en
  `search_customers`, la tarea lo anota y propone la lectura antes de construirla.
- Fidelidad y Recordar lado a lado; Recordar como tabla Cliente · Por qué · WhatsApp (enlace verde)
  o "Escrito ayer".
- Membresías y Tarjetas de regalo lado a lado, cada una como tabla (Familia · Usó · Cuota con
  insignia; N.º · Para · Valor · Saldo). "Editar plan" abre el formulario del plan en una hoja.

**Local y configuración (T-181).**
- Limpieza: pestañas Por revisar · N / Fallas por barbero / Tareas periódicas / Historial y
  "Descargar PDF" (ya existe); filas con miniatura 64 px, "<barbero> · apertura", insignia
  "Falla", hora y "N de 5"; acciones "Ver foto", "Marcar falla", "Aprobar". No se construye:
  "Hablar con <barbero>".
- Productos: filtros por categoría, "Comisión de productos: N % · Cambiar" y "Nuevo producto" en
  una hilera; rejilla de 5 columnas en escritorio con foto arriba, nombre, precio y "categoría ·
  existencias" cuando la vitrina las tiene.
- Inventario: pestañas Catálogo / Conteo / Orden de compra / Costo por servicio; buscador,
  categoría, "Hacer conteo" y "Nuevo insumo"; tabla Insumo · Unidad · En bodega · En estaciones ·
  Mínimo · Costo · Estado ("Pedir" ámbar, "Consumo raro" rojo).
- Barberos y Servicios: tablas a todo el ancho con cabecera azul marino; Servicios con interruptor
  "Visible al público" que hace lo mismo que "Activar/Desactivar".
- Horario y QR lado a lado; Horario: día, "Abre" y "Cierra" con un selector propio en español
  ("9:00 a. m.", cada 15 min) en vez de `input type=time`, interruptor "Abierto"; "Cerrado" en
  texto suave cuando está apagado.
- Mensajes, Negocio y Privacidad en tarjetas lado a lado (2 columnas desde 1024 px). No se
  construye: logo del negocio, estado de plantillas de Meta, tabla de solicitudes de privacidad.

## 23. Hito 17 — Modo esencial y un solo negocio (REQ-079, REQ-080, ADR-055)

> Aprobado por Henry (2026-11-12, ADR-055). Sin migraciones.

### 23.1 Lista de módulos (REQ-079.1, REQ-079.7, REQ-079.8)
- `src/lib/domain/modules.ts`, lógica pura:
  - `type ModuleId` = `today | queue | cash | week | customers | loyalty | products | inventory |
    barbers | services | hours | qr | business | privacy | appointments | memberships | giftCards |
    remind | cleaning | messages | myNumbers | station | photos | signup`.
  - `ESSENTIAL: ReadonlySet<ModuleId>` con los encendidos de REQ-079.1 (`signup` apagado).
  - `enabledModules(env = process.env.TURNOS_MODULES)`: `"todos"` → todos; cualquier otro valor o
    vacío → `ESSENTIAL`.
  - `isModuleEnabled(id, env?)`, `isEssentialMode(env?)`.
  - `moduleForPath(pathname): ModuleId | null`: tabla de prefijos (`/admin/citas` → `appointments`,
    `/admin/membresias` → `memberships`, `/admin/regalos` → `giftCards`, `/admin/recordar` →
    `remind`, `/admin/limpieza` y `/app/limpieza` → `cleaning`, `/admin/mensajes` → `messages`,
    `/app/mis-fotos` → `photos`, `/crear-negocio` → `signup`; las públicas `/<slug>/cita` y
    `/c/<token>` → `appointments`, `/regalo/<token>` → `giftCards`). Las rutas encendidas también
    están en la tabla, para que la prueba recorra todas las `page.tsx`.
- La variable se lee solo en el servidor. Los componentes cliente reciben la lista ya filtrada por
  props; no hay `NEXT_PUBLIC_*`.

### 23.2 Menús (REQ-079.2, REQ-079.3)
- `admin-nav.ts`: cada `AdminLink` gana `module: ModuleId`. `adminGroups(enabled)` y
  `adminTabs(enabled)` devuelven los grupos y la barra filtrados; un grupo vacío no sale.
  `ADMIN_GROUPS` y `ADMIN_TABS` quedan como la lista completa (fuente única).
- `barber-nav.ts`: igual, `barberTabs(enabled)` y `barberMore(enabled)`. En modo esencial "Mi
  estación" sube a la barra (ocupa el lugar de "Limpieza") y "Más" no se pinta si queda vacío.
- `admin/layout.tsx` y el layout del barbero calculan `enabledModules()` y pasan los enlaces a
  `AdminNav` y `BarberNav`. `navAlertCounts` y `navQueueCounts` no cuentan lo apagado.
- REQ-079.9 (ADR-057): "Horario" y "QR" son un solo `AdminLink` ("Horario y QR", `/admin/horario`,
  módulo `hours`) con `also: ["/admin/qr"]`; `isActiveLink` también lo marca en `/admin/qr`. El
  menú del dueño queda con 19 destinos (13 en modo esencial). Las dos rutas y `moduleForPath` no
  cambian.

### 23.3 "Hoy" (REQ-079.4)
- `admin/(hoy)/page.tsx` no monta `TodayAppointments` ni `TodayRemind` si su módulo está apagado.
  Rejilla en ≥ 1024 px sin esos bloques: fila (8) y alertas (4) arriba; caja (6) y semana (6) abajo.
- `TodayShortcuts` recibe los módulos y no pinta atajos apagados. `load-owner-alerts.ts` no carga
  alertas de `cleaning` ni de `memberships` si están apagados (inventario sí).

### 23.4 Rutas apagadas (REQ-079.5, REQ-079.6)
- Personal: `src/proxy.ts` ya corre en `/app/*`, `/admin/*`, `/entrar` y `/crear-negocio`. Si
  `moduleForPath` da un módulo apagado, redirige: `/admin/*` → `/admin`, `/app/*` → `/app/fila`,
  `/crear-negocio` → `/entrar`. Un solo lugar; ninguna `page.tsx` cambia.
- Públicas: `/[slug]/cita`, `/c/[token]` y `/regalo/[token]` hacen `redirect` a `/<slug>` (o a `/`
  si no hay slug) al inicio de la página cuando su módulo está apagado. `getAppointmentsConfig`
  (`actions/appointments.ts`) devuelve `enabled: false` con el módulo apagado, así la portada y "Mi
  turno" no ofrecen cita aunque el negocio la tenga encendida.
- Las server actions de los módulos apagados no cambian: siguen con su control de rol y RLS. Quedan
  sin pantalla que las llame.

- Corrección (revisión del Hito 17, 2026-11-12): (1) `/app/*` apagado va a `/app`, que reparte
  por rol (dueño → "Hoy", barbero → "Mi fila"), no a `/app/fila`, para cumplir REQ-079.5 con el
  dueño. (2) La oferta de cita se apaga en `getAppointmentInfo` (`actions/public-appointments.ts`);
  `getAppointmentsConfig` no existe. `bookAppointment` también rechaza con el módulo apagado. (3)
  Las redirecciones del proxy copian las cookies que `getUser()` renovó. (4) Las pantallas
  encendidas no muestran nada de módulos apagados: Recordar en Fidelidad, Limpieza en las dos
  filas, fotos de cortes en Barberos. (5) `/` es `force-dynamic`, para leer el modo al servir.

### 23.5 Un solo negocio (REQ-080.1, REQ-080.2)
- `HOME_SLUG = "gamma-club"` en `modules.ts`. `src/app/page.tsx`: en modo esencial,
  `redirect("/gamma-club")`; con `TURNOS_MODULES=todos`, la portada de hoy.
- `LoginForm` recibe `canSignup` y no pinta el enlace a `/crear-negocio`. `(staff)/layout.tsx`: una
  cuenta sin negocio va a `/entrar` con el mensaje "Tu cuenta no tiene un negocio." en vez de a
  `/crear-negocio`.

### 23.6 Borrar un negocio (REQ-080.3, REQ-080.4)
- `scripts/delete-business.sql`, para `psql` con `-v slug=...` y `-v confirm=...`:
  1. Cuenta filas por tabla con `business_id` del negocio y las imprime.
  2. Si `confirm` no es igual al `slug`, termina ahí (simulación).
  3. En una transacción: guarda los `user_id` de `memberships` del negocio; `delete from businesses
     where slug = :slug` (las 38 tablas hijas tienen `on delete cascade`); borra de `auth.users` las
     cuentas guardadas que no queden con membresía en otro negocio.
  4. Lista los archivos de los buckets `media` y `cleaning` bajo la carpeta del negocio; esos se
     borran desde el panel de Storage (SQL no borra los objetos del disco).
- Riesgo a verificar en T-190: disparadores de inmutabilidad (`sale_items_immutable`, cierres de
  caja) son `before update`; se confirma con pgTAP que no frenan el borrado en cascada.
- Corrección (T-190, 2026-11-12): no todas las tablas hijas tienen `on delete cascade`.
  `inventory_usage`, `stock_count_lines`, `stock_counts` y `stock_movements` usan `no action`, y
  `stock_movements_guard` es `before delete`. El script lee las tablas con `business_id` del
  catálogo, apaga los disparadores de usuario de esas tablas solo dentro de la transacción, borra
  primero las tablas sin cascada y luego `businesses`; verifica 0 filas y vuelve a encender los
  disparadores. Las cuentas se conservan si son barbero o tienen membresía en otro negocio. Sin
  migraciones.
- Prueba: `supabase/tests/delete_business.sql` crea dos negocios con ventas, cierres, clientes y
  fotos, borra uno y verifica 0 filas del borrado y todas las del otro.

### 23.7 Pruebas y matriz
- Unitarias (`tests/unit/modules.test.ts`, `admin-nav.test.ts`, `barber-nav.test.ts`,
  `proxy.test.ts`): REQ-079.1…8 y REQ-080.1…2 sobre funciones puras. Una prueba recorre todas las
  `page.tsx` de `src/app` y falla si alguna ruta no está en la tabla de `moduleForPath`.
- `playwright.config.ts` y el job de E2E agregan `TURNOS_MODULES: "todos"`; Lighthouse también.
- `scripts/traceability.ts`: `HITOS["17"] = [[79, 80]]`.

### 23.8 Barbero con celular de otro país (REQ-081, ADR-058)
- Dominio (`src/lib/domain/phone.ts`): `normalizeBarberPhone(input, country)` con `country` =
  `"co"` (usa `normalizePhoneCO`) u `"other"`: quita espacios, guiones y paréntesis; exige `+` y de 8
  a 15 dígitos (`^\+[1-9]\d{7,14}$`); si empieza por `+57`, delega en `normalizePhoneCO`.
  `isColombianPhone(e164)` decide cómo mostrarlo. `maskPhone` de un número extranjero muestra el
  `+`, los dos primeros dígitos y los 4 últimos: `+54 *** 6789` (no se adivina el largo del
  indicativo).
- UI: `PhoneField` gana la prop `country` (`"co"` por defecto, con `+57` fijo y grupos como hoy;
  `"other"` sin prefijo, `autoComplete="tel"`, placeholder `+54 9 11 2345 6789`, sin reformatear al
  escribir). Formulario del barbero (crear y editar): selector "País del celular" con "Colombia
  (+57)" y "Otro país" (`name="phone_country"`). Ingreso: botón de texto "Mi celular no es de
  Colombia" que cambia el campo a `"other"` y manda `phone_country=other`; "Mi celular es de
  Colombia" lo devuelve.
- Acciones: `createBarber`, `updateBarber` y `signInBarber` usan `normalizeBarberPhone` con
  `phone_country`; sin el campo, `"co"` (formularios viejos en caché siguen funcionando). La
  invitación (`acceptInvitation`) no cambia: `barberEmailFromPhone` ya quita el `+` de cualquier
  E.164.
- Base: migración `0073_barber_foreign_phone.sql` cambia el `check` de `barbers.phone_e164` a
  `phone_e164 ~ '^\+573\d{9}$' or phone_e164 ~ '^\+57 3\d{9}$' or (phone_e164 ~ '^\+[1-9]\d{7,14}$'
  and phone_e164 !~ '^\+57')`. Las tablas de clientes no cambian (REQ-081.6).
- Pruebas: unitarias de `normalizeBarberPhone` y `maskPhone` (REQ-081.2, REQ-081.5); pgTAP de la
  regla (REQ-081.2: acepta `+5491123456789`, rechaza `+57123`, `5491123456789` y `+54abc`);
  integración o E2E: crear barbero con "Otro país", aceptar la invitación y entrar con "Mi celular
  no es de Colombia" (REQ-081.1, .3, .4); unitaria de que las acciones de clientes siguen usando
  `normalizePhoneCO` (REQ-081.6). `HITOS["17"] = [[79, 81]]`.

## 24. Hito 18 — Cobro y pantallas sin módulos apagados (REQ-082, REQ-083, ADR-060)

### 24.1 Regla
- El servidor decide con `isModuleEnabled` (design §23.1) y le pasa a la pantalla banderas simples;
  los componentes de cliente no leen `process.env`. Nada se borra: con `TURNOS_MODULES=todos` todo
  vuelve (REQ-082.5, REQ-083.5).

### 24.2 Cobro (REQ-082.1…082.3)
- `getCheckout` (`src/lib/actions/cash.ts`) devuelve `features: { giftCards, memberships }`. Con
  `memberships` apagado no llama `membership_status` y devuelve `membership: null` y
  `membershipServiceIds: []`; igual `findCheckoutCustomer`.
- `CheckoutSheet`: la fila "Tarjeta de regalo" de "Pago con" solo con `features.giftCards`; lo de
  membresía ya depende de `membership`, que llega nulo.
- `registerSale`: si llega `giftCard` con `giftCards` apagado, o alguna línea con `membership` con
  `memberships` apagado, devuelve `{ error: "Esta opción no está disponible." }` sin llamar a
  `register_sale`. `lookupGiftCard` responde lo mismo con el módulo apagado.

### 24.3 Caja y semana (REQ-082.4)
- `CashDay` y `WeekSummary` reciben `features` desde su página y pintan `GiftCardTotals` y
  `MembershipTotals` solo con el módulo encendido. Los totales de la base no cambian.

### 24.4 Fila, turno y clientes (REQ-083)
- `getPublicBusiness`: con `photos` apagado devuelve `photoCounts: {}`; `JoinForm` ya esconde "Ver
  cortes" sin conteo, y `getBarberPhotos` devuelve `[]` con el módulo apagado.
- `fetchMemberIds` (`src/lib/actions/queue.ts`) devuelve un conjunto vacío sin llamar
  `membership_member_ids` con `memberships` apagado; la línea de membresía de "Mi turno"
  (`public-queue.ts`) llega nula.
- Clientes: `OwnerCustomerTable`, `CustomerSearch` y `BarberCustomerDetail` reciben
  `showMembership` desde su página; sin él, no pintan columna, marca ni fila.
- Cortesía y cumpleaños: sin cambios (REQ-083.4).

### 24.5 Pruebas
- Unitarias con `vi.stubEnv("TURNOS_MODULES", "")` y con `"todos"`: `getCheckout`, `registerSale`,
  `lookupGiftCard`, `fetchMemberIds`, `getPublicBusiness` (con dobles del cliente de Supabase), y
  `renderToStaticMarkup` de `CheckoutSheet` (sin "Tarjeta de regalo"), `CashDay`/`WeekSummary`,
  `OwnerCustomerTable` y `BarberCustomerDetail` (sin "Membresía"), y de `JoinForm` (cortesía y
  cumpleaños siguen, REQ-083.4).
- Las E2E existentes de tarjetas y membresías siguen con `TURNOS_MODULES=todos` (REQ-082.5,
  REQ-083.5). `HITOS["18"] = [[82, 83]]`.

## 25. Hito 19 — Citas en modo esencial (REQ-084, ADR-062)

- `ESSENTIAL` en `src/lib/domain/modules.ts` suma `"appointments"`. Nada más cambia en código de la
  app: el menú, "Hoy", la portada y las rutas ya leen la lista (design §23).
- Pruebas que cuentan destinos del dueño (13 → 14) y las de REQ-079.6 sobre `/[slug]/cita` se
  ajustan: con Citas encendido, `/[slug]/cita` abre la reserva; `/c/[token]` muestra "Mi cita".
- Henry, en producción: "Citas" → "Recibir citas", barberos que las aceptan y probar una reserva.

## 26. Hito 20 — Cliente con fotos y paso a paso (REQ-085…090, ADR-063)

### 26.1 Datos y almacenamiento (migración 0074)
- Columnas `barbers.photo_path`, `services.photo_path`, `businesses.logo_path`,
  `businesses.cover_path` (`text null`), con un `check` que exige que la ruta sea del mismo negocio
  (y del mismo barbero).
- **Desvío del 2026-11-14 (T-220):** en vez de un bucket nuevo `brand` se reutiliza el bucket
  público `media` de 0033, que ya sirve las fotos de productos y cortes y ya se escribe con la sesión
  del dueño o del barbero según la ruta (`media_can_write`). Se amplía `media_can_write` con
  `<negocio>/services/<uuid>.webp` y `<negocio>/brand/<uuid>.webp` (solo el dueño); la foto del
  barbero usa la ruta que ya existía, `<negocio>/barbers/<barbero>/<uuid>.webp` (dueño o ese barbero).
  Cada subida tiene un `<uuid>` nuevo, así que la caché nunca sirve la vieja.
- `get_public_business` devuelve `logoPath`, `coverPath`, `photoPath` por servicio y `barberPhotos`
  (`{ <barbero>: <ruta> }`); `get_ticket_by_token`, `assignedBarberPhoto` y `preferredBarberPhoto`;
  `public_appointment_info`, `photoPath` por barbero. La URL se arma con `mediaUrl`
  (`src/lib/media/paths.ts`).
- **Agregado del 2026-11-14 (T-226, aprobado por Henry):** REQ-085.5 pide la foto en "Mi cita" y
  `get_appointment_by_token` no la devolvía. La migración `0075_appointment_barber_photo.sql`
  redefine esa función con `barberPhoto` (la ruta en `media` del barbero de la cita, o null). Sale
  a producción junto con 0074.
- Guardar la ruta lo cuidan las políticas de siempre: el dueño escribe barberos, servicios y negocio;
  el barbero solo su fila (`barbers_restrict_self_update` no bloquea `photo_path`). No hacen falta
  funciones nuevas.

### 26.2 Subida
- Como las fotos de productos (`ItemForms`): en el celular, `resizePhoto` reduce la foto (ahora con
  recorte cuadrado o 3:2 y el tamaño de REQ-085.3/086.1/087.1), se sube a `media` con la sesión del
  usuario, se guarda la ruta en la tabla y se borra el archivo anterior.
- Componente `ImagePicker` (vista previa, "Cambiar foto", "Quitar") reutilizado en Barberos,
  Servicios, Negocio y en "Mi foto" del barbero (en "Mis números", arriba).

### 26.3 Pantallas del cliente
- `Avatar` (foto o iniciales), `BarberCard`, `ServiceCard`, `StepHeader` ("Paso N de M", "Atrás",
  barra de avance) en `src/components/public/`.
- `JoinFlow` reemplaza a `JoinForm` en la presentación; reusa su estado, `joinQueue`, preferencias
  guardadas y errores. El paso sale de `useSearchParams` (`?paso=`); cambiar de paso usa
  `router.push` con `scroll: true`.
- `BookFlow` hace lo mismo con la reserva (`/[slug]/cita`), reusando la tira de días y horas.
- Portada: `PublicHero` (portada, logo, nombre y estado), `LiveBlock` con `Avatar`, y los dos botones.
- Imágenes con `next/image` y `remotePatterns` para el dominio de Storage; `priority` solo para la
  portada; el resto `loading="lazy"`.

### 26.4 Pruebas
- Unitarias: validación de archivo, permisos de subida (dueño, barbero propio, barbero ajeno),
  `Avatar` sin foto, pasos y `?paso=`, filtros de barberos por servicio y en pausa.
- pgTAP: `set_barber_photo` y compañía (permisos y ruta anterior).
- Integración: subir y quitar contra el Postgres local con un doble de Storage.
- E2E móvil: tomar turno en 3 pasos y reservar en 4, "atrás" del celular, cliente que vuelve.
- Lighthouse móvil de la portada ≥ 80 (REQ-090.1).

## 27. Hito 21 — Marca Gamma Club en la app (REQ-091, ADR-065)

> **APROBADO** (Henry, 2026-11-15, ADR-065). Fuente: manual de marca v1.0 de Henry
> (https://claude.ai/artifact/PJE1WJHQXCm3xhpUAm1Dha), resumido en `docs/marca/README.md` con los
> SVG en `docs/marca/logos/`. Sin migraciones ni cambios de flujo.

### 27.1 Tokens nuevos (`src/app/globals.css`) (REQ-091.1…091.3)
Solo cambian estos valores de §22.1; los demás tokens (y las esquinas, sombras y movimiento)
quedan igual. Contrastes calculados con la fórmula de `design-tokens.test.ts`.

| Token | Antes | Ahora | Uso | Contraste |
|---|---|---|---|---|
| `surface` | #F5F7FA | **#F3F0EA** (Crema) | fondo de página | — |
| `ink` | #14213A | **#14254A** (Navy Gamma) | texto principal | 13,25 sobre `surface` · 15,07 sobre `card` |
| `muted` | #4A5872 | **#4A4F5C** (Gris grafito) | texto secundario | 7,20 sobre `surface` · 8,19 sobre `card` |
| `line` | #DCE2EA | **#D6D1C7** | divisores | decorativo |
| `line-strong` | #8593A8 | **#857F73** | borde de campos | 3,98 sobre `card` · 3,50 sobre `surface` |
| `brand` | #0E1E3D | **#14254A** (Navy Gamma) | acción principal, cabecera | 15,07 con `brand-ink` |
| `brand-soft` | #E8ECF4 | **#E6E9F0** | opción elegida, destino activo | `ink` encima: 12,40 |
| `accent` / `called` | #C21E2F | **#E02B3B** (Rojo Gamma) | **solo** atención ahora, siempre relleno | 4,59 con blanco |
| `accent-on-brand` | #FF5A68 | #FF5A68 (igual) | "Llamando" en el televisor y punto en vivo sobre navy | 4,96 sobre el navy nuevo |
| `accent-mark` (nuevo) | — | **#F0394A** | tornillo del logo sobre navy | 3,87 (no es texto) |
| `skeleton` | #E3E8EF | **#E8E3D9** | esqueletos | — |
| `link` (nuevo) | — | **#2D55D6** (Azul Gamma) | anillo de foco y enlaces de texto | 6,21 sobre `card` · 5,46 sobre `surface` |

- Se quedan: `danger` #A8182A (6,53 sobre crema), `ok`, `warn`, `warn-on-brand` (9,25 sobre el navy
  nuevo), `ok-on-brand` (8,39), `accent-soft`, `flash`.
- **Desvío del 2026-11-15 (T-241):** la spec ponía `accent-on-brand` en #F0394A, pero el televisor
  lo usa como texto ("Llamando") y #F0394A da 3,87:1 sobre navy. Se queda #FF5A68 (4,96:1) y el
  rojo del manual sobre navy va en el token nuevo `accent-mark`, solo para el tornillo del logo.
- `accent` nunca como color de texto: sobre crema da 4,03 (REQ-091.2). `pnpm lint:design` se amplía
  para rechazar `text-accent` y `text-called`.
- `PWA_THEME_COLOR` = `#14254A` y `PWA_BACKGROUND_COLOR` = `#F3F0EA` (`src/lib/pwa.ts`); la prueba de
  tokens ya los compara con `brand` y `surface`.

### 27.2 Letra (REQ-091.4, REQ-091.5)
- `next/font/google` con `Montserrat`, pesos 400/600/700, `subsets: ["latin"]`, `display: "swap"`,
  `adjustFontFallback` (por defecto) y `variable: "--font-sans"` en `<html>` (`src/app/layout.tsx`).
  Next la descarga al compilar y la sirve desde el propio dominio: el celular no habla con Google.
- `--font-sans` pasa a `var(--font-montserrat), system-ui, …`. Tamaños de §22.1 iguales.
- Montserrat es más ancha que `system-ui`: revisar en 360 px los botones largos ("Terminar y
  cobrar", "Confirmar turno", "Llamar a …") y los encabezados del televisor; si algo no cabe, se
  baja `letter-spacing` o el tamaño de ese caso puntual, nunca el texto base (≥ 16 px).
- Nombre `GAMMA CLUB`: 600, mayúsculas, `letter-spacing: 0.3em`. Subtítulos de marca: 400 en
  mayúsculas espaciadas. Precios y etiquetas: 700.

### 27.3 Logo y nombre (REQ-091.6…091.9)
- Componente `GammaMark` (`src/components/brand/GammaMark.tsx`): SVG en el código con las cuatro
  piezas del símbolo (`docs/marca/logos/simbolo-*.svg`) y la prop `variant`
  (`positivo` | `negativo` | `simplificado`). Debajo de 40 px usa la versión simplificada. Con
  `role="img"` y `aria-label="Gamma Club"`; si va junto al texto `GAMMA CLUB`, `aria-hidden`.
- `AuthCard`: el texto "TurnOS" se reemplaza por `GammaMark` positivo (72 px) y `GAMMA CLUB`.
- `PublicHero` sin `logoPath`: `GammaMark` negativo sobre `brand` con el nombre del negocio en
  mayúsculas espaciadas. Con `logoPath`, igual que hoy.
- Textos: `layout.tsx` (`default`/`template`/`applicationName`/`appleWebApp.title` →
  "Gamma Club"), `manifest.ts` (nombre de la app del personal), invitación
  ("<negocio> te invitó a su app. Elige un PIN…"), WhatsApp de `BarberForms`
  ("Te invito a la app de <negocio>…"). `src/app/page.tsx` (`/` con `TURNOS_MODULES=todos`) sigue
  diciendo TurnOS: es la página del producto y solo se ve en CI.
- Pie "Fila con TurnOS" de `JoinForm`: se quita (PA-H21-3).
- **Agregado del 2026-11-15 (T-243):** `PublicHeader`, el encabezado de "Mi turno" y el televisor
  también cambian las iniciales del negocio (`businessMark`) por `GammaMark` negativo.

### 27.4 Íconos (REQ-091.8)
- Script `scripts/brand-icons.ts` (una vez, con `sharp`, que ya trae Next) que genera desde
  `docs/marca/logos/icono-cuadro-navy.svg`: `public/icons/icon-192.png`, `icon-512.png`,
  `apple-touch-icon.png` (180), `src/app/favicon.ico` (32 y 16, versión simplificada) e
  `icon-512-maskable.png` (fondo navy a sangre, símbolo dentro del 80 % central, sin esquinas
  redondeadas porque las pone el sistema). También `docs/marca/logos/logo-negocio-256.png` para que
  Henry lo suba en "Negocio" (PA-H21-4). Los PNG se guardan en el repo; el script no corre en el
  build.

### 27.5 Pruebas
- Unitarias: `design-tokens.test.ts` con la tabla de §27.1 (pares y mínimos, incluido `link`);
  `GammaMark` (variantes, `aria-label`, simplificado bajo 40 px); `AuthCard` muestra "GAMMA CLUB" y
  no "TurnOS"; metadatos y manifest dicen "Gamma Club"; `PublicHero` sin logo muestra el símbolo.
- `pnpm lint:design` rechaza `text-accent`/`text-called`.
- E2E móvil (360 y 390 px) y escritorio (1280): sin desplazamiento horizontal en portada, tomar
  turno, Mi turno, Entrar, Mi fila, Hoy, Caja y televisor; los botones largos sin cortar palabras.
- Lighthouse móvil de la portada en CI: rendimiento ≥ 80, accesibilidad ≥ 90, CLS ≤ 0,1.
- Revisión visual: capturas de portada, tomar turno, Entrar, Mi fila, Hoy y televisor en
  `docs/diseno/capturas/hito-21/` para que Henry las compare con el manual.

## 28. Hito 22 — Harness de los agentes (REQ-092…095, ADR-066)

> Aprobada (ADR-066, 2026-11-15). Sin migraciones ni cambios a la app.

### 28.1 Archivos

```
.claude/settings.json          permisos (los de hoy) + "hooks"
.claude/hooks/lib.mjs          funciones puras: classifyBash, checkCommitMessage, classifyEdit,
                               classifyMcp, gateScope… (sin dependencias, Node 22)
.claude/hooks/guard-bash.mjs   PreToolUse "Bash"
.claude/hooks/guard-edit.mjs   PreToolUse "Edit|Write|MultiEdit|NotebookEdit"
.claude/hooks/guard-mcp.mjs    PreToolUse "mcp__.*"
.claude/hooks/format.mjs       PostToolUse "Edit|Write|MultiEdit": prettier del archivo
.claude/hooks/session.mjs      SessionStart: contexto
.claude/hooks/gate.mjs         Stop: puerta de calidad
.claude/agents/{revisor-spec,escritor-pruebas,revisor-sql,revisor-textos}.md
.claude/skills/{tarea,cerrar-hito,nuevo-req}/SKILL.md
scripts/next-ids.ts            pnpm next-ids
```

### 28.2 Contrato de los hooks
Cada script lee el JSON del evento por stdin, llama una función pura de `lib.mjs` y responde:
- bloquear (REQ-092.1…5, .7): `{"hookSpecificOutput":{"hookEventName":"PreToolUse",
  "permissionDecision":"deny","permissionDecisionReason":"<regla> · <qué hacer>"}}`.
- producción (REQ-092.6): `permissionDecision: "ask"` con el motivo; Henry decide.
- `classifyBash` parte el comando por `&&`, `||`, `;` y `|` y revisa cada parte; el mensaje de
  commit sale de `-m`/`-F`/heredoc. Ante la duda (no se puede leer el mensaje) pide confirmación,
  no bloquea.
- Producción en MCP: herramienta de Supabase que escribe y `project_id` igual al de producción
  (constante en `lib.mjs`, el id público que ya está en `CLAUDE.md`), o sin `project_id`.
- Migración ya en `main`: `git cat-file -e origin/main:<ruta>`; un archivo nuevo pasa.
- Un error dentro del hook no bloquea (sale 0 y avisa por stderr): el harness no debe dejar a un
  agente sin poder trabajar por un bug propio.

### 28.3 Puerta de calidad (Stop)
1. Si `stop_hook_active` es verdadero o `TURNOS_GATE=off` → deja terminar (REQ-093.3, .4).
2. `git status --porcelain`: si no hay cambios en `src/ tests/ scripts/ supabase/` → deja
   terminar (REQ-093.2).
3. En paralelo: `pnpm typecheck`, `pnpm lint:texts`, `pnpm lint:design`,
   `pnpm vitest related --run --project unit <archivos cambiados>`; tope de 120 s.
4. Si algo falla → `{"decision":"block","reason":"<comando>: <últimas 40 líneas>"}`.
   pgTAP, integración y E2E quedan para el CI (necesitan base de datos).

### 28.4 SessionStart
Inyecta: rama y si está atrasada contra `origin/main`; aviso si es `main`; cambios sin commit;
la primera tarea `[ ]` del último hito de `tasks.md`; recordatorio de `pnpm next-ids` antes de
numerar. Máximo ~15 líneas.

### 28.5 Pruebas
- Unitarias (`tests/unit/harness-guards.test.ts`, `harness-gate.test.ts`): tabla de comandos y
  mensajes → decisión, con el CA en el nombre.
- `tests/unit/harness-agents.test.ts`: frontmatter de cada subagente y skill (REQ-094.5).
- `tests/unit/next-ids.test.ts`: con listas de títulos de varias ramas, el siguiente libre.
- Manual (T-256): Henry abre una sesión y prueba un commit sin prefijo y un `vercel --prod`.

## 29. Hito 23 — Descripción de los servicios y del negocio (REQ-096, REQ-097, ADR-070)

### 29.1 Datos (migración `0076_descriptions.sql`)
- `alter table services add column description text null` con
  `constraint services_description_len check (description is null or
  (char_length(btrim(description)) between 1 and 140 and char_length(description) <= 140))`:
  ni vacía ni solo espacios (revisión de `revisor-sql`). Sin valor por defecto: los servicios que ya existen quedan sin descripción.
- `alter table businesses add column description text null` con
  `constraint businesses_description_len check (…)` con la misma forma y 200 (REQ-097).
- RLS sin cambios: las políticas de `services` y `businesses` (el dueño escribe los de su
  negocio, el personal lee) ya cubren las columnas; `anon` sigue sin acceso directo (ADR-009).
- `get_public_business(p_slug)` se redefine copiando la versión de 0074 y agregando
  `'description', z.description` en el negocio y `'description', s.description` en cada
  servicio, con `create or replace`: conserva
  `security definer`, `search_path` y los permisos de 0008 (sin `public`/`anon`, solo
  `service_role`); la prueba pgTAP lo verifica. Es la función que
  alimenta `?paso=servicio` en `JoinFlow` y en `BookFlow`; `public_appointment_info` no cambia.

### 29.2 Validación y guardado
- Lógica pura en `src/lib/domain/description.ts`:
  `normalizeDescription(raw: string, max: number): { ok: true; value: string | null } | { ok:
  false; error: string }`. Pasos: `trim`, `replace(/\s+/g, " ")`, vacía → `null`, más de `max` →
  "La descripción puede tener hasta <max> letras." Constantes `SERVICE_DESCRIPTION_MAX = 140` y
  `BUSINESS_DESCRIPTION_MAX = 200`, compartidas con los formularios.
- `upsertService` (`src/lib/actions/admin.ts`) valida `description` con `normalizeDescription`
  aparte de `serviceSchema` (que comparte `addInitialServices`, sin descripción) y la guarda en la
  misma fila (insert o update); si el formulario no trae el campo, no la toca. El error sale en
  `state.error`, debajo de los campos del formulario como los demás del servicio: ese es el
  "junto al campo" de REQ-096.3 y REQ-097.2 (precisión de T-261).
- `businessSettingsSchema` suma `description` igual (máx. 200); `updateBusiness` la guarda. Como
  hoy esa acción responde "Revisa los datos del negocio." ante cualquier error, para la
  descripción se devuelve el mensaje propio de REQ-097.2.

### 29.3 Tipos y pantallas
- `PublicBusiness` (`src/lib/queue/public-queue.ts`) suma `description?: string | null` y
  `services[]` también (falta en datos viejos = sin descripción).
- `BusinessForm` (`SettingsForms.tsx`) suma el `<textarea name="description" rows={3}
  maxLength={200}>` con la etiqueta, la ayuda y el contador de REQ-097.1; `admin/negocio/page.tsx`
  agrega `description` al `select`.
- `PublicHero` recibe `description?: string | null` y, si viene y no es `compact`, la pinta en
  `<p data-testid="business-description" className="text-muted text-sm break-words">` debajo del
  nombre y el estado (REQ-097.3/.4). Se la pasa `JoinFlow` (`JoinForm.tsx`), que es quien pinta
  `PublicHero` en la portada y la deja compacta durante los pasos (precisión de T-263).
- `ServiceRow` (`ItemForms.tsx`) suma `description?: string | null`; `admin/servicios/page.tsx`
  la agrega al `select`.
- `ServiceForm`: `<textarea name="description" rows={3} maxLength={140}>` con la etiqueta
  "Descripción", la ayuda de REQ-096.1 y el contador "N/140" (`aria-live="polite"`), debajo de la
  fila nombre-minutos-precio. El `maxLength` del navegador es una ayuda; la regla la pone el
  servidor (§29.2) y la base de datos (§29.1).
- `ServiceCard` (`src/components/public/JoinSteps.tsx`) recibe `description?: string | null` y,
  si viene, la pinta en `<span data-testid="service-description" className="text-muted text-sm
  break-words">` debajo de la duración, dentro del mismo botón (así forma parte del nombre de la
  opción, REQ-096.6). Sin descripción no se pinta nada (REQ-096.5). `JoinSteps`, `JoinForm` y
  `AppointmentForm` le pasan `s.description`.

### 29.4 Pruebas
- pgTAP `supabase/tests/0076_descriptions.sql`: `services.description` acepta null, 1 y 140
  caracteres y rechaza '' y 141 (REQ-096.3); `businesses.description` igual con 200 y 201
  (REQ-097.2); `get_public_business` devuelve las dos (null y con texto) (REQ-096.4, REQ-097.3).
- Unitarias: `tests/unit/description.test.ts` (limpieza, vacía, 140/141 y 200/201,
  REQ-096.2/.3, REQ-097.2); `PublicHero` con y sin descripción y compacta (REQ-097.3/.4);
  `tests/unit/service-card.test.tsx` (con y sin descripción, orden nombre → descripción en el
  nombre accesible, apagada, REQ-096.4/.5/.6); `ServiceForm` con el campo y el contador
  (REQ-096.1).
- E2E móvil: el dueño escribe una descripción en "Servicios" y el cliente la ve en
  `?paso=servicio` al tomar turno y al reservar; al borrarla, la tarjeta vuelve a verse como antes.
  El dueño escribe la descripción del negocio en "Negocio" y sale en la portada, no en los pasos.
- `pnpm lint:texts` y `pnpm lint:design` (REQ-096.7, REQ-097.5).

## 30. Hito 24 — Descripción de los productos del menú (REQ-098, ADR-072)

### 30.1 Datos (migración `0077_product_description.sql`)
- `alter table products add column description text null` con
  `constraint products_description_len check (description is null or
  (char_length(btrim(description)) between 1 and 140 and char_length(description) <= 140))`,
  la misma forma de §29.1. Sin valor por defecto: los productos que ya existen quedan sin
  descripción.
- RLS sin cambios: las políticas de `products` ya cubren la columna; `anon` sigue sin acceso
  directo (ADR-009).
- `get_public_business(p_slug)` se redefine copiando la versión de 0076 y agregando
  `'description', p.description` solo en `products[]` (no en `courtesies[]`), con
  `create or replace`: conserva `security definer`, `search_path` y los permisos de 0008.

### 30.2 Validación y guardado
- `ProductFormInput` suma `description?: string` y `ProductRowInput` suma
  `description?: string | null`. `parseProductForm` la limpia con
  `normalizeDescription(raw, PRODUCT_DESCRIPTION_MAX)` (constante nueva = 140 en
  `src/lib/domain/description.ts`) y devuelve su error tal cual (REQ-098.2).
- `saveProduct` lee `description` del formulario; si el campo no viene (otros formularios), no la
  toca, igual que `upsertService` (§29.2).

### 30.3 Tipos y pantallas
- `ProductRow` (`ItemForms.tsx`) suma `description?: string | null`; `admin/productos/page.tsx` la
  agrega al `select`.
- `ProductForm` suma `DescriptionField` (etiqueta "Descripción", ayuda de REQ-098.1, `max` 140)
  debajo de la fila nombre-precio; al guardar un producto nuevo, el campo se limpia como los demás.
- `PublicBusiness.products[]` (`public-queue.ts`) suma `description?: string | null` (falta en
  datos viejos = sin descripción).
- `MenuList` (`MenuSheet.tsx`): el nombre pasa a un bloque
  `<span className="min-w-0 flex-1 break-words">` con el nombre y, si hay descripción,
  `<span data-testid="product-description" className="text-muted block text-sm">` debajo; el
  precio sigue a la derecha. El orden del DOM (nombre → descripción → precio) da el de REQ-098.5.

### 30.4 Pruebas
- pgTAP `supabase/tests/0077_product_description.sql`: acepta null, 1 y 140 caracteres y rechaza
  '', '   ' y 141 (REQ-098.2); `get_public_business` la devuelve en `products[]` (REQ-098.3).
- Unitarias: `tests/unit/product-form.test.ts` suma limpieza, vacía y 140/141 (REQ-098.2);
  `tests/unit/menu-list.test.tsx` con y sin descripción y el orden de lectura (REQ-098.3/.4/.5);
  `ProductForm` con el campo y el contador (REQ-098.1).
- E2E móvil: el dueño escribe la descripción de un producto en "Productos", el cliente la ve en
  "Ver menú" de la portada; al borrarla, la fila vuelve a verse como antes.
- `pnpm lint:texts` y `pnpm lint:design` (REQ-098.6).

## 31. Hito 25 — "Mi agenda" del barbero (REQ-099, ADR-073)

### 31.1 Datos (migración `0078_barber_agenda.sql`)
- Sin tablas ni columnas nuevas; RLS de `appointments` sin cambios.
- `barber_agenda(p_business_id uuid, p_from date, p_to date) returns jsonb`, `stable security
  definer set search_path = public`:
  - `v_me := my_barber_id(p_business_id)`; si es null (no es barbero de ese negocio, o es el dueño
    sin ficha de barbero) → `raise 'FORBIDDEN'` (42501).
  - Recorta el rango: `p_from` no antes de `business_day_bogota(now())` y `p_to - p_from <= 7`;
    si no, `raise 'INVALID_RANGE'` (22023).
  - Devuelve `jsonb_agg` de `appointments a` con `a.barber_id = v_me`, `a.status = 'booked'` y
    `a.business_day between p_from and p_to`, ordenado por `starts_at`: `id`, `day`, `startsAt`,
    `endsAt`, `customerName`, `serviceName`, `durationMin`, `late` (`appointment_lapsed`). **Sin**
    `customer_phone_e164`, `public_token`, precio ni `cancel_reason`.
  - Además `acceptsAppointments` del barbero (para REQ-099.6): la respuesta es
    `{ acceptsAppointments: bool, items: [...] }`.
- `revoke all … from public, anon; grant execute … to authenticated`.
- Hoy reservar y cancelar una cita **no** emiten `queue_changed` (revisado 2026-11-17: ninguna
  función de 0045–0049 llama a `notify_queue_changed`). La migración suma un trigger
  `after insert` y otro `after update of status, barber_id, starts_at` con `when` (solo si alguna
  cambió, como `tickets_broadcast` en 0009) que llaman a
  `notify_queue_changed(new.business_id, 'appointment')`. De paso, la agenda del dueño y los huecos
  de citas en la fila pública también se ponen al día solos.

### 31.2 Servidor y pantalla
- `getMyAgenda()` en `src/lib/actions/appointments.ts`: sesión de barbero (`getStaffSession`),
  días con `time.ts` (hoy Bogotá → +7), llama a `barber_agenda` con el cliente de la sesión (no
  `service_role`).
- Lógica pura en `src/lib/domain/appointments.ts` (junto a la agenda del dueño):
  `agendaDayTitle(day, today)` → "Hoy", "Mañana" o `formatDateLong` ("jueves 19 de noviembre") y
  `barberAgendaGroups(items, today)` → días de hoy a +7 con citas, sin los vacíos.
- `src/app/(staff)/app/agenda/page.tsx` (+ `loading.tsx` con esqueleto, REQ-075): lista por día con
  filas de 56 px (hora inicio–fin en `tabular-nums`, cliente, servicio · duración), marca
  "Perdió la hora" con `Tag tone="warn"`; vacío y aviso de REQ-099.6; nota final de REQ-099.4.
  Componente cliente pequeño que se suscribe a `queue:<business_id>` y hace `router.refresh()`
  en `queue_changed` y en `visibilitychange` (como "Mi fila").
- `modules.ts`: `APP_ROUTES` suma `["agenda", "appointments"]`. `barber-nav.ts`: `BARBER_LINKS`
  suma `{ href: "/app/agenda", label: "Agenda", name: "Mi agenda", icon: "calendar",
  module: "appointments" }` en la segunda posición.

### 31.3 Pruebas
- pgTAP `supabase/tests/0078_barber_agenda.sql`: el barbero ve solo sus `booked` de hoy a +7; no ve
  las de otro barbero, canceladas ni pasadas; sin `phone`/`token` en el JSON; el dueño sin ficha y
  un barbero de otro negocio reciben FORBIDDEN; rango de más de 8 días o hacia atrás → error;
  `anon` no puede ejecutar.
- Unit: `barber-agenda.test.tsx` (agrupar y títulos de día), `barber-nav` (Agenda segunda, "Mi estación" en
  "Más" en modo esencial, nada con Citas apagado), `modules` (ruta apagada), página con vacío,
  aviso de no recibir citas, "Perdió la hora" y textos (REQ-099.9).
- E2E `barber-agenda.spec.ts` (móvil): con La 33, reservar una cita para mañana con un barbero,
  entrar como ese barbero → aparece en "Mañana"; otro barbero no la ve; el dueño la cancela → se va
  de la agenda sin recargar.

## 32. Hito 26 — Importar clientes y citas de Fresha (REQ-100, ADR-076)

### 32.1 Datos (migración `0079_fresha_import.sql`)
- Tabla `customer_imports`: `id`, `business_id`, `created_by` (usuario), `created_at`, `source`
  (`'fresha'`), `customers_new`, `customers_existing`, `appointments_created`,
  `appointments_rejected`, `rows_skipped` (todos `int`). Sin datos personales. RLS forzada: solo el dueño lee; nadie escribe
  directo (`revoke`), solo las funciones.
- `customers.imported_from text null check (imported_from in ('fresha'))` para saber de dónde vino
  la ficha (REQ-100.5).
- Una sola llamada del dueño, `import_fresha(p_business_id uuid, p_customers jsonb, p_appointments
  jsonb, p_rows_skipped int) returns jsonb`, `security definer`, solo `is_owner_of` con sesión; todo
  en una transacción. Adentro llama a dos funciones internas (sin `grant`):
  - `import_customers_rows`: por cada `{name, phone, birthdayDay, birthdayMonth, notes}` inserta la
    ficha con `imported_from = 'fresha'`; si el celular ya existe solo completa el cumpleaños si
    estaba vacío y agrega "Fresha: <nota>" si no está (REQ-100.3/.4/.10). `privacy_accepted_at`
    queda null. No usa `upsert_customer` porque esa cambia el nombre.
  - `import_appointments_rows`: por cada `{ref, phone, name, barberId, serviceId, startsAt,
    durationMin}` crea la cita con `source = 'owner'`. Desvío anotado: **no** exige la grilla de 15
    minutos ni el límite de 7 días de `appointment_time_valid` (las de Fresha pueden estar a
    cualquier hora y más lejos), pero sí que el negocio tenga Citas encendido, que el barbero esté
    activo y sea del negocio, y el servicio activo. Motivos de rechazo: `PAST`, `DAY_CLOSED` (día
    sin horario o cerrado a mano), `OUTSIDE_HOURS`, `SLOT_TAKEN` (`barber_time_free`, con candado
    por barbero), `HAS_BOOKING` (REQ-050.5), `INVALID` (barbero, servicio o celular que no sirve).
    `external_ref` (id de Fresha o, si no viene, `celular|hora`) es único por negocio: la misma
    cita otra vez cuenta como "ya estaba" (REQ-100.10). No hay bloqueos de agenda en la app: el
    "bloqueo" de REQ-100.8 es una cita del mismo barbero.
  - Devuelve `{customersNew, customersExisting, appointmentsCreated, appointmentsAlready,
    rejected: [{index, reason}]}`: solo posiciones y motivos, sin datos del cliente; el servidor
    ya tiene las filas para mostrarlas. Registra la fila de `customer_imports`.
  - Robustez (revisión `revisor-sql`): un candado por negocio pone en fila dos importaciones a la
    vez; clientes con `on conflict do nothing` y la cita dentro de un bloque que convierte un
    `unique_violation` en `HAS_BOOKING`; cada valor se valida antes de convertirlo (un dato roto es
    `INVALID`, no tumba la importación) y `startsAt` debe traer la zona horaria. La cita lleva el
    nombre de la ficha cuando ya existe.
- `appointments.external_ref text null` con índice único `(business_id, external_ref)`.
- Las listas de "Clientes para recordar" y "Cumplen esta semana" filtran
  `privacy_accepted_at is not null or imported_from is null` (REQ-100.5).

### 32.2 Lectura del archivo y resumen
- `src/lib/domain/fresha-import.ts` (puro): `parseFreshaClients(rows)` y
  `parseFreshaAppointments(rows)` reconocen los títulos en español e inglés (lista en el archivo,
  ajustada a los de Gamma Club por PA-H26-1), normalizan celular, nombre (60), cumpleaños y hora
  (`America/Bogota`), y devuelven `{ ok[], skipped[{row, reason}] }`. `matchByName(name, options)`
  compara sin mayúsculas ni tildes.
- Lectura: CSV con un lector pequeño propio (comillas y `;` o `,`) y `.xlsx` con una librería que
  corre en el servidor (se escoge en T-291; sin librerías en el cliente).
- `src/lib/actions/customer-import.ts`: `previewFreshaImport(formData)` (solo dueño, ≤ 2 MB por archivo, no
  guarda) → resumen + nombres sin pareja; `confirmFreshaImport(formData, mapping)` vuelve a leer los
  archivos, aplica las parejas escogidas y llama a `import_fresha`.
- Si el archivo de citas no trae el celular, se busca el cliente por nombre en el archivo de
  clientes (solo si hay uno con ese nombre); si no, la cita sale en "No se importaron".
- Notas de la construcción (revisión `revisor-spec`, 2026-11-18):
  - `confirmFreshaImport(formData)`: las parejas viajan dentro del mismo `FormData`
    (`barberChoice`, `serviceChoice`).
  - Si el celular de la cita no es colombiano, se trata como si no lo trajera (se busca por nombre).
  - Cuentan como "reservadas o confirmadas" también los estados nuevo/nueva/pendiente de Fresha y
    las filas sin estado (Fresha no exporta canceladas sin estado).
  - El resumen dice cuántas citas quedan listas para crear, cuántas esperan pareja y cuántas no
    tienen celular; los choques, días cerrados y citas pendientes solo se saben al importar (los
    revisa la base con el candado puesto) y salen en "No se importaron".
  - La nota de Fresha se guarda hasta 500 letras; `rows_skipped` cuenta las filas descartadas del
    archivo de clientes.
  - El E2E revisa la cita y la ficha en la base; que la cita salga en la agenda y en "Mi agenda" lo
    cubren las pruebas de 0078 (es una cita normal de `appointments`).
- Pantalla `/app/clientes/importar` (módulo `customers`; las pantallas del personal viven en `/app`): pasos para exportar desde Fresha,
  dos campos de archivo, resumen con conteos, selectores para los nombres sin pareja, botón
  **Importar** y, al final, "No se importaron" con motivo.

### 32.3 Pruebas
- pgTAP `supabase/tests/0079_fresha_import.sql`: solo el dueño; nuevo vs existente sin pisar
  nombre ni notas; cumpleaños solo si vacío; dos veces el mismo archivo no duplica; cita futura
  creada; choques, día cerrado y cliente con cita pendiente rechazados con motivo; el barbero y
  `anon` no ejecutan; `customer_imports` sin datos personales.
- Unit: lector de CSV (comillas, `;`, BOM), títulos en español e inglés, celulares extranjeros y
  vacíos descartados, nombres con tildes, horas de Bogotá, parejas por nombre; listas de recordar y
  cumpleaños sin importados no aceptados.
- E2E `fresha-import.spec.ts` con archivos de ejemplo inventados (sin datos reales): resumen,
  escoger un barbero sin pareja, importar, ver la cita en la agenda y la ficha en Clientes; importar
  otra vez no duplica.

## 33. Hito 27 — Web de Gamma Club (REQ-101, ADR-077)

### 33.1 Datos
- Sin tablas nuevas. Corrección al construir (T-300): migración `0080_public_site.sql` con
  `get_public_site(p_slug) returns jsonb` (`reviewUrl`, `hours`, `loyalty` o null, `team`), `stable
  security definer`, solo `service_role`. Las lecturas de abajo son esa función. Fuentes: `getPublicBusiness(homeSlug())` (nombre, dirección,
  descripción, logo, portada, servicios con foto/descripción, productos, barberos con foto, abierto,
  `closesAt`, `nextOpening`, `waitingCount`), `getAppointmentInfo` (¿se puede reservar?), el horario
  de la semana (`business_hours`, lectura nueva en el gateway público si `getPublicBusiness` no lo
  trae) y la regla de fidelidad del negocio (umbral de visitas; lectura pública nueva sin datos de
  clientes). Las dos lecturas nuevas van por `service_role` (ADR-009) y no exponen celulares.
- `homeSlug()` en `modules.ts`: `process.env.TURNOS_HOME_SLUG?.trim() || "gamma-club"`; `HOME_SLUG`
  queda como valor por defecto.
- Constantes en `src/lib/brand.ts` (PA-H27-1): `SITE_URL = "https://www.gammaclub.co"`,
  `WHATSAPP_E164`, `INSTAGRAM_URL`, `MAPS_URL`, `TAGLINE`.

### 33.2 Lógica pura (`src/lib/domain/site.ts`)
- `weekHoursLines(hours)` → 7 líneas "Lunes · 9:00 a. m. – 8:00 p. m." / "Domingo · Cerrado", lunes
  primero, con `hhmmTo12h`.
- `heroCtas({ canBook, slug })` → botones en orden (REQ-101.2).
- `loyaltyLine(threshold)` → "Cada 10 cortes, uno gratis" o null.
- `barberShopJsonLd(business, hours, brand)` → objeto schema.org `BarberShop` (REQ-101.7):
  `openingHoursSpecification`, `priceRange` desde el servicio más barato y el más caro,
  `address` con `addressLocality: "Sabaneta"`, `addressRegion: "Antioquia"`, `addressCountry: "CO"`.
- `whatsappLink(e164, text)` → `https://wa.me/<num>?text=…` (sin datos del visitante).
- `redactAnalyticsUrl(url)`: reutiliza `redactVitalsUrl` (tokens de `/t/`, `/c/`, `/regalo/`).

### 33.3 Rutas y componentes
- `src/app/page.tsx`: `force-dynamic` (corrección de T-301: con ISR el build leería la base); si no hay negocio → portada genérica de hoy
  (REQ-101.1). Si hay → `<SiteHome>` server component con secciones en
  `src/components/site/` (`SiteHeader`, `Hero`, `Services`, `HowItWorks`, `Team`, `Loyalty`,
  `Menu`, `HoursLocation`, `Contact`, `SiteFooter`, `StickyCta`). `OpenNow` es componente cliente
  que calcula abierto/cerrado con el horario y `time.ts` (Bogotá), para que la caché de 5 minutos
  no mienta. `StickyCta` aparece con `IntersectionObserver` cuando el héroe sale de la vista.
- Imágenes con `next/image` desde el bucket `media` (mismo `remotePatterns` que hoy), `priority`
  solo en la portada, `sizes` por ancho.
- Marca: tokens de `globals.css` (`bg-brand`, `text-accent`, `.btn-primary`), Montserrat de
  `fonts.ts`, logo del negocio; héroe navy con foto, resto crema/blanco (60/30/10 del manual).
- `src/app/sitemap.ts` (`/` y `/<slug>`), `src/app/robots.ts` (disallow `/admin`, `/app`,
  `/entrar`, `/t/`, `/c/`, `/regalo/`), `generateMetadata` en `page.tsx` con `alternates.canonical`,
  `openGraph.images` = portada; JSON-LD en `<script type="application/ld+json">`.
- Analítica: `<SiteAnalytics>` (cliente) con `@vercel/analytics/next`, montado en el layout raíz
  (corrección de T-303); `beforeSend` = `shouldTrackPath` (solo `/` y `/<slug>…`, nunca personal ni
  rutas con token) + `redactVitalsUrl`; no se monta si `TURNOS_WEB_ANALYTICS=off`.
- `modules.ts`: `/` sigue en `UNGATED_PATHS`; se borra la redirección de REQ-080.2 y su prueba
  cambia a REQ-101.1.

### 33.3.1 Rediseño (T-305, REQ-101.12, ADR-078)
- Encabezado flotante (`fixed top-3`, píldora blanca con sombra) con logo, anclas en escritorio,
  "Entrar" y el botón principal desde 640 px.
- Héroe `min-h-[100svh]` navy: portada de fondo con capa `bg-brand/70`, estado en píldora,
  "Barbería · San Remo, Sabaneta", nombre a `clamp(2.5rem, 11vw, 7rem)`, "Tu corte, sin hacer
  fila." y los dos botones en dos columnas para que quepan a 360×640.
- Franja `animate-marquee` (40 s, `translateX(-50%)`) con los servicios dos veces; la copia es
  `aria-hidden`. Bloques con `.reveal` (`animation-timeline: view()` dentro de `@supports`).
  `prefers-reduced-motion` las apaga.
- Secciones con título en dos tonos (tinta + `text-muted`), tarjetas `rounded-[2rem]`: servicios
  con foto y tarjeta blanca encima, equipo en retrato, fidelidad con número gigante y puntos, menú
  en carrusel horizontal en el celular, horario en bloque navy y contacto como panel final.

### 33.4 Pruebas
- Unit `site.test.ts`: horario de la semana, botones con y sin citas, fidelidad apagada, JSON-LD
  (dirección, horario, rango de precios), `whatsappLink`, `redactAnalyticsUrl`.
- Unit `site-home.test.tsx`: orden de secciones, secciones ocultas sin datos (menú, fidelidad,
  reseña), sin celulares ni nombres de la fila (REQ-101.6), "Entrar" en el encabezado, textos en
  español (REQ-101.11); `robots`/`sitemap`.
- Unit `modules.test.ts`: `homeSlug()` con y sin variable; `/` ya no redirige.
- E2E `site-home.spec.ts` (móvil, `TURNOS_HOME_SLUG=la-33`): se ven el héroe y los dos botones sin
  bajar; "Reservar una cita" lleva a la cita y "Tomar turno" a la fila; un precio cambiado por el
  dueño aparece al revalidar; la barra fija sale al bajar; sin desborde horizontal a 360 px.
- Lighthouse CI: suma `/` a las URLs medidas (REQ-101.10).

## 34. Hito 28 — Trabaja con nosotros (REQ-102, ADR-079)

### 34.1 Datos (migración `0081_job_applications.sql`)
- `job_role` enum (`barbero`, `estilista`, `ambos`); `job_availability` enum (`tiempo_completo`,
  `medio_tiempo`, `fines_de_semana`); `job_application_status` enum (`nueva`, `contactada`,
  `descartada`).
- `job_applications(id uuid pk, business_id fk, full_name text 2..80, phone_e164 text, role,
  years_experience smallint 0..60, portfolio_url text null ≤ 200, availability, message text null
  ≤ 500, status default 'nueva', privacy_version text, created_at, updated_at)`; índice único
  parcial no aplica (se busca el de los últimos 30 días por `business_id, phone_e164`).
- RLS forzada: `select`/`update`/`delete` solo `is_owner(business_id)`; sin `insert` para
  `authenticated`; `anon` sin acceso.
- `submit_job_application(p_slug, p_name, p_phone, p_role, p_years, p_portfolio, p_availability,
  p_message, p_privacy_version, p_ip)`: `security definer`, solo `service_role`; valida largos y
  enums; `check_rate_limit('job:phone:'||phone, 3, '1 day')` y `('job:ip:'||ip, 10, '1 hour')`;
  si hay una del mismo celular en 30 días la actualiza (vuelve a `nueva`), si no inserta.
- `pg_cron` diario: borra las de más de 12 meses (`purge_job_applications()`).
- `anonymize`/supresión: "Borrar" del dueño es `delete` directo (RLS) y borra la llave del rate
  limit.

### 34.2 Lógica pura (`src/lib/domain/jobs.ts`)
- `parseJobApplication(form)` → datos o errores por campo (nombre, celular con
  `normalizeBarberPhone`, rol, años, enlace `https://` o `@usuario` → URL de Instagram,
  disponibilidad, mensaje, autorización).
- `jobWhatsappLink(e164, name)` para el dueño y `hiringWhatsappLink()` para la página;
  `jobPostingJsonLd(business)`.

### 34.3 Rutas y componentes
- `src/app/trabaja-con-nosotros/page.tsx` (`force-dynamic`, negocio de `homeSlug()`):
  `JobsPage` con héroe navy de foto, beneficios, "Qué buscamos", "Cómo es el proceso" (01–04),
  "Preguntas frecuentes" (`<details>`), formulario `JobApplicationForm` (cliente, `useActionState`
  → `submitJobApplication` en `src/lib/actions/jobs.ts` vía gateway) y panel final con WhatsApp.
- Portada: enlace en el menú y el pie de `SiteHome` y franja antes de "Contacto".
- `/admin/postulaciones`: lista con filtro por estado, tarjeta por postulación, acciones con
  server actions del dueño; contador de nuevas en el menú (`modules.ts`, destino `jobs`).
- `sitemap.ts` suma la página; `robots` no cambia (`/admin` ya está bloqueado).

### 34.4 Pruebas
- pgTAP `0081_job_applications.sql`: RLS (dueño de otro negocio, barbero y `anon` no ven), envío
  válido, duplicado en 30 días actualiza, límites, enums y largos, purga a los 12 meses.
- Unit `jobs.test.ts` (validación, enlaces, JSON-LD), `jobs-page.test.tsx` (textos del aviso,
  sin cifras de pago, botones, sin inglés), `jobs-admin.test.tsx`.
- Integración del gateway: `submitJobApplication` contra Postgres local.
- E2E móvil `jobs.spec.ts`: desde la portada → página → postular → "¡Listo!" → el dueño la ve y la
  marca contactada; sin desborde a 360 px. Lighthouse suma la página.

## 35. Hito 29 — Fotos protagonistas, acordeones y menú por categoría (REQ-103, ADR-082)

- **Datos (0082):** `alter table barbers add column bio text check (bio is null or length(bio)
  between 1 and 200)`. `set_barber_bio(p_barber_id, p_bio)`: `security definer`, exige
  `is_owner_of(business_id)` (si no, `FORBIDDEN` 42501), guarda `nullif(trim(p_bio), '')`.
  `get_public_site` agrega `'bio', b.bio` en `team` y `'category', p.category` en `products`
  (el dato que ya sale por `getPublicBusiness` se reemplaza por el de `get_public_site` en la web).
  RLS de `barbers` sin cambios. **Al construir (T-320):** sin `set_barber_bio`; el dueño guarda
  la descripción con `updateBarber` (la misma actualización del barbero), como la de los
  servicios; el menú sale en una clave nueva `menu`.
- **Dominio:** `groupProductsByCategory(products)` → `[{ category: string | null, items }]` en el
  orden del primer producto de cada categoría; `null` (sin categoría) al final como "Otros".
- **UI:** `SiteHome` — Servicios: tarjeta con foto `aspect-[4/5]` arriba, nombre/precio/duración
  debajo y `<details>` con `<summary>` "Ver más"/"Ver menos" (`group-open:`). Equipo: igual con
  foto `aspect-[3/4]`, nombre y acordeón. Menú: un `<h3>` por categoría si hay más de una.
  Barberos (dueño): campo "Descripción (opcional)" con contador 0/200.
- **Pruebas:** pgTAP `0082` (bio válida, larga, vacía → null, solo el dueño, sale en
  `get_public_site` sin celular); unit `site.test.ts` (agrupación), `site-home.test.tsx`
  (REQ-103.1…103.5), barberos admin; E2E móvil: abrir "Ver más" de un servicio y de un barbero sin
  desborde a 360 px.

## 36. Hito 30 — Símbolo del manual de marca v2.0 (REQ-104, ADR-083)

- **Símbolo completo** (caja 100, `rotate(-12 50 50)`): hoja derecha
  `M88 12 L44 54 L47 60 L56 53 Q74 36 88 12 Z`; hoja izquierda
  `M12 12 L56 54 L53 60 L44 53 Q26 36 12 12 Z` con trazo 2,5 del color del fondo; aro
  `M46 59 C37 68 40 80 50 80 C60 80 63 68 54 59` (trazo 6, rojo); tornillo `circle 50,49 r3` del
  color del fondo.
- **Simplificado** (< 40 px): hojas `M90 8 L42 56 L48 64 L58 54 Q76 36 90 8 Z` y
  `M10 8 L58 56 L52 64 L42 54 Q24 36 10 8 Z`, aro `circle 50,74 r10` trazo 10.
- **Colores**: positivo = hojas `fill-brand`, fondo `fill/stroke-card`, aro `stroke-accent`;
  negativo = hojas `fill-surface`, fondo `fill/stroke-brand`, aro `stroke-accent-mark`.
- **Íconos**: cuadro `#14254A` rx 24, símbolo crema, aro `#F0394A`; enmascarable a sangre con el
  símbolo dentro del 80 % central.
- **Pruebas**: `brand-mark.test.tsx` (inclinación, aro rojo, tornillo del color del fondo,
  simplificado bajo 40 px) y `brand-icons.test.ts` (centro navy, símbolo crema, aro rojo; tamaños).
