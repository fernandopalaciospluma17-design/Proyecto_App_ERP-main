import { getApiBaseUrl } from './api.client';
import type { AuthSession } from './auth.client';

type ApiEnvelope<T> = {
  success: boolean;
  summary?: Record<string, number>;
  data?: T;
  error?: string;
  details?: Array<{ field?: string; message: string }>;
  meta?: { page?: number; limit?: number; total?: number; totalPages?: number };
};

export class ErpApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'ErpApiError';
  }
}

export type DashboardSummary = {
  salesToday: number;
  invoicesToday: number;
  salesThisMonth: number;
  invoicesThisMonth: number;
  receivables: number;
  pendingInvoices: number;
  products: number;
  lowStock: number;
  outOfStock: number;
  inventoryValue: number;
  customers: number;
  suppliers: number;
  recentInvoices: Array<Pick<InvoiceRecord, 'id' | 'number' | 'total' | 'status' | 'issuedAt'> & { customer: string }>;
};

export type ProductRecord = {
  isActive: boolean;
  id: string;
  sku: string;
  barcode: string;
  name: string;
  costo: number;
  precio: number;
  stockMinimo: number;
  currentStock: number;
};

export type ContactRecord = {
  id: string;
  name: string;
  type: 'Cliente' | 'Proveedor' | 'Subcontratista';
  taxId: string;
  email: string;
  phone: string;
  contacto?: string;
  especialidad?: string;
};

export type InvoiceRecord = {
  id: string;
  number: string;
  customer: { id: string; name: string; taxId?: string };
  items: Array<{ productId: string; sku: string; description: string; quantity: number; unitPrice: number; taxRate: number }>;
  subtotal: number;
  impuestos: number;
  total: number;
  issuedAt: string;
  status: 'pending' | 'paid' | 'cancelled';
};

export type NewProduct = Omit<ProductRecord, 'id' | 'isActive' | 'currentStock'> & { initialStock: number };
export type NewContact = Omit<ContactRecord, 'id'>;
export type NewInvoice = {
  number: string;
  customer: { id: string; name: string; taxId?: string };
  items: Array<{ productId: string; sku: string; quantity: number; taxRate: number }>;
  issuedAt: string;
};

export type PageResult<T> = { summary?: Record<string, number>; items: T[]; page: number; total: number; totalPages: number };
export type PurchaseRecord = { id: string; number: string; supplier: { id: string; name: string }; items: Array<{ productId: string; sku: string; description: string; quantity: number; unitCost: number }>; total: number; status: 'draft' | 'ordered' | 'received' | 'cancelled'; expectedAt?: string; createdAt: string };
export type FinanceRecord = { id: string; type: 'income' | 'expense'; category: string; concept: string; amount: number; occurredAt: string };
export type FinanceData = { items: FinanceRecord[]; summary: { income: number; expense: number; balance: number } };
export type ProjectRecord = { id: string; name: string; client: string; description: string; status: 'planned' | 'active' | 'completed' | 'paused'; budget: number; progress: number; dueAt?: string };
export type BitacoraRecord = { id: string; tipo: 'avance' | 'incidencia' | 'instruccion' | 'visita' | 'clima' | 'otro'; texto: string; fechaHecho: string; urlEvidencia?: string };
export type AlmacenRecord = { id: string; nombre: string; tipo: 'central' | 'obra'; obraId?: string | null };
export type UnidadRecord = { id: string; clave: string; nombre: string; decimales: number };
export type ConceptoRecord = { id: string; clave: string; descripcion: string; unidadId: string; apuVigenteId?: string | null };
export type ApuRecord = { id: string; version: number; precioUnitario: number; costoDirecto: number };
export type ApuParametros = { herramientaPctMO: number; indirectoPct: number; financiamientoPct: number; utilidadPct: number; cargosAdicionalesPct: number };
export type PresupuestoRecord = { id: string; version: number; estado: 'borrador' | 'aprobado'; subtotal: number; iva: number; total: number; partidas: { clave: string; descripcion: string; cantidad: number; precioUnitario: number; importe: number }[] };
export type TeamUser = { id: string; name: string; email: string; roles: string[]; isActive: boolean; createdAt: string };
export type ActivityRecord = { id: string; userId: string; userName: string; action: string; resource: string; statusCode: number; timestamp: string };

async function requestEnvelope<T>(session: AuthSession, path: string, init?: RequestInit): Promise<ApiEnvelope<T> & { data: T }> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
        'X-Tenant-Id': session.user.tenantId,
        ...(init?.headers ?? {})
      }
    });
  } catch {
    throw new ErpApiError('No fue posible conectar con Nodara ERP.', 0);
  }

  const payload = await response.json().catch(() => null) as ApiEnvelope<T> | null;
  if (!response.ok || !payload?.success || payload.data === undefined) {
    const detail = payload?.details?.[0]?.message;
    throw new ErpApiError(detail ?? payload?.error ?? 'La operación no pudo completarse.', response.status);
  }
  return { ...payload, data: payload.data };
}

async function request<T>(session: AuthSession, path: string, init?: RequestInit): Promise<T> {
  return (await requestEnvelope<T>(session, path, init)).data;
}

function pageResult<T>(items: T[], meta: ApiEnvelope<unknown>['meta'], summary?: Record<string, number>): PageResult<T> {
  return { items, summary, page: meta?.page ?? 1, total: meta?.total ?? items.length, totalPages: meta?.totalPages ?? 1 };
}

async function requestPage<T>(session: AuthSession, path: string): Promise<PageResult<T>> {
  const payload = await requestEnvelope<T[]>(session, path);
  return pageResult(payload.data, payload.meta, payload.summary);
}

async function getEveryPage<T>(session: AuthSession, path: string): Promise<T[]> {
  const first = await requestPage<T>(session, `${path}${path.includes('?') ? '&' : '?'}page=1&limit=100`);
  if (first.totalPages <= 1) return first.items;
  const remaining = await Promise.all(Array.from({ length: first.totalPages - 1 }, (_, index) => requestPage<T>(session, `${path}${path.includes('?') ? '&' : '?'}page=${index + 2}&limit=100`)));
  return [first, ...remaining].flatMap((page) => page.items);
}

export const getDashboard = (session: AuthSession) => request<DashboardSummary>(session, '/dashboard/summary');
export const getProductPage = (session: AuthSession, page = 1, search = '') => requestPage<ProductRecord>(session, `/inventory/products?page=${page}&limit=100&search=${encodeURIComponent(search)}`);
export const getProducts = (session: AuthSession) => getEveryPage<ProductRecord>(session, '/inventory/products');
export const createProduct = (session: AuthSession, product: NewProduct) => request<ProductRecord>(session, '/inventory/products', { method: 'POST', body: JSON.stringify(product) });
export const updateProduct = (session: AuthSession, id: string, product: Partial<NewProduct>) => request<ProductRecord>(session, `/inventory/products/${id}`, { method: 'PATCH', body: JSON.stringify(product) });
export const deleteProduct = (session: AuthSession, id: string) => request<{ id: string; name: string }>(session, `/inventory/products/${id}`, { method: 'DELETE' });
export const adjustProductStock = (session: AuthSession, id: string, quantity: number, reason: string) => request<ProductRecord>(session, `/inventory/products/${id}/adjust-stock`, { method: 'POST', body: JSON.stringify({ quantity, reason }) });
export const getContactPage = (session: AuthSession, page = 1, search = '', type?: ContactRecord['type']) => requestPage<ContactRecord>(session, `/contacts?page=${page}&limit=100&search=${encodeURIComponent(search)}${type ? `&type=${encodeURIComponent(type)}` : ''}`);
export const getContacts = (session: AuthSession) => getEveryPage<ContactRecord>(session, '/contacts');
export const createContact = (session: AuthSession, contact: NewContact) => request<ContactRecord>(session, '/contacts', { method: 'POST', body: JSON.stringify(contact) });
export const updateContact = (session: AuthSession, id: string, contact: Partial<NewContact>) => request<ContactRecord>(session, `/contacts/${id}`, { method: 'PATCH', body: JSON.stringify(contact) });
export const deleteContact = (session: AuthSession, id: string) => request<{ id: string; name: string; type: ContactRecord['type'] }>(session, `/contacts/${id}`, { method: 'DELETE' });
export const getInvoices = (session: AuthSession, page = 1) => requestPage<InvoiceRecord>(session, `/sales/invoices?page=${page}&limit=20`);
export const createInvoice = (session: AuthSession, invoice: NewInvoice) => request<InvoiceRecord>(session, '/sales/invoices', { method: 'POST', body: JSON.stringify(invoice) });
export const setInvoiceStatus = (session: AuthSession, id: string, status: 'paid' | 'cancelled') => request<InvoiceRecord>(session, `/sales/invoices/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
export const getInvoiceDocumentLink = (session: AuthSession, id: string) => request<{ url: string; expiresInSeconds: number }>(session, `/sales/invoices/${id}/document-link`, { method: 'POST' });
export const seedSampleData = (session: AuthSession) => request<{ products: number; contacts: number; customers: number; invoices: number; message: string }>(session, '/setup/sample-data', { method: 'POST' });
export const getDataExportLink = (session: AuthSession, format: 'pdf' | 'xlsx') => request<{ url: string; expiresInSeconds: number }>(session, '/exports/link', { method: 'POST', body: JSON.stringify({ format }) });
export const getPurchases = (session: AuthSession, page = 1) => requestPage<PurchaseRecord>(session, `/purchases?page=${page}&limit=20`);
export const createPurchase = (session: AuthSession, input: { supplierId: string; expectedAt?: string; items: Array<{ productId: string; quantity: number; unitCost: number }> }) => request<PurchaseRecord>(session, '/purchases', { method: 'POST', body: JSON.stringify(input) });
export const setPurchaseStatus = (session: AuthSession, id: string, status: 'ordered' | 'received' | 'cancelled') => request<PurchaseRecord>(session, `/purchases/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
export async function getFinance(session: AuthSession, page = 1) {
  const { data, meta } = await requestEnvelope<FinanceData>(session, `/finance?page=${page}&limit=20`);
  return pageResult(data.items, meta, data.summary);
}
export const createFinanceMovement = (session: AuthSession, input: { type: 'income' | 'expense'; category: string; concept: string; amount: number; occurredAt: string }) => request<FinanceRecord>(session, '/finance', { method: 'POST', body: JSON.stringify(input) });
export const getProjects = (session: AuthSession, page = 1) => requestPage<ProjectRecord>(session, `/projects?page=${page}&limit=20`);
export const createProject = (session: AuthSession, input: Omit<ProjectRecord, 'id'>) => request<ProjectRecord>(session, '/projects', { method: 'POST', body: JSON.stringify(input) });
export const updateProject = (session: AuthSession, id: string, input: Partial<Omit<ProjectRecord, 'id'>>) => request<ProjectRecord>(session, `/projects/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
export const assignProjectUser = (session: AuthSession, projectId: string, userId: string, rolEnObra: string) => request(session, `/projects/${projectId}/team`, { method: 'POST', body: JSON.stringify({ userId, rolEnObra }) });
export const getBitacora = (session: AuthSession, projectId: string, page = 1) => requestPage<BitacoraRecord>(session, `/projects/${projectId}/bitacora?page=${page}&limit=20`);
export const createBitacora = (session: AuthSession, projectId: string, input: Omit<BitacoraRecord, 'id'>) => request<BitacoraRecord>(session, `/projects/${projectId}/bitacora`, { method: 'POST', body: JSON.stringify(input) });
export const getAlmacenes = (session: AuthSession, page = 1) => requestPage<AlmacenRecord>(session, `/almacenes?page=${page}&limit=20`);
export const createAlmacen = (session: AuthSession, input: { nombre: string; tipo: 'central' | 'obra'; obraId?: string }) => request<AlmacenRecord>(session, '/almacenes', { method: 'POST', body: JSON.stringify(input) });
export const getUnidades = (session: AuthSession, page = 1) => requestPage<UnidadRecord>(session, `/unidades?page=${page}&limit=20`);
export const createUnidad = (session: AuthSession, input: { clave: string; nombre: string; decimales: number }) => request<UnidadRecord>(session, '/unidades', { method: 'POST', body: JSON.stringify(input) });
export const configurarInsumo = (session: AuthSession, id: string, input: { unidadId: string; tipo: string; costoReferencia: number }) => request(session, `/inventory/products/${id}/insumo`, { method: 'PATCH', body: JSON.stringify(input) });
export const getConceptos = (session: AuthSession, page = 1) => requestPage<ConceptoRecord>(session, `/apu/conceptos?page=${page}&limit=20`);
export const createConcepto = (session: AuthSession, input: { clave: string; descripcion: string; unidadId: string; categoria: string }) => request<ConceptoRecord>(session, '/apu/conceptos', { method: 'POST', body: JSON.stringify(input) });
export const getApuVersiones = (session: AuthSession, id: string, page = 1) => requestPage<ApuRecord>(session, `/apu/conceptos/${id}/versiones?page=${page}&limit=20`);
export const createApuVersion = (session: AuthSession, id: string, input: { lineas: { insumoId: string; consumo: number }[]; parametros: ApuParametros }) => request<ApuRecord>(session, `/apu/conceptos/${id}/versiones`, { method: 'POST', body: JSON.stringify(input) });
export const activarApu = (session: AuthSession, conceptoId: string, apuId: string) => request(session, `/apu/conceptos/${conceptoId}/versiones/${apuId}/activar`, { method: 'POST' });
export const getPresupuestos = (session: AuthSession, projectId: string, page = 1) => requestPage<PresupuestoRecord>(session, `/projects/${projectId}/presupuestos?page=${page}&limit=20`);
export const createPresupuesto = (session: AuthSession, projectId: string, input: { partidas: { conceptoId: string; cantidad: number }[]; ivaPct: number }) => request<PresupuestoRecord>(session, `/projects/${projectId}/presupuestos`, { method: 'POST', body: JSON.stringify(input) });
export const aprobarPresupuesto = (session: AuthSession, projectId: string, id: string) => request<PresupuestoRecord>(session, `/projects/${projectId}/presupuestos/${id}/aprobar`, { method: 'POST' });
export const getTeam = (session: AuthSession, page = 1) => requestPage<TeamUser>(session, `/team?page=${page}&limit=20`);
export const createTeamUser = (session: AuthSession, input: { name: string; email: string; password: string; role: string }) => request<TeamUser>(session, '/team', { method: 'POST', body: JSON.stringify(input) });
export const updateTeamUser = (session: AuthSession, id: string, input: { role?: string; isActive?: boolean }) => request<TeamUser>(session, `/team/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
export const getActivity = (session: AuthSession, page = 1) => requestPage<ActivityRecord>(session, `/activity?page=${page}&limit=20`);
