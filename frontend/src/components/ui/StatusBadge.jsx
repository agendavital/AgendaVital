const toneByStatus = {
  Apto: "success",
  Aprobado: "success",
  "Apto con restricciones": "warning",
  "No apto": "danger",
  Rechazado: "danger",
  Finalizado: "success",
  Programada: "info",
  Cancelada: "danger",
  Restringido: "danger",
  Verificado: "success",
  Pendiente: "warning",
  "Pendiente de revisión": "warning",
  "Pendiente de registro": "warning",
  "En proceso": "info",
  Registrado: "info",
  "Revisado por el profesional": "success",
  Activa: "success",
  Inactiva: "neutral",
  Disponible: "success",
  Reservada: "info",
  CANCELADA: "danger",
};

export default function StatusBadge({ value }) {
  const tone = toneByStatus[value] ?? "neutral";
  return <span className={`badge badge-${tone}`}>{value}</span>;
}
