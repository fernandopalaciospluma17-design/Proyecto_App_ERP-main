# PROGRESO — fuente de verdad del avance

Reglas: solo Codex (o quien implemente) edita este archivo, **al cerrar un bloque**, con evidencia. Un bloque sin evidencia no cuenta como terminado. Estados: `pendiente`, `en curso`, `terminado`, `bloqueado`.

## Baseline (llenar en el bloque 0.1)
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
| 0 | Estabilizar base | en curso | | |
| 1 | Base de construcción | pendiente | | |
| 2 | Presupuestos y APU | pendiente | | |
| 3 | Compras y almacén por obra | pendiente | | |
| 4 | Control de obra y estimaciones | pendiente | | |
| 5 | Subcontratos, personal y maquinaria | pendiente | | |
| 6 | Finanzas y contabilidad | pendiente | | |
| 7 | Reportes y tableros | pendiente | | |
| 8 | Producción | pendiente | | |

## Bloques cerrados
Formato: `- [fase.bloque] fecha — PR #n — evidencia (comandos y resultado resumido) — pendientes/riesgos`

- [0.1] 2026-11-29 — [PR #1](https://github.com/fernandopalaciospluma17-design/Proyecto_App_ERP-main/pull/1) — Cinco verificaciones correctas sobre 43ae480. Informe en [BASELINE.md](BASELINE.md). Pendiente la revisión del PR.
- [0.2] 2026-11-29 — [PR #2](https://github.com/fernandopalaciospluma17-design/Proyecto_App_ERP-main/pull/2) — Tienda pública retirada. Compilación de contratos, tipos de backend y web, 23/23 pruebas y exportación Expo correctas. Edge mostró el acceso al ERP desde un enlace antiguo. Sin migración de datos. Pendiente de revisión.
- [0.3] 2026-11-29 — [PR #3](https://github.com/fernandopalaciospluma17-design/Proyecto_App_ERP-main/pull/3) — Baja segura de productos. Compilación de contratos, tipos de backend y web, 29/29 pruebas y exportación Expo correctas. Seis pruebas de integración con MongoDB local cubren historial, saldo, permisos, aislamiento, reversión y concurrencia. Pendiente de revisión.
- [0.4] 2026-11-29 — [PR #4](https://github.com/fernandopalaciospluma17-design/Proyecto_App_ERP-main/pull/4) — Cálculo decimal de facturas por línea. Compilaron contratos y web, pasaron ambos chequeos de tipos y 36/36 pruebas. La réplica local confirmó factura, asiento y movimiento. Pendiente de revisión. En 0.5, revisar el índice parcial de caja: MongoDB 7.0.24 rechazó la expresión de desigualdad sobre sourceId al crear el índice.

- [0.5] 2026-11-29 — [PR #5](https://github.com/fernandopalaciospluma17-design/Proyecto_App_ERP-main/pull/5) — Cobros y cancelaciones transaccionales. Compilaron contratos, pasó el chequeo de tipos del backend y pasaron 45/45 pruebas. Nueve casos nuevos de integración en MongoDB local verificaron compensación, concurrencia, reversión y creación del índice de caja pendiente del bloque 0.4. Pendiente de revisión.
- [0.6] 2026-11-29 — [PR #6](https://github.com/fernandopalaciospluma17-design/Proyecto_App_ERP-main/pull/6) — Sesiones revalidadas en MongoDB, HS256, cabeceras, límites de solicitudes y JSON de 1 MiB. Compilaron contratos, pasó el chequeo de tipos del backend y pasaron 50/50 pruebas. Cinco casos nuevos de integración. Pendiente de revisión. Siguiente bloque previsto, 0.7.

## Decisiones tomadas durante la implementación
Formato: `- fecha — fase.bloque — decisión — motivo`

(vacío)
