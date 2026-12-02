import { useEffect, useMemo, useState } from 'react';
import Button from '../components/ui/Button';
import DataTable from '../components/ui/DataTable';
import Field from '../components/ui/Field';
import StatusBadge from '../components/ui/StatusBadge';
import {
  downloadDocument,
  getDocumentOptions,
  getDocuments,
  reviewDocument,
  uploadDocument,
} from '../services/documentsService';
import '../styles/documents.css';

const initialOptions = { canUpload: false, canReview: false, processes: [], types: [] };
const initialForm = { processId: '', typeDocumentId: '', expiresAt: '', file: null };

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' }).format(new Date(`${value}T12:00:00`));
}

export default function DocumentsPage() {
  const [documents, setDocuments] = useState([]);
  const [options, setOptions] = useState(initialOptions);
  const [form, setForm] = useState(initialForm);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [fileInputKey, setFileInputKey] = useState(0);

  const selectedType = useMemo(
    () => options.types.find((type) => String(type.id) === form.typeDocumentId),
    [form.typeDocumentId, options.types],
  );

  async function refresh() {
    const [rows, formOptions] = await Promise.all([getDocuments(), getDocumentOptions()]);
    setDocuments(rows);
    setOptions(formOptions);
  }

  useEffect(() => {
    let active = true;
    Promise.all([getDocuments(), getDocumentOptions()])
      .then(([rows, formOptions]) => {
        if (!active) return;
        setDocuments(rows);
        setOptions(formOptions);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message ?? 'No se pudieron cargar los documentos.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function handleUpload(event) {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (!form.file) {
      setError('Selecciona un archivo PDF, PNG o JPG.');
      return;
    }
    setIsSaving(true);
    let uploadSucceeded = false;
    try {
      const result = await uploadDocument(form);
      uploadSucceeded = true;
      setSuccess(result.message ?? 'Documento cargado y enviado a revisión.');
      setForm(initialForm);
      setFileInputKey((key) => key + 1);
    } catch (requestError) {
      setError(requestError.message ?? 'No se pudo cargar el documento.');
    } finally {
      setIsSaving(false);
    }
    if (uploadSucceeded) {
      try {
        await refresh();
      } catch {
        setError('El documento se cargó, pero no se pudo actualizar la lista. Recarga la página para verlo.');
      }
    }
  }

  async function handleDownload(document) {
    setError('');
    try {
      const blob = await downloadDocument(document.id);
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = document.fileName;
      link.style.display = 'none';
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (requestError) {
      setError(requestError.message ?? 'No se pudo descargar el archivo.');
    }
  }

  async function handleReview(document, estado) {
    let observacion;
    if (estado === 'RECHAZADO') {
      observacion = window.prompt('Indica el motivo del rechazo:');
      if (observacion === null) return;
      if (!observacion.trim()) {
        setError('Escribe el motivo para rechazar el documento.');
        return;
      }
    }
    setError('');
    setSuccess('');
    try {
      const result = await reviewDocument(document.id, { estado, observacion });
      setSuccess(result.message);
    } catch (requestError) {
      setError(requestError.message ?? 'No se pudo actualizar la revisión.');
      return;
    }
    try {
      await refresh();
    } catch {
      setError('La revisión se guardó, pero no se pudo actualizar la lista. Recarga la página para verla.');
    }
  }

  return (
    <section className="page-stack documents-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Gestión documental</p>
          <h1>Documentos</h1>
          <p>Sube los soportes del proceso y consulta su estado de revisión.</p>
        </div>
      </header>

      <p className="alert alert-info">
        Los archivos se guardan en almacenamiento privado. Usa únicamente datos ficticios en esta versión de demostración.
        Se aceptan PDF, PNG y JPG de hasta 10 MB.
      </p>
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      {success ? <p className="alert alert-success" role="status">{success}</p> : null}
      {isLoading ? <p role="status">Cargando documentos...</p> : null}

      {options.canUpload ? (
        <section className="card" aria-labelledby="document-upload-title">
          <div className="card__header">
            <div>
              <p className="eyebrow">Cargar soporte</p>
              <h2 id="document-upload-title">Agregar documento al proceso</h2>
            </div>
          </div>
          {options.processes.length === 0 ? (
            <p className="alert alert-warning">No hay procesos disponibles para adjuntar documentos.</p>
          ) : options.types.length === 0 ? (
            <p className="alert alert-warning">No hay tipos de documento configurados. Ejecuta el seed de catálogos del backend.</p>
          ) : (
            <form className="form" onSubmit={handleUpload}>
              <div className="form-grid">
                <Field label="Proceso ocupacional">
                  <select required value={form.processId} onChange={(event) => setForm({ ...form, processId: event.target.value })}>
                    <option value="">Selecciona un proceso</option>
                    {options.processes.map((process) => (
                      <option key={process.id} value={process.id}>
                        {process.candidate} · {process.company} · {process.status}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Tipo de documento">
                  <select required value={form.typeDocumentId} onChange={(event) => setForm({ ...form, typeDocumentId: event.target.value, expiresAt: '' })}>
                    <option value="">Selecciona un tipo</option>
                    {options.types.map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.name}{type.required ? ' · Obligatorio' : ''}
                      </option>
                    ))}
                  </select>
                </Field>
                {selectedType?.requiresExpiration ? (
                  <Field label="Fecha de vencimiento">
                    <input required type="date" value={form.expiresAt} onChange={(event) => setForm({ ...form, expiresAt: event.target.value })} />
                  </Field>
                ) : null}
                <Field label="Archivo (PDF, PNG o JPG)">
                  <input key={fileInputKey} required type="file" accept="application/pdf,image/png,image/jpeg" onChange={(event) => setForm({ ...form, file: event.target.files?.[0] ?? null })} />
                </Field>
              </div>
              <div className="form-actions">
                <Button type="submit" disabled={isSaving || !form.processId || !form.typeDocumentId}>
                  {isSaving ? 'Cargando documento...' : 'Subir documento'}
                </Button>
              </div>
            </form>
          )}
        </section>
      ) : null}

      <section className="card" aria-labelledby="documents-list-title">
        <div className="card__header">
          <div>
            <h2 id="documents-list-title">Documentos del proceso</h2>
            <p>Los archivos solo se descargan tras validar el acceso al proceso.</p>
          </div>
          <span className="documents-page__count">{documents.length} {documents.length === 1 ? 'documento' : 'documentos'}</span>
        </div>
        {!isLoading ? (
          <DataTable
            rows={documents}
            emptyMessage="Todavía no hay documentos registrados para los procesos a los que tienes acceso."
            columns={[
              { key: 'fileName', header: 'Archivo' },
              { key: 'type', header: 'Tipo' },
              { key: 'candidateName', header: 'Candidato' },
              { key: 'company', header: 'Empresa' },
              { key: 'status', header: 'Estado', render: (row) => <StatusBadge value={row.status} /> },
              { key: 'createdAt', header: 'Registrado', render: (row) => new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(row.createdAt)) },
              { key: 'expiresAt', header: 'Vencimiento', render: (row) => formatDate(row.expiresAt) },
              { key: 'reviewNote', header: 'Observación', render: (row) => row.reviewNote || '—' },
              {
                key: 'actions',
                header: 'Acciones',
                render: (row) => (
                  <div className="documents-page__actions">
                    <Button type="button" variant="secondary" onClick={() => handleDownload(row)}>Descargar</Button>
                    {options.canReview && row.statusCode === 'PENDIENTE_REVISION' ? (
                      <>
                        <Button type="button" variant="secondary" onClick={() => handleReview(row, 'APROBADO')}>Aprobar</Button>
                        <Button type="button" variant="secondary" onClick={() => handleReview(row, 'RECHAZADO')}>Rechazar</Button>
                      </>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />
        ) : null}
      </section>
    </section>
  );
}
