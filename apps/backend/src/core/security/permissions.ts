// Los alias heredados se conservan mientras se prepara la migración de roles.
export const obraPermissions = {
  read: ['admin', 'direccion', 'costos', 'residente', 'almacen', 'compras', 'contabilidad', 'tesoreria', 'maquinaria', 'consulta', 'projects', 'accounting', 'purchasing'],
  create: ['admin'],
  update: ['admin', 'residente', 'projects'],
  manageTeam: ['admin']
} as const;
