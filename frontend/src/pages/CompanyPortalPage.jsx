import { useEffect, useState } from 'react';
import DataTable from '../components/ui/DataTable';
import StatusBadge from '../components/ui/StatusBadge';
import { getCompanyTracking } from '../services/processesService';
import '../styles/company-portal.css';

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' }).format(
    new Date(`${value.slice(0, 10)}T12:00:00`),
  );
}

function formatDateTime(value) {
  if (!value) return null;
  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function formatProfileStatus(value) {
  if (value === 'RECIBIDO') return 'Recibido por la clínica';
  if (value === 'REGISTRADO') return 'Registrado';
  return 'Pendiente';
}

function formatEvaluationStatus(value) {
  if (value === 'FINALIZADA') return 'Finalizada';
  if (value === 'REGISTRADA') return 'En revisión';
  return 'Pendiente';
}

export default function CompanyPortalPage() {
  const [processes, setProcesses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isMounted = true;
    getCompanyTracking()
      .then((data) => {
        if (isMounted) setProcesses(data);
      })
      .catch((requestError) => {
        if (isMounted) {
          setError(
            requestError.message ?? 'No se pudo cargar el seguimiento de procesos.',
          );
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <section className="page-stack company-portal">
      <header className="page-header">
        <div>
          <p className="eyebrow">Portal empresarial</p>
          <h1>Seguimiento de procesos</h1>
          <p>
            Consulta el avance administrativo de los procesos asociados a tu
            empresa, desde el perfil del cargo hasta la evaluación ocupacional.
          </p>
        </div>
        <span className="company-portal__count">
          {processes.length} {processes.length === 1 ? 'proceso' : 'procesos'}
        </span>
      </header>

      <p className="company-portal__privacy">
        Esta vista muestra estados y datos de agenda. No incluye diagnósticos,
        resultados clínicos ni historia médica.
      </p>

      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      {isLoading ? <p role="status">Cargando procesos de tu empresa...</p> : null}

      {!isLoading && !error ? (
        <section className="company-portal__list" aria-labelledby="company-process-list-title">
          <h2 id="company-process-list-title">Procesos ocupacionales</h2>
          <DataTable
            rows={processes}
            emptyMessage="Todavía no hay procesos ocupacionales registrados para tu empresa."
            columns={[
              { key: 'candidateName', header: 'Candidato' },
              {
                key: 'status',
                header: 'Proceso',
                render: (process) => <StatusBadge value={process.status} />,
              },
              {
                key: 'workplaceProfileStatus',
                header: 'Perfil del cargo',
                render: (process) => (
                  <StatusBadge value={formatProfileStatus(process.workplaceProfileStatus)} />
                ),
              },
              {
                key: 'examRequestsCount',
                header: 'Solicitudes',
                render: (process) =>
                  `${process.examRequestsCount} ${process.examRequestsCount === 1 ? 'solicitud' : 'solicitudes'}`,
              },
              {
                key: 'latestAppointment',
                header: 'Cita más reciente',
                render: (process) => {
                  if (!process.latestAppointment) return 'Sin cita programada';
                  const { startsAt, clinic, city, status } = process.latestAppointment;
                  return (
                    <span className="company-portal__appointment">
                      <strong>{formatDateTime(startsAt)}</strong>
                      <span>{clinic}{city ? ` · ${city}` : ''}</span>
                      <span>{status}</span>
                    </span>
                  );
                },
              },
              {
                key: 'evaluationStatus',
                header: 'Evaluación',
                render: (process) => (
                  <StatusBadge value={formatEvaluationStatus(process.evaluationStatus)} />
                ),
              },
              {
                key: 'startDate',
                header: 'Inicio',
                render: (process) => formatDate(process.startDate),
              },
            ]}
          />
        </section>
      ) : null}
    </section>
  );
}
