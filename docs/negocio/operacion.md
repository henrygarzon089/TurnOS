# Gamma Club — cómo funciona la operación (frente 1)

Borrador del 8 dic 2026. Lo marcado **[estimado]** son valores típicos de barberías pequeñas en el
Valle de Aburrá y hay que cambiarlos por los reales. Lo marcado **[falta: Henry]** espera un dato
de Henry. Lo legal y tributario lo confirma el contador: esto es una lista para no olvidar nada,
no una asesoría.

## 1. Insumos: qué se gasta en cada servicio

En una barbería, el insumo pesa poco frente a la comisión. El barbero se lleva el 50–55 % y el
insumo se lleva entre el 3 y el 8 %. Aun así hay que medirlo, porque es plata que sale todos los
días y se pierde fácil (cuchillas, cera, mascarillas).

### Qué pone el negocio y qué pone el barbero (costumbre en Colombia)

| Lo pone normalmente el barbero                      | Lo pone normalmente el negocio                  |
| --------------------------------------------------- | ----------------------------------------------- |
| Máquinas (cortadora, patillera), tijeras, peinillas | Silla, espejo, luz, agua, energía, wifi         |
| Navaja (el mango)                                   | Cuchillas desechables para la navaja            |
| Secador (a veces)                                   | Cuellos de papel, capas, toallas y su lavado    |
|                                                     | Desinfectante, alcohol, talco                   |
|                                                     | Productos de acabado (cera, gel, polvo, loción) |
|                                                     | Insumos de barba, cejas y limpieza facial       |

**[falta: Henry]** Confirmar cómo es en Gamma Club. Si un barbero alquila la silla, lo normal es
que él ponga casi todos sus insumos y el negocio solo ponga el local y los servicios públicos.

### Costo por servicio [estimado]

| Servicio                       | Qué gasta                                                      |  Costo aprox. |
| ------------------------------ | -------------------------------------------------------------- | ------------: |
| Corte clásico / moderno / niño | cuello, cuchilla (si hace contorno), desinfectante, cera/polvo |   800 – 1.500 |
| Barba                          | cuchilla, espuma o gel de afeitar, toalla, loción              | 1.200 – 2.500 |
| Cejas                          | cuchilla o cera, desinfectante                                 |   500 – 1.500 |
| Oídos y nariz                  | cera depilatoria, palitos                                      | 1.000 – 2.000 |
| Limpieza facial                | gel limpiador, exfoliante, mascarilla, guantes, toalla         | 3.000 – 6.000 |
| Corte Gamma / Rasurado Gamma   | lo del corte o la barba + toalla caliente y loción             | 2.000 – 3.500 |
| Combo Gamma (corte y barba)    | corte + barba                                                  | 2.500 – 4.000 |
| Full Gamma                     | corte + barba + facial                                         | 6.000 – 9.000 |

Con la mezcla de servicios que hoy tiene Fresha (casi todo corte y combo), el promedio da unos
**1.500 – 2.500 por servicio**. La cuenta del contexto usa 2.500, así que va por el lado
prudente.

**Cómo sacar el número real (2 semanas):** con la factura de la primera compra, anotar la fecha
en que se abre cada envase (cera, gel, desinfectante, caja de cuchillas, paquete de cuellos) y la
fecha en que se acaba. Costo del envase ÷ servicios hechos entre esas fechas = costo por servicio.
TurnOS ya tiene esto armado (Inventario: catálogo, conteos y alerta de consumo) si se quiere
llevar en la app.

### La compra real (facturas del 4 y 5 nov 2026, Tecniafilado Crissmen S.A.S.)

| Qué se compró                                                                                           |       Con IVA |
| ------------------------------------------------------------------------------------------------------- | ------------: |
| Acabado: 6 ceras y polvos Nishman, laca, gel, cool care (2)                                             |     ≈ 230.000 |
| Barba y afeitada: shaving gel, 2 after shave, 2 aceites de barba, 2 cuchillas Dorco                     |     ≈ 135.000 |
| Limpieza facial: crema exfoliante, 2 mascarillas Black                                                  |      ≈ 68.000 |
| Desechables: toallas California ×100, guantes de nitrilo, cuellos ×5 rollos, cera depilatoria, talco ×2 |     ≈ 115.000 |
| Shampoo, aceite para máquina, bolsa                                                                     |      ≈ 18.000 |
| **Total insumos**                                                                                       | **≈ 495.000** |
| Masajeador Wmark (equipo, no se gasta)                                                                  |        57.000 |
| **Total de las dos facturas**                                                                           |   **552.300** |

**Cuánto da por servicio.** La compra va en su quinta semana y sigue vigente. En ese tiempo se
han hecho unos 165 servicios (de Fresha). Si alcanza para 2 meses (≈ 300 servicios), el insumo da
**≈ 1.650 por servicio**; si alcanza para 3 meses, ≈ 1.100. Es decir, unos **250.000 al mes** con
el volumen de hoy. Los 2.500 de la cuenta del contexto quedan del lado prudente y se pueden
dejar así hasta medirlo.

**Lo que no está en la compra y hace falta:** desinfectante para máquinas y peines (tipo
Barbicide) y alcohol. La bioseguridad lo exige y la Secretaría de Salud lo revisa. Si ya lo tenía
el local, anotarlo en el inventario.

**Para medir de verdad:** anotar la fecha en que se acaba cada envase y cuándo hay que volver a
comprar. La segunda compra dice cuánto dura la primera.

## 2. Horas, turnos y capacidad

### Lo que muestran los datos

- Stiven trabaja de lunes a sábado (25–27 días al mes) y hace unos 5 servicios al día. El sábado
  es su día más fuerte. El domingo casi no hay citas.
- Pedro hacía 1–2 servicios al día y trabajaba unos 15 días al mes.

### Cuánto le cabe a una silla [estimado]

Un servicio dura entre 30 y 45 minutos (un combo hasta 60). En un día de 10 horas, una silla puede
hacer **12 – 14 servicios** si está llena. Una barbería de barrio que va bien llena el 50–60 %:
unos **7 por silla al día**.

| Escenario                                | Servicios al mes | ¿Alcanza el equilibrio (265)? |
| ---------------------------------------- | ---------------: | ----------------------------- |
| Hoy (Stiven + poco de otros)             |        ≈ 140–150 | No: faltan ≈ 115              |
| Stiven + 1 barbero con clientela (5/día) |            ≈ 260 | Casi                          |
| Stiven + 2 barberos a 4/día              |            ≈ 330 | Sí, con margen                |
| 5 sillas a 7/día (techo realista)        |            ≈ 900 | Muy por encima                |

Conclusión: **el local tiene capacidad de sobra; lo que falta son barberos con clientes y clientes
para los días flojos.** No hace falta abrir más horas, sino llenar las que hay.

### Turnos sugeridos

- Lunes a sábado con horario fijo del local; domingo solo si hay un barbero que quiera trabajarlo
  (por ejemplo, alquilando la silla ese día más barato).
- Cuidado: si a un barbero "independiente" se le exige horario, se le dan órdenes y se le controla
  la jornada, la ley lo puede ver como empleado (contrato realidad) y deber prestaciones. Con
  independientes se acuerda **disponibilidad**, no se imponen turnos. Con el menor de edad sí hay
  horario, porque es empleado (máx. 8 h al día, 40 a la semana, hasta las 8 p. m.).

### Horario real (Henry, 8 dic)

- **Local:** lunes a domingo, 10 a. m. a 8 p. m. (70 horas a la semana).
- **Juan José (17 años, empleado):** lunes a miércoles de 10 a 3 (5 h) y jueves y viernes de 10 a
  8 (10 h). Sábado sí, domingo no (Henry, 9 dic). Horario ajustado en `reclutar-barberos.md`.
- **Stiven:** lunes a sábado, 10 a. m. a 8 p. m. (Henry, 9 dic).

⚠ **Hay que ajustar el horario de Juan José.** Un menor de 17 años puede trabajar máximo **8 horas
al día** y 40 a la semana, y no después de las 8 p. m. Jueves y viernes de 10 a 8 son 10 horas: se
pasa por 2, salvo que tenga 2 horas de descanso sin trabajar en medio. Opción simple: jueves y
viernes de 12 a 8 (8 h). Así suma 15 + 16 = 31 h de lunes a viernes; si trabaja el sábado, máximo
8 h más (39 h). Confirmar con el contador o el abogado laboral, y no tenerlo trabajando hasta
tener el permiso del Inspector de Trabajo.

## 3. Gastos que faltan en la cuenta

Hoy la cuenta tiene ≈ 4.560.000 al mes en gastos fijos. Faltan estos:

| Gasto                                          | Cada cuánto              | Valor aprox. al mes [estimado] | Nota                                                                      |
| ---------------------------------------------- | ------------------------ | -----------------------------: | ------------------------------------------------------------------------- |
| Contador                                       | mensual                  |              300.000 – 600.000 | Puede ser el mismo de la papelería Utilia (comparten empresa).            |
| Fresha                                         | mensual                  |               ≈ 30.000 (Henry) | Lo paga Henry. Frente 4.                                                  |
| Impuesto SIMPLE (incluye el ICA)               | bimestral / anual        |    ≈ 1,2 – 2 % de lo que entra | Depende del total de Utilia (papelería + barbería). Confirma el contador. |
| Cámara de Comercio (renovar matrícula)         | anual (antes del 31 mar) |                20.000 – 50.000 | Renovar la empresa y el establecimiento.                                  |
| Sayco-Acinpro (música en el local)             | anual                    |                25.000 – 50.000 | Solo si suena música o TV. Se paga una vez al año.                        |
| Recolección de cuchillas y residuos peligrosos | mensual                  |                30.000 – 60.000 | Obligatorio: contrato con un gestor autorizado.                           |
| Aseo del local                                 | mensual                  |                    0 – 400.000 | Depende de si lo hacen los barberos o una persona.                        |
| Lavado de toallas                              | mensual                  |               50.000 – 150.000 | Si se lavan fuera.                                                        |
| Datáfono / pagos con tarjeta o QR              | por venta                |        2,5 – 4 % de esos pagos | Nequi/Bre-B a cuenta propia suele no cobrar.                              |
| Reposición (capas, sillas, toallas)            | ocasional                |               50.000 – 100.000 | Apartar un poco cada mes.                                                 |
| Nómina del menor (si se contrata)              | mensual                  |                       ver nota | Salario + prestaciones ≈ 1,5 veces lo que se le paga.                     |

Con los valores del medio, los gastos que faltan suman **≈ 600.000 – 900.000 al mes** sin contar
Fresha ni la nómina del menor. **Eso sube el punto de equilibrio de ≈ 265 a ≈ 300 servicios al
mes.** Hay que rehacer la cuenta cuando lleguen los valores reales.

## 4. Obligaciones legales y tributarias (lista para el contador)

**Del local**

- [ ] Gamma Club es un **local nuevo de Utilia Group SAS** (la empresa ya existía). Registrarlo en
      la Cámara de Comercio como **establecimiento de comercio** de Utilia y agregar la actividad
      de peluquería y barbería al RUT de la empresa.
- [ ] Concepto sanitario favorable de la Secretaría de Salud de Sabaneta. Las barberías tienen
      reglas de bioseguridad propias (Resolución 2827 de 2006): limpieza, esterilización y
      manejo de residuos.
- [ ] Plan de manejo de residuos y contrato con un gestor de residuos peligrosos (cuchillas).
- [ ] Certificado de Bomberos de Sabaneta (inspección anual).
- [ ] Uso de suelo permitido para el local.
- [ ] Paz y salvo de Sayco-Acinpro si hay música.
- [ ] Aviso o tablero del local registrado en el ICA (impuesto de avisos), si aplica.

**De la plata**

- [ ] Factura electrónica (DIAN) de lo que se vende. Hoy la plata real está en un cuaderno y
      Fresha no registra los cobros: hay que arreglarlo (ver "Control de la plata").
- [ ] Régimen de Utilia: SIMPLE o común. Si es SIMPLE, preguntar si la barbería cobra IVA o no
      (las peluquerías tienen trato especial, pero Utilia también vende papelería).
- [ ] Retenciones a los barberos independientes (si aplican) y certificado anual.
- [ ] Verificar que cada barbero independiente pague su seguridad social (salud, pensión, ARL) sobre
      el 40 % de lo que gana. El negocio debe pedir la planilla cada mes; si no lo hace, puede
      terminar respondiendo.

**De la gente**

- [ ] Contrato escrito con cada barbero (comisión o alquiler de silla). Se arma en el frente 2.
- [ ] Menor de 17 años: permiso del Inspector de Trabajo, contrato laboral, EPS, pensión, ARL,
      caja, prestaciones, nómina electrónica. Ver `contexto-gamma-club.md`.
- [ ] Si hay empleados: reglamento interno y sistema de seguridad y salud en el trabajo (SG-SST).

## 5. Control de la plata (lo más urgente de la operación)

Fresha se usa como agenda, no como caja: de 542 citas, solo 2 quedaron cobradas. Y **del cuaderno
no hay registro** (Henry, 8 dic): hoy no hay forma de saber cuánta plata entró de verdad de
septiembre a noviembre. Fresha (valor de lista de las citas) es la única fuente. Sin eso no hay forma de saber cuánto entra, cuánto se le debe a cada barbero
ni si cuadra la caja.

Propuesta: **desde ya, cada servicio y cada venta (helados, bebidas, productos) se cierra en un
solo sistema**, el que se escoja en el frente 4 (Fresha o TurnOS). Al final del día se cuadra lo
que dice el sistema contra el efectivo y las transferencias. La liquidación de cada barbero sale
de ahí, no del cuaderno.

## 6. Indicadores para revisar cada semana

Una hoja de una página, todos los lunes, con la semana anterior:

| Indicador                               | Cómo se mide                          | Meta                                                            |
| --------------------------------------- | ------------------------------------- | --------------------------------------------------------------- |
| **Servicios de la semana**              | total cobrado en el sistema           | ≥ 62 (≈ 265 al mes); ≥ 70 cuando se sumen los gastos que faltan |
| Servicios por barbero por día trabajado | servicios ÷ días que vino             | ≥ 5                                                             |
| Servicios por día de la semana          | lun…dom                               | subir lun–mié                                                   |
| Ticket promedio                         | plata de servicios ÷ servicios        | ≥ 44.000                                                        |
| Plata que queda al negocio              | ventas − comisiones − insumos         | ≥ gastos fijos ÷ 4,3 (≈ 1.060.000)                              |
| Clientes nuevos                         | primera visita                        | subir cada mes                                                  |
| Clientes que vuelven                    | volvieron en menos de 45 días         | ≥ 60 %                                                          |
| Reservas en línea                       | % de citas agendadas por el cliente   | subir (hoy 35 %)                                                |
| Cancelaciones e inasistencias           | % de citas                            | ≤ 8 %                                                           |
| Ventas de productos                     | helados, bebidas, Celebrity           | medir primero                                                   |
| Reseñas nuevas en Google                | contador de Google                    | ≥ 5 por semana                                                  |
| Caja cuadrada                           | sistema vs. efectivo y transferencias | todos los días                                                  |

Lo más importante es la primera fila. Si se cumple, el negocio no pierde plata.

## Lo que falta de Henry para cerrar este frente

Respondido el 8 dic: horario del local, horario de Juan José (lun–vie), Fresha ≈ 30.000, Juan José
es el menor, el local es nuevo de Utilia, no hay registro del cuaderno.

1. Las facturas de la primera compra de insumos (para cambiar los costos [estimado] por los reales).
2. ~~¿Juan José trabaja sábado o domingo? ¿Stiven qué días y horas?~~ Respondido el 9 dic.
3. ~~¿Utilia está en el SIMPLE?~~ Sí. Falta: ¿quién es el contador?
