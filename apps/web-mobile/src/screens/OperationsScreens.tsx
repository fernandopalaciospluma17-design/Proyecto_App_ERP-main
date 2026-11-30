import { usePagedList, PageControls } from './PagedList';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Card, ProgressBar, SectionTitle, StatusPill } from '../components/ui';
import { ChoiceRow, FormField, FormModal } from '../components/FormModal';
import type { AuthSession } from '../services/auth.client';
import {
  assignProjectUser, createBitacora, createFinanceMovement, createProject, createPurchase, createTeamUser, getActivity, getBitacora, getContacts, getFinance, getProducts, getProjects, getPurchases, getTeam,
  setPurchaseStatus, updateProject, updateTeamUser,
  type BitacoraRecord, type ContactRecord, type ProductRecord, type ProjectRecord, type TeamUser
} from '../services/erp.client';
import { colors, fontFamilies, radius, spacing, typography } from '../theme';
import { Feedback, messageFrom, MiniButton, money, ScreenHeading, shortDate, screenStyles } from './shared';
import { PresupuestoModal } from './PresupuestoModal';

const statusLabel = { draft: 'Borrador', ordered: 'Ordenada', received: 'Recibida', cancelled: 'Cancelada', planned: 'Planeado', active: 'Activo', completed: 'Completado', paused: 'Pausado' } as const;

function ModuleFeedback({ loading, error }: { loading: boolean; error: string }) {
  return <Feedback loading={loading} error={error} />;
}

export function PurchasesScreen({ session }: { session: AuthSession }) {
  const list = usePagedList(session, getPurchases);
  const { items, loading, error, setError, load } = list;

  const [suppliers, setSuppliers] = useState<ContactRecord[]>([]);
  const [catalogError, setCatalogError] = useState('');
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [visible, setVisible] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [productId, setProductId] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitCost, setUnitCost] = useState('0');
  const [busy, setBusy] = useState(false); const [modalError, setModalError] = useState('');
  useEffect(() => {
    let active = true;
    setCatalogError('');
    Promise.all([getContacts(session), getProducts(session)]).then(([contacts, catalog]) => {
      if (active) {
        setSuppliers(contacts.filter(item => item.type === 'Proveedor'));
        setProducts(catalog);
      }
    }).catch(cause => { if (active) setCatalogError(messageFrom(cause)); });
    return () => { active = false; };
  }, [session]);
  const productOptions = products.filter((item) => `${item.name} ${item.sku}`.toLowerCase().includes(productQuery.toLowerCase())).slice(0, 20);
  async function save() { const qty = Number(quantity); const cost = Number(unitCost); if (!supplierId || !productId || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(cost) || cost < 0) { setModalError('Selecciona proveedor, producto, cantidad y costo válidos.'); return; } setBusy(true); setModalError(''); try { await createPurchase(session, { supplierId, items: [{ productId, quantity: qty, unitCost: cost }] }); setVisible(false); await load(); } catch (cause) { setModalError(messageFrom(cause)); } finally { setBusy(false); } }
  async function changeStatus(id: string, status: 'ordered' | 'received' | 'cancelled') { setError(''); try { await setPurchaseStatus(session, id, status); await load(); } catch (cause) { setError(messageFrom(cause)); } }
  return <><ScrollView contentContainerStyle={screenStyles.content} showsVerticalScrollIndicator={false}>
    <ScreenHeading eyebrow="ABASTECIMIENTO" title="Compras" subtitle="Crea órdenes a proveedores y recibe mercancía directamente en inventario." action="Nueva orden" onAction={() => { setVisible(true); setModalError(''); }} />
    <ModuleFeedback loading={loading} error={error || catalogError} />
    <View style={screenStyles.grid}><Card style={styles.metric}><Text style={styles.metricValue}>{list.total}</Text><Text style={styles.metricLabel}>Órdenes registradas</Text></Card><Card style={styles.metric}><Text style={styles.metricValue}>{money(list.summary?.committed ?? 0)}</Text><Text style={styles.metricLabel}>Monto comprometido</Text></Card></View>
    <Card><SectionTitle title="Órdenes de compra" action={`${list.total} registros`} />{!loading && items.length === 0 ? <Feedback empty="Aún no hay órdenes de compra." /> : items.map((item, index) => <View key={item.id} style={[screenStyles.row, index === items.length - 1 && screenStyles.rowLast]}><View style={styles.moduleIcon}><Text style={styles.moduleIconText}>▣</Text></View><View style={screenStyles.rowCopy}><Text style={screenStyles.rowTitle}>{item.number}</Text><Text style={screenStyles.rowDetail}>{item.supplier.name} · {item.items.length} partidas · {shortDate(item.createdAt)}</Text></View><View><Text style={screenStyles.value}>{money(item.total)}</Text><StatusPill label={statusLabel[item.status]} tone={item.status === 'received' ? 'success' : item.status === 'cancelled' ? 'danger' : 'warning'} /></View><View style={screenStyles.actions}>{item.status === 'draft' ? <MiniButton label="Ordenar" onPress={() => void changeStatus(item.id, 'ordered')} /> : null}{item.status === 'ordered' ? <MiniButton label="Recibir" tone="success" onPress={() => void changeStatus(item.id, 'received')} /> : null}{!['received', 'cancelled'].includes(item.status) ? <MiniButton label="Cancelar" tone="danger" onPress={() => void changeStatus(item.id, 'cancelled')} /> : null}</View></View>)}</Card>
  <PageControls {...list} /></ScrollView><FormModal visible={visible} title="Nueva orden de compra" description="Al marcarla como recibida aumentará automáticamente el inventario." busy={busy} error={modalError} onClose={() => setVisible(false)} onSubmit={() => void save()}>
    <Text style={styles.fieldLabel}>Proveedor</Text><View style={styles.choiceList}>{suppliers.slice(0, 30).map((item) => <ChoiceButton key={item.id} active={supplierId === item.id} label={item.name} onPress={() => setSupplierId(item.id)} />)}</View>{suppliers.length === 0 ? <Text style={styles.help}>Crea primero un contacto de tipo Proveedor.</Text> : null}
    <FormField label="Buscar producto" value={productQuery} onChangeText={setProductQuery} placeholder="Nombre o SKU" /><View style={styles.choiceList}>{productOptions.map((item) => <ChoiceButton key={item.id} active={productId === item.id} label={`${item.name} · ${item.sku}`} onPress={() => { setProductId(item.id); setUnitCost(String(item.costo)); }} />)}</View>
    <FormField label="Cantidad" keyboardType="number-pad" value={quantity} onChangeText={setQuantity} /><FormField label="Costo unitario" keyboardType="decimal-pad" value={unitCost} onChangeText={setUnitCost} />
  </FormModal></>;
}

export function FinanceScreen({ session }: { session: AuthSession }) {
  const list = usePagedList(session, getFinance);
  const { items, loading, error, setError, load } = list;
  const [visible, setVisible] = useState(false); const [type, setType] = useState<'income' | 'expense'>('expense'); const [category, setCategory] = useState('Operación'); const [concept, setConcept] = useState(''); const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false); const [modalError, setModalError] = useState('');
  async function save() { const value = Number(amount); if (concept.trim().length < 3 || category.trim().length < 2 || !Number.isFinite(value) || value <= 0) { setModalError('Completa concepto, categoría y un monto mayor a cero.'); return; } setBusy(true); setModalError(''); try { await createFinanceMovement(session, { type, category, concept, amount: value, occurredAt: new Date().toISOString() }); setVisible(false); setConcept(''); setAmount(''); await load(); } catch (cause) { setModalError(messageFrom(cause)); } finally { setBusy(false); } }
  return <><ScrollView contentContainerStyle={screenStyles.content} showsVerticalScrollIndicator={false}><ScreenHeading eyebrow="TESORERÍA" title="Finanzas" subtitle="Controla entradas, salidas y el saldo operativo de la empresa." action="Registrar movimiento" onAction={() => { setVisible(true); setModalError(''); }} /><ModuleFeedback loading={loading} error={error} />
    <View style={screenStyles.grid}><Metric label="Ingresos" value={money(list.summary?.income ?? 0)} tone="success" /><Metric label="Gastos" value={money(list.summary?.expense ?? 0)} tone="danger" /><Metric label="Saldo" value={money(list.summary?.balance ?? 0)} tone="info" /></View>
    <Card><SectionTitle title="Movimientos recientes" />{items.length === 0 ? <Feedback empty="Registra el primer movimiento financiero." /> : items.map((item, index) => <View key={item.id} style={[screenStyles.row, index === items.length - 1 && screenStyles.rowLast]}><View style={[styles.moduleIcon, item.type === 'income' ? styles.iconSuccess : styles.iconDanger]}><Text style={styles.moduleIconText}>{item.type === 'income' ? '↙' : '↗'}</Text></View><View style={screenStyles.rowCopy}><Text style={screenStyles.rowTitle}>{item.concept}</Text><Text style={screenStyles.rowDetail}>{item.category} · {shortDate(item.occurredAt)}</Text></View><Text style={[screenStyles.value, { color: item.type === 'income' ? colors.success : colors.danger }]}>{item.type === 'income' ? '+' : '−'}{money(item.amount)}</Text></View>)}</Card>
  <PageControls {...list} /></ScrollView><FormModal visible={visible} title="Movimiento financiero" busy={busy} error={modalError} onClose={() => setVisible(false)} onSubmit={() => void save()}><ChoiceRow label="Tipo" value={type} options={['income', 'expense'] as const} onChange={setType} /><FormField label="Categoría" value={category} onChangeText={setCategory} /><FormField label="Concepto" value={concept} onChangeText={setConcept} /><FormField label="Monto" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} /></FormModal></>;
}

export function ProjectsScreen({ session }: { session: AuthSession }) {
  const list = usePagedList(session, getProjects);
  const { items, loading, error, setError, load } = list;
  const [visible, setVisible] = useState(false); const [form, setForm] = useState({ name: '', client: '', description: '', budget: '', dueAt: '' });
  const [busy, setBusy] = useState(false); const [modalError, setModalError] = useState('');
  const [assigning, setAssigning] = useState<ProjectRecord | null>(null);
  const [diary, setDiary] = useState<ProjectRecord | null>(null);
  const [budget, setBudget] = useState<ProjectRecord | null>(null);
  const isAdmin = session.user.roles.includes('admin');
  const canEdit = session.user.roles.some(role => ['admin', 'residente', 'projects'].includes(role));
  const canReadBudget = session.user.roles.some(role => ['admin', 'direccion', 'costos', 'residente', 'compras', 'contabilidad', 'consulta'].includes(role));
  async function save() { if (form.name.trim().length < 2) { setModalError('Escribe el nombre del proyecto.'); return; } setBusy(true); setModalError(''); try { await createProject(session, { name: form.name, client: form.client, description: form.description, budget: Number(form.budget) || 0, dueAt: form.dueAt || undefined, progress: 0, status: 'planned' }); setVisible(false); setForm({ name: '', client: '', description: '', budget: '', dueAt: '' }); await load(); } catch (cause) { setModalError(messageFrom(cause)); } finally { setBusy(false); } }
  async function advance(item: ProjectRecord) { const next = item.status === 'planned' ? { status: 'active' as const, progress: 25 } : item.status === 'active' ? { status: 'completed' as const, progress: 100 } : { status: 'active' as const, progress: Math.max(item.progress, 25) }; try { await updateProject(session, item.id, next); await load(); } catch (cause) { setError(messageFrom(cause)); } }
  return <><ScrollView contentContainerStyle={screenStyles.content} showsVerticalScrollIndicator={false}><ScreenHeading eyebrow="PLANEACIÓN" title="Obras" subtitle="Da seguimiento a obras, presupuestos, avance y fechas objetivo." action={isAdmin ? "Nueva obra" : undefined} onAction={isAdmin ? () => { setVisible(true); setModalError(''); } : undefined} /><ModuleFeedback loading={loading} error={error} /><View style={styles.projectGrid}>{items.map((item) => <Card key={item.id} style={styles.projectCard}><View style={styles.projectTop}><StatusPill label={statusLabel[item.status]} tone={item.status === 'completed' ? 'success' : item.status === 'paused' ? 'warning' : 'info'} /><Text style={styles.projectBudget}>{money(item.budget)}</Text></View><Text style={styles.projectName}>{item.name}</Text><Text style={styles.projectClient}>{item.client || 'Proyecto interno'}{item.dueAt ? ` · vence ${shortDate(item.dueAt)}` : ''}</Text><Text numberOfLines={2} style={styles.projectDescription}>{item.description || 'Sin descripción'}</Text><View style={styles.progressHeader}><Text style={styles.help}>Avance</Text><Text style={styles.progressValue}>{item.progress}%</Text></View><ProgressBar value={item.progress} /><View style={styles.projectActions}><MiniButton label="Bitácora" onPress={() => setDiary(item)} />{canReadBudget ? <MiniButton label="Presupuestos" onPress={() => setBudget(item)} /> : null}{isAdmin ? <MiniButton label="Asignar equipo" onPress={() => setAssigning(item)} /> : null}{canEdit && item.status !== 'completed' ? <MiniButton label={item.status === 'planned' ? 'Iniciar' : 'Completar'} tone="success" onPress={() => void advance(item)} /> : null}{canEdit && item.status === 'active' ? <MiniButton label="Pausar" onPress={() => void updateProject(session, item.id, { status: 'paused' }).then(() => load())} /> : null}{canEdit && item.status === 'paused' ? <MiniButton label="Reanudar" onPress={() => void advance(item)} /> : null}</View></Card>)}</View>{!loading && items.length === 0 ? <Feedback empty="Crea el primer proyecto para comenzar el seguimiento." /> : null}<PageControls {...list} /></ScrollView>
    <FormModal visible={visible} title="Nuevo proyecto" busy={busy} error={modalError} onClose={() => setVisible(false)} onSubmit={() => void save()}><FormField label="Nombre" value={form.name} onChangeText={(name) => setForm({ ...form, name })} /><FormField label="Cliente" value={form.client} onChangeText={(client) => setForm({ ...form, client })} /><FormField label="Descripción" multiline value={form.description} onChangeText={(description) => setForm({ ...form, description })} /><FormField label="Presupuesto" keyboardType="decimal-pad" value={form.budget} onChangeText={(budget) => setForm({ ...form, budget })} /><FormField label="Fecha objetivo (AAAA-MM-DD)" value={form.dueAt} onChangeText={(dueAt) => setForm({ ...form, dueAt })} /></FormModal>{assigning ? <AssignProjectModal session={session} project={assigning} onClose={() => setAssigning(null)} /> : null}{diary ? <BitacoraModal session={session} project={diary} canEdit={canEdit} onClose={() => setDiary(null)} /> : null}{budget ? <PresupuestoModal session={session} project={budget} onClose={() => setBudget(null)} /> : null}</>;
}



function BitacoraModal({ session, project, canEdit, onClose }: { session: AuthSession; project: ProjectRecord; canEdit: boolean; onClose: () => void }) {
  const [items, setItems] = useState<BitacoraRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [tipo, setTipo] = useState<BitacoraRecord['tipo']>('avance');
  const [texto, setTexto] = useState('');
  const [urlEvidencia, setUrlEvidencia] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function load(target: number) {
    try { const result = await getBitacora(session, project.id, target); setItems(result.items); setPage(result.page); setTotalPages(result.totalPages); setError(''); }
    catch (cause) { setError(messageFrom(cause)); }
  }
  useEffect(() => { void load(1); }, [session, project.id]);
  async function save() {
    if (!canEdit) { onClose(); return; }
    if (!texto.trim()) { setError('Escribe el detalle de la entrada.'); return; }
    setBusy(true); setError('');
    try { await createBitacora(session, project.id, { tipo, texto: texto.trim(), fechaHecho: new Date().toISOString(), urlEvidencia: urlEvidencia.trim() }); setTexto(''); setUrlEvidencia(''); await load(1); }
    catch (cause) { setError(messageFrom(cause)); }
    finally { setBusy(false); }
  }
  return <FormModal visible title="Bitácora de obra" description={project.name} submitLabel={canEdit ? 'Registrar entrada' : 'Cerrar'} busy={busy} error={error} onClose={onClose} onSubmit={() => void save()}>
    {canEdit ? <><ChoiceRow label="Tipo" value={tipo} options={['avance', 'incidencia', 'instruccion', 'visita', 'clima', 'otro'] as const} onChange={setTipo} /><FormField label="Detalle" multiline value={texto} onChangeText={setTexto} maxLength={5000} /><FormField label="Enlace de evidencia (opcional)" value={urlEvidencia} onChangeText={setUrlEvidencia} maxLength={2048} /></> : null}
    <Text style={styles.fieldLabel}>Entradas registradas</Text>
    {items.length === 0 ? <Text style={styles.help}>No hay entradas en esta página.</Text> : items.map(item => <View key={item.id} style={screenStyles.row}><View style={screenStyles.rowCopy}><Text style={screenStyles.rowTitle}>{item.tipo} · {shortDate(item.fechaHecho)}</Text><Text style={screenStyles.rowDetail}>{item.texto}</Text>{item.urlEvidencia ? <Text selectable style={screenStyles.rowDetail}>{item.urlEvidencia}</Text> : null}</View></View>)}
    <PageControls page={page} totalPages={totalPages} loading={busy} setPage={target => void load(target)} />
  </FormModal>;
}

function AssignProjectModal({ session, project, onClose }: { session: AuthSession; project: ProjectRecord; onClose: () => void }) {
  const users = usePagedList(session, getTeam);
  const [userId, setUserId] = useState('');
  const [role, setRole] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    if (!userId || !role.trim()) { setError('Selecciona una persona y escribe su función en la obra.'); return; }
    setBusy(true);
    setError('');
    try { await assignProjectUser(session, project.id, userId, role.trim()); onClose(); }
    catch (cause) { setError(messageFrom(cause)); }
    finally { setBusy(false); }
  }
  return <FormModal visible title="Asignar equipo" description={project.name} busy={busy} error={error || users.error} onClose={onClose} onSubmit={() => void save()}>
    <Text style={styles.fieldLabel}>Persona</Text>
    <View style={styles.choiceList}>{users.items.filter(user => user.isActive).map(user => <ChoiceButton key={user.id} active={userId === user.id} label={`${user.name} · ${user.email}`} onPress={() => setUserId(user.id)} />)}</View>
    <PageControls {...users} />
    <FormField label="Función en la obra" value={role} onChangeText={setRole} maxLength={100} />
  </FormModal>;
}

export function TeamScreen({ session }: { session: AuthSession }) {
  const list = usePagedList(session, getTeam);
  const { items, loading, error, setError, load } = list;
  const [visible, setVisible] = useState(false); const [form, setForm] = useState({ name: '', email: '', password: '', role: 'sales' });
  const [busy, setBusy] = useState(false); const [modalError, setModalError] = useState('');
  async function save() { if (form.name.trim().length < 2 || !form.email.includes('@') || form.password.length < 10) { setModalError('Completa nombre, correo y una contraseña de al menos 10 caracteres.'); return; } setBusy(true); setModalError(''); try { await createTeamUser(session, form); setVisible(false); setForm({ name: '', email: '', password: '', role: 'sales' }); await load(); } catch (cause) { setModalError(messageFrom(cause)); } finally { setBusy(false); } }
  async function toggle(user: TeamUser) { try { await updateTeamUser(session, user.id, { isActive: !user.isActive }); await load(); } catch (cause) { setError(messageFrom(cause)); } }
  return <><ScrollView contentContainerStyle={screenStyles.content} showsVerticalScrollIndicator={false}><ScreenHeading eyebrow="ACCESO Y PERMISOS" title="Equipo" subtitle="Administra usuarios operativos, roles y acceso al ERP." action="Nuevo usuario" onAction={() => { setVisible(true); setModalError(''); }} /><ModuleFeedback loading={loading} error={error} /><Card><SectionTitle title="Usuarios" action={`${list.summary?.active ?? 0} activos`} />{items.map((user, index) => <View key={user.id} style={[screenStyles.row, index === items.length - 1 && screenStyles.rowLast]}><View style={styles.avatar}><Text style={styles.avatarText}>{user.name.slice(0, 1).toUpperCase()}</Text></View><View style={screenStyles.rowCopy}><Text style={screenStyles.rowTitle}>{user.name}{user.id === session.user.id ? ' · Tú' : ''}</Text><Text style={screenStyles.rowDetail}>{user.email} · {user.roles.join(', ')}</Text></View><StatusPill label={user.isActive ? 'Activo' : 'Suspendido'} tone={user.isActive ? 'success' : 'danger'} />{user.id !== session.user.id ? <MiniButton label={user.isActive ? 'Suspender' : 'Activar'} tone={user.isActive ? 'danger' : 'success'} onPress={() => void toggle(user)} /> : null}</View>)}</Card><PageControls {...list} /></ScrollView>
    <FormModal visible={visible} title="Nuevo usuario" description="El usuario podrá iniciar sesión inmediatamente con la contraseña indicada." busy={busy} error={modalError} onClose={() => setVisible(false)} onSubmit={() => void save()}><FormField label="Nombre" value={form.name} onChangeText={(name) => setForm({ ...form, name })} /><FormField label="Correo" autoCapitalize="none" keyboardType="email-address" value={form.email} onChangeText={(email) => setForm({ ...form, email })} /><FormField label="Contraseña temporal" secureTextEntry value={form.password} onChangeText={(password) => setForm({ ...form, password })} /><ChoiceRow label="Rol" value={form.role} options={['admin', 'direccion', 'costos', 'residente', 'almacen', 'compras', 'contabilidad', 'tesoreria', 'rh', 'maquinaria', 'consulta', 'sales'] as const} onChange={(role) => setForm({ ...form, role })} /></FormModal></>;
}

export function ActivityScreen({ session }: { session: AuthSession }) {
  const list = usePagedList(session, getActivity);
  const { items, loading, error, setError, load } = list;

  const successful = list.summary?.successful ?? 0;
  return <ScrollView contentContainerStyle={screenStyles.content} showsVerticalScrollIndicator={false}><ScreenHeading eyebrow="AUDITORÍA" title="Actividad" subtitle="Consulta quién realizó cada cambio y si la operación fue aceptada." action="Actualizar" onAction={() => void load()} /><ModuleFeedback loading={loading} error={error} /><View style={screenStyles.grid}><Metric label="Eventos recientes" value={String(list.total)} tone="info" /><Metric label="Operaciones exitosas" value={String(successful)} tone="success" /></View><Card><SectionTitle title="Trazabilidad" />{!loading && items.length === 0 ? <Feedback empty="Todavía no hay actividad registrada." /> : items.map((item, index) => <View key={item.id} style={[screenStyles.row, index === items.length - 1 && screenStyles.rowLast]}><View style={styles.moduleIcon}><Text style={styles.moduleIconText}>{item.action === 'POST' ? '+' : item.action === 'DELETE' ? '−' : '↻'}</Text></View><View style={screenStyles.rowCopy}><Text style={screenStyles.rowTitle}>{item.userName} · {item.action}</Text><Text style={screenStyles.rowDetail}>{item.resource} · {new Date(item.timestamp).toLocaleString('es-MX')}</Text></View><StatusPill label={String(item.statusCode)} tone={item.statusCode < 400 ? 'success' : 'danger'} /></View>)}</Card><PageControls {...list} /></ScrollView>;
}

function ChoiceButton({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) { return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.choice, active && styles.choiceActive]}><Text numberOfLines={1} style={[styles.choiceText, active && styles.choiceTextActive]}>{label}</Text></Pressable>; }
function Metric({ label, value, tone }: { label: string; value: string; tone: 'success' | 'danger' | 'info' }) { const color = tone === 'success' ? colors.success : tone === 'danger' ? colors.danger : colors.primaryBright; return <Card style={styles.metric}><Text style={[styles.metricValue, { color }]}>{value}</Text><Text style={styles.metricLabel}>{label}</Text></Card>; }

const styles = StyleSheet.create({
  metric: { flex: 1, minWidth: 190 }, metricValue: { ...typography.metric, color: colors.text, fontSize: 24, fontWeight: '900' }, metricLabel: { ...typography.caption, color: colors.textMuted, marginTop: 6, fontFamily: fontFamilies.body },
  moduleIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.glow, borderWidth: 1, borderColor: colors.borderStrong }, moduleIconText: { color: colors.primaryBright, fontSize: 17, fontWeight: '900', fontFamily: fontFamilies.heading }, iconSuccess: { backgroundColor: `${colors.success}14`, borderColor: `${colors.success}50` }, iconDanger: { backgroundColor: `${colors.danger}14`, borderColor: `${colors.danger}50` },
  fieldLabel: { ...typography.label, color: colors.textMuted, fontWeight: '700' }, choiceList: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, choice: { minHeight: 44, maxWidth: '100%', paddingHorizontal: 11, paddingVertical: 8, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }, choiceActive: { borderColor: colors.primaryBright, backgroundColor: colors.primaryDark }, choiceText: { ...typography.caption, maxWidth: 240, color: colors.textMuted, fontWeight: '700' }, choiceTextActive: { color: colors.paper }, help: { ...typography.caption, color: colors.textMuted, fontFamily: fontFamilies.body },
  projectGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }, projectCard: { flex: 1, minWidth: 260, maxWidth: 370 }, projectTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, projectBudget: { ...typography.mono, color: colors.text, fontWeight: '800' }, projectName: { ...typography.section, color: colors.text, fontWeight: '900', marginTop: 15 }, projectClient: { ...typography.caption, color: colors.primaryBright, fontWeight: '700', marginTop: 4 }, projectDescription: { minHeight: 34, ...typography.caption, color: colors.textMuted, lineHeight: 16, marginTop: 8, fontFamily: fontFamilies.body }, progressHeader: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 15, marginBottom: 7 }, progressValue: { ...typography.caption, color: colors.text, fontWeight: '800' }, projectActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 14 },
  avatar: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryDark, borderWidth: 1, borderColor: colors.borderStrong }, avatarText: { color: colors.paper, fontSize: 16, fontWeight: '900', fontFamily: fontFamilies.heading }
});
