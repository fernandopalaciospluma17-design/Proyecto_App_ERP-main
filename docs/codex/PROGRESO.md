# Progreso de Nodara ERP

## Presupuesto beta por obra

En `feat/fase-02-presupuesto-beta` se incorporó un presupuesto preliminar desde Obras: captura hasta 100 conceptos con APU vigente, conserva precio y versión, calcula importes e IVA en servidor y permite aprobar una versión sin editarla después. La aprobación registra el cambio en la misma transacción. No sustituye aún el presupuesto completo de la fase 2 ni sus parámetros contractuales.

Verificación local: contratos y tipos del backend correctos; 80 pruebas correctas en 21 archivos; tipos y exportación web correctos. La integración cubre validación, permisos, aislamiento, reversión y conservación de importes. No se verificó la interacción en navegador.

Pendiente: capítulos, edición y copia de versiones, estado vigente/obsoleto, explosión de insumos, importación Excel, controles de unidades y conciliación con avance. La fórmula del APU sigue pendiente de validación. No usar para operaciones contractuales.

## Interfaz beta de avances parciales

En `feat/fase-05-beta-visual` se conectaron la bitácora desde Obras, el directorio de almacenes y una pantalla de unidades, configuración de insumos, conceptos y versiones de APU. La pantalla advierte que los saldos por almacén aún no están implementados y que la fórmula del APU requiere validación.

Verificación local: tipos y exportación web correctos; suite de backend: 79 pruebas correctas en 21 archivos. No se verificó la interacción en navegador ni se ha desplegado esta rama. Las fases 1 a 5 siguen incompletas; faltan presupuestos, movimientos por almacén, estimaciones, subcontratos operativos, personal y maquinaria.

## Inicio anticipado de fase 5

Por solicitud del dueño se inició el bloque 5.1 en `feat/fase-05-subcontratos-personal`: el directorio admite subcontratistas, especialidad y contacto, con filtro por tipo en servidor e interfaz. La baja de contactos ahora desactiva el registro; los contactos antiguos sin indicador se consideran activos.

Verificación local: contratos y tipos del backend correctos; backend: 79 pruebas correctas en 21 archivos; tipos y exportación web correctos. La interacción visual no se verificó en navegador.

Faltan los subcontratos, personal, asistencia, raya, maquinaria y los costos reales. No se implementó la reactivación de contactos desde la interfaz. Las fases anteriores siguen abiertas y esta fase no está terminada.

## Inicio anticipado de fase 4

Por solicitud del dueño se inició el bloque 4.6 en `feat/fase-04-control-obra`: bitácora de obra con entradas de solo creación, consulta paginada, filtros y acceso por obra. Compilación de contratos y tipos del backend correctos; suite del backend: 78 pruebas correctas en 20 archivos, incluida integración de permisos e inmutabilidad HTTP.

La fase 4 continúa pendiente: faltan programa, estimaciones, generadores, contratos y demás bloques; la bitácora aún no tiene interfaz. Las fases anteriores siguen abiertas.

## Inicio anticipado de fase 3

El dueño solicitó continuar con la fase 3 antes del cierre de las anteriores. La rama `feat/fase-03-compras-almacen` parte de la beta de fase 2. Se inició el catálogo de almacenes centrales y de obra: el administrador crea registros y las consultas de usuarios con acceso limitado se restringen a sus obras asignadas.

Verificación local: compilación de contratos y tipos del backend correctos; `pnpm --filter @erp/backend test`: 77 pruebas correctas en 20 archivos, con prueba de roles, validación y aislamiento entre empresas y obras.

Este catálogo todavía no participa en los saldos ni en los movimientos existentes. Están pendientes la migración idempotente, la compatibilidad de ventas y compras, costos, movimientos por almacén y la interfaz. No considerar terminado el bloque 3.1 ni usar el catálogo como control de existencias.

## Inicio anticipado de fase 2

El dueño autorizó implementar los cimientos necesarios de unidades e insumos y continuar con la fase 2. En la rama `feat/fase-02-presupuestos-apu` se añadió la creación y consulta paginada de unidades por empresa, la configuración de tipo, unidad y costo de referencia de productos existentes y el cálculo provisional de APU en el servidor. La fórmula de Q-003 sigue pendiente de validación del negocio.

Verificación local: compilación de contratos y tipos del backend correctos; `pnpm --filter @erp/backend test`: 75 pruebas correctas en 20 archivos, con caso golden y pruebas de permisos, validación y aislamiento de empresa.

Se añadió la creación y consulta de conceptos y versiones de APU, con costos guardados como instantáneas y una versión vigente por concepto. La creación del número de versión y del APU usa una transacción. La suite completa del backend pasó con 76 pruebas en 20 archivos; la integración comprueba versiones simultáneas, reversión, aislamiento y conservación de costos anteriores.

Avance parcial: no se implementaron todavía el catálogo completo ni las semillas de unidades, migración de insumos, validación de unidades en stock/compras, básicos anidados de APU, presupuestos o interfaz. Falta implementar `controlaInventario` en las operaciones heredadas de inventario. No considerar estos bloques terminados ni usar esta beta para operaciones reales.

## Inicio anticipado de la beta de fase 1

El dueño autorizó iniciar la fase 1 antes del cierre de la fase 0. La rama `feat/fase-01-beta-base` parte del bloque 0.9 y no incluye los cambios de auditoría aún no confirmados en la otra copia de trabajo.

El bloque 1.1 está **en curso**: se incorporaron los roles al contrato, asignaciones de usuarios a obras, filtrado del listado y control de edición por asignación. El administrador puede crear o actualizar asignaciones desde la API. Los roles heredados se mantienen en el contrato.

Comprobación local: `pnpm --filter @erp/contracts build` y `pnpm --filter @erp/backend typecheck` correctos; `pnpm --filter @erp/backend test`: 72 pruebas correctas en 18 archivos, incluida integración con réplica MongoDB para permisos y aislamiento de empresa.

La interfaz permite asignar personas activas desde Obras, seleccionar los nuevos roles al crear usuarios y acceder a Obras desde el menú según el rol. `pnpm --filter @erp/web-mobile typecheck` y `pnpm --filter @erp/web-mobile build` terminaron correctamente; no se verificó la interacción en navegador.

Pendiente para 1.1: migración idempotente de roles, matriz completa de permisos, consulta y retirada de asignaciones desde la interfaz, cobertura completa de roles y reconciliación con la auditoría del bloque 0.10. Los roles nuevos todavía no habilitan todos los módulos existentes. La fase no está terminada ni lista para producción.

**Corte del 29 de noviembre de 2026.** Se implementaron y verificaron localmente los bloques 0.1 a 0.9. GitHub muestra nueve PR abiertos, sin decisión de revisión registrada. Cada PR parte de la rama del bloque anterior. El #1 parte de la rama predeterminada de este repositorio, `feat/rediseno-visual`. La fase 0 sigue en curso.

## Verificación inicial del bloque 0.1

| Comando | Resultado | Fallos heredados |
|---|---|---|
| `pnpm --filter @erp/contracts build` | OK, salida 0 | Ninguno |
| `pnpm --filter @erp/backend typecheck` | OK, salida 0 | Ninguno |
| `pnpm --filter @erp/backend test` | OK, 17/17 pruebas, 6 archivos | Ninguno |
| `pnpm --filter @erp/web-mobile typecheck` | OK, salida 0 | Ninguno |
| `pnpm --filter @erp/web-mobile build` | OK, Expo exportó dist | Ninguno |

## Estado por fase

| Fase | Nombre | Estado | PR | Revisado por |
|---|---|---|---|---|
| 0 | Estabilizar base | en curso | #1–#9 | Pendiente |
| 1 | Base de construcción | pendiente | | |
| 2 | Presupuestos y APU | pendiente | | |
| 3 | Compras y almacén por obra | pendiente | | |
| 4 | Control de obra y estimaciones | pendiente | | |
| 5 | Subcontratos, personal y maquinaria | pendiente | | |
| 6 | Finanzas y contabilidad | pendiente | | |
| 7 | Reportes y tableros | pendiente | | |
| 8 | Producción | pendiente | | |

## Bloques implementados y evidencia

Todos los bloques de la tabla corresponden al 29 de noviembre de 2026. La columna de pruebas muestra el resultado de la suite completa del backend al cerrar cada bloque.

| Bloque | Resultado | Pruebas | Evidencia específica | PR |
|---|---|---:|---|---|
| 0.1 | Diagnóstico inicial del commit 43ae480. Inventario de módulos y hallazgos con archivo y línea en [BASELINE.md](BASELINE.md). | 17/17 | Compilación de contratos, tipos del backend y web, pruebas y exportación Expo. | [#1](https://github.com/fernandopalaciospluma17-design/Proyecto_App_ERP-main/pull/1) |
| 0.2 | Retiro de la tienda pública y de las imágenes de producto. Se conservaron los enlaces firmados y PUBLIC_API_URL. | 23/23 | Las rutas retiradas devuelven 404. En Edge, un enlace antiguo abrió el acceso normal al ERP. | [#2](https://github.com/fernandopalaciospluma17-design/Proyecto_App_ERP-main/pull/2) |
| 0.3 | La baja de un producto con stock o movimientos conserva su saldo e historial. Solo se elimina el producto vacío sin movimientos. | 29/29 | Seis casos con MongoDB cubren historial, productos heredados, permisos, aislamiento por empresa, concurrencia y reversión. | [#3](https://github.com/fernandopalaciospluma17-design/Proyecto_App_ERP-main/pull/3) |
| 0.4 | Facturación decimal por línea con cantidades a cuatro decimales y precios de venta a dos. | 36/36 | Pruebas de redondeo y de persistencia en factura, asiento y salida de inventario. El PDF admite el importe guardado y el formato histórico. | [#4](https://github.com/fernandopalaciospluma17-design/Proyecto_App_ERP-main/pull/4) |
| 0.5 | Cobro y cancelación en una transacción. Al cancelar una factura pagada se conserva el ingreso y se genera un egreso equivalente. | 45/45 | Nueve casos de integración sobre caja. MongoDB creó el índice parcial cuya definición había fallado en 0.4. | [#5](https://github.com/fernandopalaciospluma17-design/Proyecto_App_ERP-main/pull/5) |
| 0.6 | Sesiones HS256 con usuario y roles revalidados en MongoDB, cabeceras de seguridad, límites por IP y máximo de 1 MiB de JSON. | 50/50 | Cinco casos nuevos verifican inicio de sesión, permisos vigentes, credenciales, respuestas 429 y 413. | [#6](https://github.com/fernandopalaciospluma17-design/Proyecto_App_ERP-main/pull/6) |
| 0.7 | Búsqueda literal en los ocho campos de productos, contactos y facturas. Se conservan las coincidencias parciales y la búsqueda sin distinción de mayúsculas. | 54/54 | Una prueba unitaria y tres de integración HTTP con MongoDB verifican los signos literales, cada campo, el total, la paginación y el aislamiento entre dos empresas. | [#7](https://github.com/fernandopalaciospluma17-design/Proyecto_App_ERP-main/pull/7) |
| 0.8 | Paginación por empresa en ocho listados y contratos Zod compartidos para proyectos, compras, finanzas y equipo. Los indicadores incluyen todas las páginas. | 67/67 | Cuatro pruebas de contratos y nueve casos HTTP con MongoDB. En Edge se comprobó el avance y regreso de página en seis pantallas con respuestas simuladas. | [#8](https://github.com/fernandopalaciospluma17-design/Proyecto_App_ERP-main/pull/8) |
| 0.9 | Folios de compra consecutivos por empresa, serie y año. La orden y el contador se guardan en una sola transacción. | 71/71 | Veinte altas HTTP simultáneas recibieron los primeros veinte números sin huecos. Un fallo de guardado dejó el siguiente folio disponible. | [#9](https://github.com/fernandopalaciospluma17-design/Proyecto_App_ERP-main/pull/9) |

## Comprobación del bloque 0.7

| Comando | Resultado local |
|---|---|
| `pnpm --filter @erp/contracts build` | Salida 0 |
| `pnpm --filter @erp/backend typecheck` | Salida 0 |
| `pnpm --filter @erp/backend test` | 54 pruebas correctas en 14 archivos |
| `pnpm --filter @erp/web-mobile typecheck` | Salida 0 |
| `pnpm --filter @erp/web-mobile build` | Expo exportó la web a dist |

Inventario busca por nombre, SKU y código de barras. Contactos busca por nombre, correo y RFC. Ventas busca por número de factura y nombre del cliente. Los tres servicios escapan el texto una vez y usan el mismo filtro para resultados y conteo. Las expresiones de los scripts de semillas emplean prefijos fijos. La comprobación de la baja de inventario construye su patrón con el identificador del producto leído de MongoDB.

## Comprobación del bloque 0.8

| Verificación local | Resultado |
|---|---|
| `pnpm --filter @erp/contracts build` | Salida 0 |
| `pnpm --filter @erp/backend typecheck` | Salida 0 |
| `pnpm --filter @erp/backend test` | 67 pruebas correctas en 16 archivos |
| `pnpm --filter @erp/web-mobile typecheck` | Salida 0 |
| `pnpm --filter @erp/web-mobile build` | Expo exportó la web a dist |

La API devuelve una página vacía al superar la última página y responde 422 para un límite de 1000. Los conteos se restringen a la empresa y el orden desempata por ID. Los importes y conteos de los indicadores se calculan para el conjunto completo. La interfaz solicita 20 filas por página en los seis módulos actualizados.

## Comprobación del bloque 0.9

Compilaron los contratos compartidos y pasó el chequeo de tipos del backend. Vitest ejecutó 71 pruebas en 17 archivos, todas correctas. Las cuatro pruebas nuevas usan una réplica local de MongoDB y cubren concurrencia, reversión, aislamiento de empresa, separación de series y años, permisos y uso obligatorio de una transacción. La prueba de concurrencia inició con un contador vacío y comparó los veinte folios devueltos por la API con la secuencia esperada.

Las órdenes nuevas usan el año de America/Mexico_City, zona predeterminada del ERP. La configuración individual de zona horaria corresponde a una fase posterior. No se renumeraron órdenes anteriores ni se migró la numeración de facturas.

## Decisiones de implementación y pendientes

- **Tienda e inventario.** La migración opcional de fotos históricas quedó sin ejecutar. Los productos anteriores a la introducción de `isActive` se consideran activos. El catálogo admite `includeInactive=true`.
- **Facturación.** Las facturas históricas conservan el cálculo de presentación anterior cuando falta el total de línea. La descarga completa del PDF quedó sin verificar en el bloque 0.4.
- **Caja.** Para una factura pagada cuyo ingreso falta, el sistema usa la fecha de cobro guardada. Si también falta la fecha o el movimiento existente difiere del importe, se requiere conciliación. La creación del índice se verificó en una réplica local.
- **Sesiones.** Los cambios de roles y estado se consultan sin caché. Los límites predeterminados por IP y por instancia son 600 solicitudes por minuto y 20 en autenticación. La configuración de proxies depende del entorno de despliegue.
- **Revisión y despliegue.** Sigue pendiente la integración de los nueve PR. La evidencia registrada corresponde al entorno local. No se realizaron despliegues durante estos bloques.

## Siguiente bloque

El **0.10** abarca la auditoría de operaciones. Después siguen 0.11 (infraestructura de pruebas y CI) y 0.12 (datos de ejemplo y README). Estos bloques y el cierre de la fase siguen pendientes.
