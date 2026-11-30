import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Card, SectionTitle } from '../components/ui';
import { ChoiceRow, FormField, FormModal } from '../components/FormModal';
import type { AuthSession } from '../services/auth.client';
import { activarApu, configurarInsumo, createApuVersion, createConcepto, createUnidad, getApuVersiones, getConceptos, getProductPage, getUnidades, type ApuRecord, type ConceptoRecord } from '../services/erp.client';
import { usePagedList, PageControls } from './PagedList';
import { Feedback, messageFrom, MiniButton, money, ScreenHeading, screenStyles } from './shared';

export function CostosScreen({ session }: { session: AuthSession }) {
  const units = usePagedList(session, getUnidades);
  const concepts = usePagedList(session, getConceptos);
  const [modal, setModal] = useState<'unidad' | 'insumo' | 'concepto' | null>(null);
  const [selected, setSelected] = useState<ConceptoRecord | null>(null);
  return <><ScrollView contentContainerStyle={screenStyles.content}>
    <ScreenHeading eyebrow="COSTOS" title="Conceptos y APU" subtitle="Configura insumos y consulta precios unitarios." />
    <Feedback loading={units.loading || concepts.loading} error={units.error || concepts.error} />
    <Text style={screenStyles.rowDetail}>Los porcentajes y la fórmula son provisionales y deben validarse antes de su uso contractual.</Text>
    <Card><SectionTitle title="Unidades" /><View style={screenStyles.actions}><MiniButton label="Nueva unidad" onPress={() => setModal('unidad')} /><MiniButton label="Configurar insumo" onPress={() => setModal('insumo')} /></View>
      {units.items.map(item => <Text key={item.id} style={screenStyles.rowDetail}>{item.clave} · {item.nombre} · {item.decimales} decimales</Text>)}<PageControls {...units} />
    </Card>
    <Card><SectionTitle title="Conceptos" /><MiniButton label="Nuevo concepto" onPress={() => setModal('concepto')} />
      {concepts.items.map(item => <View key={item.id} style={screenStyles.row}><View style={screenStyles.rowCopy}><Text style={screenStyles.rowTitle}>{item.clave}</Text><Text style={screenStyles.rowDetail}>{item.descripcion}</Text></View><MiniButton label="Versiones" onPress={() => setSelected(item)} /></View>)}
      <PageControls {...concepts} />
    </Card>
  </ScrollView>{modal ? <ConfigModal session={session} kind={modal} onClose={() => setModal(null)} onSaved={() => { setModal(null); void units.load(); void concepts.load(); }} /> : null}{selected ? <ApuModal session={session} concept={selected} onClose={() => { setSelected(null); void concepts.load(); }} /> : null}</>;
}

function ConfigModal({ session, kind, onClose, onSaved }: { session: AuthSession; kind: 'unidad' | 'insumo' | 'concepto'; onClose: () => void; onSaved: () => void }) {
  const units = usePagedList(session, getUnidades);
  const products = usePagedList(session, getProductPage);
  const [clave, setClave] = useState(''); const [nombre, setNombre] = useState('');
  const [decimales, setDecimales] = useState('2'); const [unitId, setUnitId] = useState(''); const [productId, setProductId] = useState('');
  const [tipo, setTipo] = useState<'material' | 'mano_obra' | 'maquinaria' | 'subcontrato'>('material');
  const [costo, setCosto] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function save() {
    setBusy(true); setError('');
    try {
      if (kind === 'unidad') { if (!clave.trim() || !nombre.trim() || !/^[0-4]$/.test(decimales)) throw new Error('Completa clave, nombre y decimales de 0 a 4.'); await createUnidad(session, { clave, nombre, decimales: Number(decimales) }); }
      if (kind === 'concepto') { if (!clave.trim() || !nombre.trim() || !unitId) throw new Error('Completa clave, descripción y unidad.'); await createConcepto(session, { clave, descripcion: nombre, unidadId: unitId, categoria: '' }); }
      if (kind === 'insumo') { if (!unitId || !productId || !costo.trim() || !Number.isFinite(Number(costo)) || Number(costo) < 0) throw new Error('Selecciona insumo, unidad y costo válido.'); await configurarInsumo(session, productId, { unidadId: unitId, tipo, costoReferencia: Number(costo) }); }
      onSaved();
    } catch (cause) { setError(messageFrom(cause)); } finally { setBusy(false); }
  }
  return <FormModal visible title={kind === 'unidad' ? 'Nueva unidad' : kind === 'concepto' ? 'Nuevo concepto' : 'Configurar insumo'} busy={busy} error={error || (kind !== 'unidad' ? units.error : '') || (kind === 'insumo' ? products.error : '')} onClose={onClose} onSubmit={() => void save()}>
    {kind !== 'insumo' ? <><FormField label="Clave" value={clave} onChangeText={setClave} /><FormField label={kind === 'unidad' ? 'Nombre' : 'Descripción'} value={nombre} onChangeText={setNombre} /></> : null}
    {kind === 'unidad' ? <FormField label="Decimales (0 a 4)" value={decimales} onChangeText={setDecimales} keyboardType="number-pad" /> : <><Text style={screenStyles.rowDetail}>Selecciona unidad:</Text>{units.items.map(unit => <MiniButton key={unit.id} label={`${unit.clave} · ${unit.nombre}`} tone={unitId === unit.id ? 'success' : 'normal'} onPress={() => setUnitId(unit.id)} />)}<PageControls {...units} /></>}
    {kind === 'insumo' ? <><Text style={screenStyles.rowDetail}>Selecciona producto:</Text>{products.items.map(product => <MiniButton key={product.id} label={`${product.sku} · ${product.name}`} tone={productId === product.id ? 'success' : 'normal'} onPress={() => setProductId(product.id)} />)}<PageControls {...products} /><ChoiceRow label="Tipo" value={tipo} options={['material', 'mano_obra', 'maquinaria', 'subcontrato'] as const} onChange={setTipo} /><FormField label="Costo de referencia" value={costo} onChangeText={setCosto} keyboardType="decimal-pad" /></> : null}
  </FormModal>;
}

function ApuModal({ session, concept, onClose }: { session: AuthSession; concept: ConceptoRecord; onClose: () => void }) {
  const products = usePagedList(session, getProductPage);
  const [versions, setVersions] = useState<ApuRecord[]>([]); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const [versionPage, setVersionPage] = useState(1); const [versionPages, setVersionPages] = useState(0); const [activeId, setActiveId] = useState(concept.apuVigenteId);
  const [productId, setProductId] = useState(''); const [consumo, setConsumo] = useState('1');
  const [lines, setLines] = useState<{ insumoId: string; consumo: number; label: string }[]>([]);
  const [pct, setPct] = useState({ herramientaPctMO: '0', indirectoPct: '0', financiamientoPct: '0', utilidadPct: '0', cargosAdicionalesPct: '0' });
  React.useEffect(() => { void load(versionPage); }, [concept.id, session, versionPage]);
  async function load(page = versionPage) { try { const result = await getApuVersiones(session, concept.id, page); setVersions(result.items); setVersionPage(result.page); setVersionPages(result.totalPages); } catch (cause) { setError(messageFrom(cause)); } }
  function addLine() { const product = products.items.find(item => item.id === productId); const quantity = Number(consumo); if (!product || !Number.isFinite(quantity) || quantity <= 0) { setError('Selecciona un insumo y un consumo válido.'); return; } setLines([...lines, { insumoId: product.id, consumo: quantity, label: product.name }]); setError(''); }
  async function save() {
    setBusy(true); setError('');
    try { if (!lines.length || Object.values(pct).some(value => !value.trim() || !Number.isFinite(Number(value)))) throw new Error('Agrega insumos y completa los porcentajes.'); const parametros = { herramientaPctMO: Number(pct.herramientaPctMO), indirectoPct: Number(pct.indirectoPct), financiamientoPct: Number(pct.financiamientoPct), utilidadPct: Number(pct.utilidadPct), cargosAdicionalesPct: Number(pct.cargosAdicionalesPct) }; await createApuVersion(session, concept.id, { lineas: lines.map(({ insumoId, consumo: qty }) => ({ insumoId, consumo: qty })), parametros }); setLines([]); await load(1); }
    catch (cause) { setError(messageFrom(cause)); } finally { setBusy(false); }
  }
  async function activate(id: string) { setBusy(true); try { await activarApu(session, concept.id, id); setActiveId(id); await load(); } catch (cause) { setError(messageFrom(cause)); } finally { setBusy(false); } }
  const labels = { herramientaPctMO: 'Herramienta sobre mano de obra (%)', indirectoPct: 'Indirectos (%)', financiamientoPct: 'Financiamiento (%)', utilidadPct: 'Utilidad (%)', cargosAdicionalesPct: 'Cargos adicionales (%)' };
  return <FormModal visible title="Versiones de APU" description={concept.descripcion} busy={busy} error={error || products.error} onClose={onClose} onSubmit={() => void save()} submitLabel="Guardar versión">
    {versions.map(version => <View key={version.id} style={screenStyles.row}><View style={screenStyles.rowCopy}><Text style={screenStyles.rowTitle}>Versión {version.version} · {money(version.precioUnitario)}</Text><Text style={screenStyles.rowDetail}>Costo directo {money(version.costoDirecto)}{activeId === version.id ? ' · Vigente' : ''}</Text></View>{activeId !== version.id ? <MiniButton label="Activar" onPress={() => void activate(version.id)} /> : null}</View>)}
    <PageControls page={versionPage} totalPages={versionPages} loading={busy} setPage={setVersionPage} />
    <Text style={screenStyles.rowDetail}>Selecciona un insumo configurado:</Text>{products.items.map(product => <MiniButton key={product.id} label={`${product.sku} · ${product.name}`} tone={productId === product.id ? 'success' : 'normal'} onPress={() => setProductId(product.id)} />)}<PageControls {...products} />
    <FormField label="Consumo" value={consumo} onChangeText={setConsumo} keyboardType="decimal-pad" /><MiniButton label="Agregar insumo" onPress={addLine} />
    {lines.map((line, index) => <View key={`${line.insumoId}-${index}`} style={screenStyles.row}><Text style={screenStyles.rowDetail}>{line.label} · {line.consumo}</Text><MiniButton label="Quitar" onPress={() => setLines(lines.filter((_, position) => position !== index))} /></View>)}
    {(Object.keys(labels) as (keyof typeof labels)[]).map(key => <FormField key={key} label={labels[key]} value={pct[key]} onChangeText={value => setPct({ ...pct, [key]: value })} keyboardType="decimal-pad" />)}
  </FormModal>;
}
