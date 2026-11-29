# Baseline del bloque 0.1

Revisión del commit `43ae480` el 29 de noviembre de 2026. Windows, Node 24.15.0 y pnpm 9.15.0. Instalación con `--frozen-lockfile`. Las cinco verificaciones y sus resultados están en [PROGRESO.md](PROGRESO.md). Vitest ejecutó seis archivos de pruebas. La integración con MongoDB real quedó sin verificar.

## Hallazgos

Rutas relativas a `apps/backend/src/`. Las observaciones provienen de lectura del código. Se conservaron los datos y el comportamiento de la aplicación.

| Área | Hallazgo | Archivo y línea |
|---|---|---|
| Inventario | La eliminación física del producto también elimina sus saldos y movimientos históricos. Prioridad para el bloque 0.3. | `modules/inventory/inventory.service.ts:144`, `:147`, `:148` |
| Tienda | La aplicación monta la tienda antes de autenticar. La consulta de imagen selecciona el producto por ID. La tienda recibe pedidos públicos. D-02 prevé retirarla en 0.2. | `app.ts:49`, `app.ts:52`, `modules/store/store.routes.ts:89`, `:139` |
| Documentos | La descarga verifica la firma y el alcance. Comprueba el formato para exportaciones y el ID para facturas. La consulta de factura incluye la empresa del token. | `modules/documents/documents.routes.ts:34`, `:35`, `:65`, `:70` |
| Exportaciones | El enlace firmado dura cinco minutos y usa PUBLIC_API_URL. La exportación carga cuatro colecciones de la empresa en memoria. El consumo crece con el volumen. | `modules/exports/export.routes.ts:12`, `:16`, `:21`, `modules/exports/export.service.ts:25` |
| Tablero | El resumen carga todos los productos y saldos de la empresa para calcular indicadores. | `modules/dashboard/dashboard.routes.ts:33`, `:34` |
| Datos de muestra | Solo el administrador inicia la carga. Productos, saldos, movimientos y contactos se escriben en operaciones separadas. Un fallo intermedio puede dejar datos parciales. | `modules/setup/setup.routes.ts:8`, `modules/setup/sample-data.service.ts:77`, `:91`, `:109`, `:111` |
| Actividad | La vista administrativa filtra por empresa y devuelve hasta 150 registros sin paginación. | `modules/activity/activity.routes.ts:8`, `:10` |
| Auditoría | El middleware oculta campos sensibles por nombre y escribe el evento después de responder. La promesa de escritura carece de manejo local de errores. | `core/middlewares/audit.middleware.ts:7`, `:12`, `:14`, `modules/audit/audit.model.ts:2` |
| Contactos | La consulta pagina por empresa. El borrado elimina físicamente el contacto. | `modules/contacts/contacts.service.ts:22`, `:32`, `:58` |
| Configuración | El esquema exige conexión Mongo y clave JWT de al menos 32 caracteres. PUBLIC_API_URL tiene valor local por defecto y también se usa fuera de la tienda. | `config/env.ts:6`, `:7`, `:12`, `modules/exports/export.routes.ts:21` |
| Usuario | El correo es único globalmente. El modelo asigna admin como rol por defecto si el llamador omite los roles. | `modules/auth/user.model.ts:5`, `:8` |
| Factura | El índice único combina empresa y número. Otro índice cubre empresa y fecha de emisión. | `modules/sales/invoice.model.ts:40`, `:41` |
| Producto | El SKU es único por empresa. El modelo conserva los campos de imagen previstos para retiro y carece de indicador de activo. | `modules/inventory/product.model.ts:2`, `:3` |

## Búsquedas solicitadas

Búsqueda textual en `apps/backend/src`, incluidos los scripts de mantenimiento. Las referencias agrupan coincidencias del mismo uso.

| Patrón | Resultado | Archivo y línea |
|---|---|---|
| `$regex` | Contactos, inventario y ventas pasan la búsqueda directamente al filtro. La tienda escapa metacaracteres antes de construir el patrón. Las semillas usan prefijos de prueba. | `modules/contacts/contacts.service.ts:25`, `modules/inventory/inventory.service.ts:68`, `modules/sales/sales.service.ts:133`, `modules/store/store.routes.ts:58`, `:70`, `scripts/seed-test-data.ts:236`, `:364`, `:484` |
| `deleteMany` | Además del borrado operativo de saldos y movimientos, el script de limpieza elimina datos por ID o prefijo de prueba sin filtrar explícitamente por empresa. | `modules/inventory/inventory.service.ts:147`, `:148`, `scripts/clean-test-data.ts:22`, `:25–31` |
| `Date.now()` | Compras y pedidos de tienda lo usan en números de documento. Los demás usos corresponden a verificación de correo, versión de imagen y semillas. | `modules/purchases/purchases.routes.ts:45`, `modules/store/store.routes.ts:159`, `modules/auth/auth.routes.ts:132`, `:135`, `modules/inventory/inventory.service.ts:25`, `scripts/seed-test-data.ts:70`, `:332`, `:563` |
| `limit(100)` | Compras, proyectos y movimientos de caja devuelven una ventana fija de los últimos 100 registros. | `modules/purchases/purchases.routes.ts:24`, `modules/projects/projects.routes.ts:18`, `modules/finance/finance.routes.ts:20` |
| `req.body.tenantId` | Cero coincidencias literales. Esta comprobación cubre únicamente esa forma de acceso. | Todo `apps/backend/src` |
