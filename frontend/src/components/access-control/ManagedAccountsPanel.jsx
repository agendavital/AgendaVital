import { useEffect, useState } from 'react';
import Button from '../ui/Button';
import Card from '../ui/Card';
import DataTable from '../ui/DataTable';
import Field from '../ui/Field';
import StatusBadge from '../ui/StatusBadge';
import {
  createManagedAccount,
  getManagedAccountOptions,
  getManagedAccounts,
  updateManagedAccountStatus,
} from '../../services/accessControlService';
import '../../styles/managed-accounts.css';

const emptyForm = {
  nombres: '',
  apellidos: '',
  correo: '',
  rol: '',
  empresaId: '',
  clinicaId: '',
};

export default function ManagedAccountsPanel() {
  const [accounts, setAccounts] = useState([]);
  const [options, setOptions] = useState({ companies: [], clinics: [] });
  const [form, setForm] = useState(emptyForm);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [emailSent, setEmailSent] = useState(null);
  const [updatingAccountId, setUpdatingAccountId] = useState(null);

  async function refresh() {
    const [accountRows, formOptions] = await Promise.all([
      getManagedAccounts(),
      getManagedAccountOptions(),
    ]);
    setAccounts(accountRows);
    setOptions(formOptions);
  }

  useEffect(() => {
    let active = true;
    Promise.all([getManagedAccounts(), getManagedAccountOptions()])
      .then(([accountRows, formOptions]) => {
        if (!active) return;
        setAccounts(accountRows);
        setOptions(formOptions);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message ?? 'No se pudieron cargar las cuentas.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    setEmailSent(null);
    setIsSaving(true);
    try {
      const payload = {
        nombres: form.nombres,
        apellidos: form.apellidos,
        correo: form.correo,
        rol: form.rol,
        ...(form.rol === 'HR' ? { empresaId: Number(form.empresaId) } : {}),
        ...(form.rol === 'CLINIC' ? { clinicaId: Number(form.clinicaId) } : {}),
      };
      const result = await createManagedAccount(payload);
      setEmailSent(Boolean(result.activationEmailSent));
      setMessage(result.message);
      setForm(emptyForm);
      try {
        await refresh();
      } catch {
        setError('La cuenta se creó, pero no se pudo actualizar la lista. Recarga la página para verla.');
      }
    } catch (requestError) {
      setError(requestError.message ?? 'No se pudo crear la cuenta.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleStatusChange(account) {
    setError('');
    setMessage('');
    setUpdatingAccountId(account.id);
    try {
      const result = await updateManagedAccountStatus(account.id, !account.active);
      setMessage(result.message);
      setEmailSent(null);
    } catch (requestError) {
      setError(requestError.message ?? 'No se pudo actualizar el estado de la cuenta.');
      setUpdatingAccountId(null);
      return;
    }
    try {
      await refresh();
    } catch {
      setError('El estado se actualizó, pero no se pudo refrescar la lista. Recarga la página para ver el cambio.');
    } finally {
      setUpdatingAccountId(null);
    }
  }

  return (
    <Card className="managed-accounts">
      <div className="managed-accounts__heading">
        <div>
          <p className="eyebrow">Acceso al sistema</p>
          <h2 id="managed-accounts-title">Cuentas de empresa y clínica</h2>
          <p>Asigna cada cuenta a su organización. El usuario recibe un enlace para definir su contraseña.</p>
        </div>
        <span className="managed-accounts__count">{accounts.length} cuentas</span>
      </div>

      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      {message ? (
        <p className={`alert ${emailSent ? 'alert-success' : 'alert-warning'}`} role="status">
          {message}{' '}
          {emailSent
            ? 'Se envió el enlace de activación.'
            : 'No se pudo enviar el enlace; revisa la configuración de Resend y solicita recuperación de contraseña para reenviarlo.'}
        </p>
      ) : null}

      <form className="form" onSubmit={handleSubmit}>
        <div className="managed-accounts__fields">
          <Field label="Nombres">
            <input required maxLength={100} value={form.nombres} onChange={(event) => setForm({ ...form, nombres: event.target.value })} />
          </Field>
          <Field label="Apellidos">
            <input required maxLength={100} value={form.apellidos} onChange={(event) => setForm({ ...form, apellidos: event.target.value })} />
          </Field>
          <Field label="Correo electrónico">
            <input required type="email" maxLength={254} value={form.correo} onChange={(event) => setForm({ ...form, correo: event.target.value })} />
          </Field>
          <Field label="Perfil de acceso">
            <select required value={form.rol} onChange={(event) => setForm({ ...form, rol: event.target.value, empresaId: '', clinicaId: '' })}>
              <option value="">Selecciona un perfil</option>
              <option value="HR">Recursos Humanos</option>
              <option value="CLINIC">Clínica</option>
            </select>
          </Field>
          {form.rol === 'HR' ? (
            <Field label="Empresa">
              <select required value={form.empresaId} onChange={(event) => setForm({ ...form, empresaId: event.target.value })}>
                <option value="">Selecciona una empresa</option>
                {options.companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
              </select>
            </Field>
          ) : null}
          {form.rol === 'CLINIC' ? (
            <Field label="Clínica">
              <select required value={form.clinicaId} onChange={(event) => setForm({ ...form, clinicaId: event.target.value })}>
                <option value="">Selecciona una clínica</option>
                {options.clinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name}{clinic.city ? ` · ${clinic.city}` : ''}</option>)}
              </select>
            </Field>
          ) : null}
        </div>
        <div className="managed-accounts__actions">
          <Button type="submit" disabled={isSaving || isLoading || !form.rol || (form.rol === 'HR' && options.companies.length === 0) || (form.rol === 'CLINIC' && options.clinics.length === 0)}>
            {isSaving ? 'Creando cuenta…' : 'Crear cuenta'}
          </Button>
        </div>
      </form>

      {isLoading ? <p role="status">Cargando cuentas…</p> : (
        <DataTable
          rows={accounts}
          emptyMessage="Todavía no hay cuentas de empresa o clínica registradas."
          columns={[
            { key: 'name', header: 'Usuario' },
            { key: 'email', header: 'Correo' },
            { key: 'roles', header: 'Perfil', render: (row) => row.roles.join(', ') },
            { key: 'organization', header: 'Organización' },
            {
              key: 'active',
              header: 'Estado',
              render: (row) => (
                <div className="managed-accounts__status">
                  <StatusBadge value={row.active ? 'Activo' : 'Inactivo'} />
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={updatingAccountId !== null}
                    onClick={() => handleStatusChange(row)}
                  >
                    {updatingAccountId === row.id
                      ? 'Actualizando…'
                      : row.active
                        ? 'Desactivar'
                        : 'Activar'}
                  </Button>
                </div>
              ),
            },
          ]}
        />
      )}
    </Card>
  );
}
