import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { FormField, FormModal } from '../components/FormModal';
import type { AuthSession } from '../services/auth.client';
import { aprobarPresupuesto, createPresupuesto, getConceptos, getPresupuestos, type PresupuestoRecord, type ProjectRecord } from '../services/erp.client';
import { PageControls, usePagedList } from './PagedList';
import { messageFrom, MiniButton, money, screenStyles } from './shared';

type Line = { conceptoId: string; cantidad: number; label: string };
export function PresupuestoModal({ session, project, onClose }: { session: AuthSession; project: ProjectRecord; onClose: () => void }) {
  const canWrite = session.user.roles.some(role => ['admin', 'costos'].includes(role));
  const [items, setItems] = useState<PresupuestoRecord[]>([]); const [page, setPage] = useState(1); const [totalPages, setTotalPages] = useState(0);
  const [lines, setLines] = useState<Line[]>([]); const [iva, setIva] = useState('0'); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function load(target: number) { try { const result = await getPresupuestos(session, project.id, target); setItems(result.items); setPage(result.page); setTotalPages(result.totalPages); } catch (cause) { setError(messageFrom(cause)); } }
  useEffect(() => { void load(1); }, [session, project.id]);
  async function save() {
    if (!canWrite) { onClose(); return; }
    if (!lines.length || !iva.trim() || !Number.isFinite(Number(iva)) || Number(iva) < 0 || Number(iva) > 100) { setError('Agrega partidas y captura un IVA entre 0 y 100.'); return; }
    setBusy(true); setError('');
    try { await createPresupuesto(session, project.id, { partidas: lines.map(({ conceptoId, cantidad }) => ({ conceptoId, cantidad })), ivaPct: Number(iva) }); setLines([]); await load(1); }
    catch (cause) { setError(messageFrom(cause)); } finally { setBusy(false); }
  }
  async function approve(id: string) { setBusy(true); setError(''); try { await aprobarPresupuesto(session, project.id, id); await load(page); } catch (cause) { setError(messageFrom(cause)); } finally { setBusy(false); } }
  return <FormModal visible title="Presupuestos" description={project.name} busy={busy} error={error} onClose={onClose} onSubmit={() => void save()} submitLabel={canWrite ? 'Guardar presupuesto' : 'Cerrar'}>
    <Text style={screenStyles.rowDetail}>Cálculo preliminar: la fórmula del APU requiere validación. Al guardar se usa el APU vigente y el presupuesto conserva sus precios.</Text>
    {items.map(item => <View key={item.id} style={screenStyles.row}><View style={screenStyles.rowCopy}><Text style={screenStyles.rowTitle}>Versión {item.version} · {item.estado} · {money(item.total)}</Text><Text style={screenStyles.rowDetail}>Subtotal {money(item.subtotal)} · IVA {money(item.iva)}</Text>{item.partidas.map((line, i) => <Text key={`${line.clave}-${i}`} style={screenStyles.rowDetail}>{line.clave} · {line.descripcion} · {line.cantidad} × {money(line.precioUnitario)} = {money(line.importe)}</Text>)}</View>{canWrite && item.estado === 'borrador' ? <MiniButton label="Aprobar" onPress={() => void approve(item.id)} /> : null}</View>)}
    <PageControls page={page} totalPages={totalPages} loading={busy} setPage={target => void load(target)} />
    {canWrite ? <><Editor session={session} lines={lines} onChange={setLines} /><FormField label="IVA (%)" value={iva} onChangeText={setIva} keyboardType="decimal-pad" /></> : null}
  </FormModal>;
}

function Editor({ session, lines, onChange }: { session: AuthSession; lines: Line[]; onChange: (lines: Line[]) => void }) {
  const concepts = usePagedList(session, getConceptos);
  const [selected, setSelected] = useState(''); const [cantidad, setCantidad] = useState('1'); const [error, setError] = useState('');
  function add() {
    const concept = concepts.items.find(item => item.id === selected); const value = Number(cantidad);
    if (!concept?.apuVigenteId || !Number.isFinite(value) || value <= 0 || lines.some(line => line.conceptoId === concept.id)) { setError('Selecciona un concepto con APU vigente, una cantidad positiva y evita duplicados.'); return; }
    onChange([...lines, { conceptoId: concept.id, cantidad: value, label: `${concept.clave} · ${concept.descripcion}` }]); setError('');
  }
  return <><Text style={screenStyles.rowTitle}>Nuevo presupuesto</Text><Text style={screenStyles.rowDetail}>Selecciona un concepto con APU vigente:</Text>
    {concepts.items.map(concept => <MiniButton key={concept.id} label={`${concept.clave} · ${concept.descripcion}`} tone={selected === concept.id ? 'success' : 'normal'} onPress={() => setSelected(concept.id)} />)}<PageControls {...concepts} />
    <FormField label="Cantidad" value={cantidad} onChangeText={setCantidad} keyboardType="decimal-pad" /><MiniButton label="Agregar partida" onPress={add} />
    {error || concepts.error ? <Text accessibilityRole="alert" style={screenStyles.rowDetail}>{error || concepts.error}</Text> : null}
    {lines.map(line => <View key={line.conceptoId} style={screenStyles.row}><Text style={screenStyles.rowDetail}>{line.label} · {line.cantidad}</Text><MiniButton label="Quitar" onPress={() => onChange(lines.filter(item => item.conceptoId !== line.conceptoId))} /></View>)}
  </>;
}
