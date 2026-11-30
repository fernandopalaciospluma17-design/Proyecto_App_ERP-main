import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Card, SectionTitle } from '../components/ui';
import { ChoiceRow, FormField, FormModal } from '../components/FormModal';
import type { AuthSession } from '../services/auth.client';
import { createAlmacen, getAlmacenes, getProjects } from '../services/erp.client';
import { usePagedList, PageControls } from './PagedList';
import { Feedback, messageFrom, MiniButton, ScreenHeading, screenStyles } from './shared';

export function AlmacenesScreen({ session }: { session: AuthSession }) {
  const list = usePagedList(session, getAlmacenes);
  const [visible, setVisible] = useState(false);
  const isAdmin = session.user.roles.includes('admin');
  return <><ScrollView contentContainerStyle={screenStyles.content}>
    <ScreenHeading eyebrow="DIRECTORIO" title="Almacenes" subtitle="Consulta los almacenes registrados para cada obra." action={isAdmin ? 'Nuevo almacén' : undefined} onAction={isAdmin ? () => setVisible(true) : undefined} />
    <Feedback loading={list.loading} error={list.error} />
    <Card><SectionTitle title="Almacenes registrados" />
      <Text style={screenStyles.rowDetail}>El control de existencias por almacén aún está en preparación.</Text>
      {list.items.map(item => <View key={item.id} style={screenStyles.row}><View style={screenStyles.rowCopy}><Text style={screenStyles.rowTitle}>{item.nombre}</Text><Text style={screenStyles.rowDetail}>{item.tipo === 'central' ? 'Central' : 'Almacén de obra'}</Text></View></View>)}
      {!list.loading && !list.items.length ? <Feedback empty="Todavía no hay almacenes registrados." /> : null}
      <PageControls {...list} />
    </Card>
  </ScrollView>{visible ? <CrearAlmacenModal session={session} onClose={() => setVisible(false)} onSaved={() => { setVisible(false); void list.load(); }} /> : null}</>;
}

function CrearAlmacenModal({ session, onClose, onSaved }: { session: AuthSession; onClose: () => void; onSaved: () => void }) {
  const projects = usePagedList(session, getProjects);
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState<'central' | 'obra'>('central');
  const [obraId, setObraId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    if (!nombre.trim() || (tipo === 'obra' && !obraId)) { setError('Escribe el nombre y selecciona una obra cuando corresponda.'); return; }
    setBusy(true); setError('');
    try { await createAlmacen(session, tipo === 'obra' ? { nombre: nombre.trim(), tipo, obraId } : { nombre: nombre.trim(), tipo }); onSaved(); }
    catch (cause) { setError(messageFrom(cause)); }
    finally { setBusy(false); }
  }
  return <FormModal visible title="Nuevo almacén" busy={busy} error={error || projects.error} onClose={onClose} onSubmit={() => void save()}>
    <FormField label="Nombre" value={nombre} onChangeText={setNombre} maxLength={120} />
    <ChoiceRow label="Tipo" value={tipo} options={['central', 'obra'] as const} onChange={setTipo} />
    {tipo === 'obra' ? <><Text style={screenStyles.rowDetail}>Selecciona la obra:</Text>{projects.items.map(project => <MiniButton key={project.id} label={project.name} tone={obraId === project.id ? 'success' : 'normal'} onPress={() => setObraId(project.id)} />)}<PageControls {...projects} /></> : null}
  </FormModal>;
}
