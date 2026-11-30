# Nodara ERP

ERP multiplataforma con una API Express y MongoDB Atlas, contratos Zod compartidos y una aplicacion Expo para Android y web.

## Requisitos

- Node.js 20 o superior (recomendado: Node.js 22 LTS).
- pnpm 9.15.0 mediante Corepack.
- Una cadena de conexion de MongoDB Atlas.
- Para probar en Android: Expo Go desde Google Play y el celular en la misma red Wi-Fi que la computadora.

## Preparacion local

```bash
corepack enable
pnpm install
```

1. Copia `apps/backend/.env.example` a `apps/backend/.env` y completa `MONGODB_URI` y un `JWT_SECRET` de al menos 32 caracteres.
2. Copia `apps/web-mobile/.env.example` a `apps/web-mobile/.env`.
3. En `EXPO_PUBLIC_API_URL`, usa la IP local de la computadora cuando abras la aplicacion desde un celular. `localhost` en el telefono apunta al propio telefono.

## Ejecutar la API

```bash
pnpm --filter @erp/contracts build
pnpm --filter @erp/backend dev
```

La API escucha en `0.0.0.0:3000`. Expone `GET /health` y rutas bajo `/api`. Las rutas protegidas requieren `Authorization: Bearer <jwt>` y `x-tenant-id`.

## Probar en un Android fisico con Expo Go

1. Instala **Expo Go** desde Google Play.
2. Inicia la API como se indica arriba.
3. En otra terminal ejecuta:

```bash
pnpm --filter @erp/web-mobile start
```

4. Escanea el codigo QR con Expo Go.
5. Si Windows solicita acceso al firewall, permite Node.js en redes privadas.

Si el celular no puede alcanzar la computadora, confirma que ambos estan en la misma Wi-Fi, que `EXPO_PUBLIC_API_URL` usa la IP LAN correcta y que el puerto 3000 esta permitido en la red privada. La aplicacion necesita acceso a la API para cargar y modificar datos.

## Generar un APK instalable

```bash
cd apps/web-mobile
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview
```

El perfil `preview` genera un APK para pruebas internas. Android puede pedir permiso para instalar aplicaciones desde el navegador. El perfil `production` genera el artefacto para Google Play:

```bash
npx eas-cli@latest build -p android --profile production
```

Para produccion, configura `EXPO_PUBLIC_API_URL` con una URL HTTPS publica de la API. No incrustes `MONGODB_URI` ni `JWT_SECRET` en la aplicacion movil: solo pertenecen al servidor.

## Despliegue de produccion

La configuracion de Render esta en `render.yaml`; compila los contratos y el backend desde la raiz del monorepo y utiliza `/health` como comprobacion de disponibilidad. Configura los secretos `MONGODB_URI`, `JWT_SECRET` y `RESEND_API_KEY` directamente en Render.

La API publica configurada para produccion es `https://proyecto-app-erp-main.onrender.com`. `PUBLIC_API_URL` debe contener esa URL sin `/api`; Render tambien limita `CORS_ORIGINS` al origen web `https://proyecto-app-erp-main.fernandopalaciospluma17.workers.dev`. El remitente de verificacion es `Nodara <onboarding@resend.dev>`.

Cloudflare Pages usa el build `corepack pnpm install --frozen-lockfile && corepack pnpm --filter @erp/contracts build && corepack pnpm --filter @erp/web-mobile build` y el directorio de salida `apps/web-mobile/dist`. Define `EXPO_PUBLIC_API_URL=https://proyecto-app-erp-main.onrender.com` como variable de build; el cliente añade `/api` si hace falta y consulta `/health` en la raiz del servicio.

## Verificacion

```bash
pnpm --filter @erp/backend test
pnpm --filter @erp/backend typecheck
pnpm --filter @erp/web-mobile typecheck
pnpm --filter @erp/web-mobile build
```

## Estado funcional

La interfaz responsive de Android y web comparte autenticacion y datos reales por empresa. Incluye:

- registro, confirmacion de correo, bienvenida e inicio de sesion;
- tablero con ventas, cuentas por cobrar, inventario y contactos;
- alta, edición y baja de productos. La baja conserva existencias y movimientos históricos. Solo se elimina un producto vacío sin movimientos. El catálogo incluye los productos inactivos al consultar `GET /api/inventory/products?includeInactive=true`;
- alta y edicion de clientes y proveedores;
- emisión, cobro y cancelación de facturas. El cobro registra un único ingreso. Cancelar una factura pagada conserva el ingreso y genera un egreso equivalente en la misma transacción que la reposición de inventario y el asiento de reversión;
- carga idempotente de datos iniciales por empresa (1,000 productos, 1,000 clientes, existencias y facturas de ejemplo);
- generacion de facturas PDF mediante enlaces firmados de corta duracion;
- exportacion completa de productos, contactos y facturas en PDF y Excel (`.xlsx`).

En inventario, contactos y ventas, la búsqueda encuentra fragmentos de texto sin distinguir mayúsculas de minúsculas. Los puntos, asteriscos, paréntesis y otros signos se buscan tal como se escriben.

La API calcula cada factura con cantidades a cuatro decimales y precios de venta a dos. Redondea por separado la base y el IVA de cada renglón al centavo más próximo, con las mitades hacia afuera de cero. Los totales de la factura son la suma de esos importes. Los secretos de MongoDB, JWT y Resend permanecen exclusivamente en el backend.

Las cuentas nuevas reciben los datos iniciales al confirmar su correo. En una cuenta existente, el administrador puede cargarlos desde **Dashboard > Datos y exportaciones > Cargar datos iniciales**. La misma seccion contiene las descargas PDF y Excel; sus enlaces firmados vencen despues de cinco minutos.

### Sesión y límites de solicitudes

La API verifica los tokens de sesión con HS256 y consulta en MongoDB la empresa, el estado y los roles vigentes del usuario en cada solicitud protegida. Acepta cuerpos JSON de hasta 1 MiB.

Por defecto, cada instancia admite 600 solicitudes por IP en una ventana de 60 segundos y hasta 20 de ellas en `/api/auth`. Los valores se configuran con `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS` y `AUTH_RATE_LIMIT_MAX`. Una respuesta 429 incluye `Retry-After`. Los contadores residen en memoria en cada instancia.

`TRUST_PROXY_HOPS` vale 0 para conexiones directas. Detrás de un proxy inverso, configúralo con el número de saltos de confianza solo si todas las conexiones llegan por esa misma ruta y el proxy controla la cabecera de IP reenviada.

### Paginación de la API

Los listados de productos, contactos, facturas, compras, proyectos, movimientos de caja, equipo y actividad aceptan `page` desde 1 y `limit` entre 1 y 100. La respuesta incluye `meta.page`, `meta.limit`, `meta.total` y `meta.totalPages`. Una página posterior a la última devuelve una lista vacía. Un límite fuera del rango devuelve HTTP 422.

Por ejemplo, `GET /api/projects?page=2&limit=20` devuelve los siguientes 20 proyectos de la empresa si existen. En caja, `data.items` contiene los movimientos de la página y `data.summary` muestra los totales de la empresa. Las pantallas permiten avanzar o retroceder sin volver a cargar el catálogo completo.

### Folios de órdenes de compra

Al guardar una orden nueva, la API asigna un folio como `OC-2026-000001`. Cada empresa tiene su propio consecutivo anual para la serie `OC`. El año corresponde a la zona `America/Mexico_City`. MongoDB confirma juntos el avance del contador y la orden. Si la transacción se revierte, el siguiente intento puede usar ese número. Las órdenes anteriores conservan su folio original.
