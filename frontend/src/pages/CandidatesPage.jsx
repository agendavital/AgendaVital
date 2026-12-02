import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import CandidateForm from "../components/forms/CandidateForm";
import DataTable from "../components/ui/DataTable";
import StatusBadge from "../components/ui/StatusBadge";
import { usePermissions } from "../hooks/usePermissions";
import { 
  loadCandidates,
  registerCandidate
 } from "../features/candidates/candidatesSlice";

export default function CandidatesPage() {
  const dispatch = useDispatch();
  const { can } = usePermissions();

  const {
    items: candidates,
    loading,
    error,
    creating,
    createError,
    createSuccess
  } = useSelector((state) => state.candidates);

  useEffect(() => {
    dispatch(loadCandidates());
  }, [dispatch]);

   return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">Gestión de procesos</p>
          <h1>Candidatos</h1>
        </div>
      </div>

      {can("candidates:manage") ? (
        <CandidateForm
          isSubmitting={creating}
          onCreate={async (values) => {
            try {
              await dispatch(registerCandidate(values)).unwrap();
              return true;
            } catch {
              return false;
            }
          }}
        />
      ) : null}

      {createError ? (
        <p className="alert alert-error" role="alert">
          {createError}
        </p>
      ) : null}

      {createSuccess !== null ? (
        <p className={`alert ${createSuccess ? "alert-success" : "alert-warning"}`} role="status">
          {createSuccess
            ? "Candidato creado. Se envió el enlace para configurar su contraseña."
            : "Candidato creado, pero no se pudo enviar el enlace de activación. Revisa la configuración de Resend y luego solicita la recuperación de contraseña para reenviarlo."}
        </p>
      ) : null}

      {loading ? <p>Cargando candidatos...</p> : null}
      {error ? <p role="alert">{error}</p> : null}

      <DataTable
        rows={candidates}
        columns={[
          { key: "fullName", header: "Candidato" },
          { key: "documentNumber", header: "Documento" },
          { key: "company",
            header: "Empresa", 
            render: (row) => row.company || "Sin asignar" 
          },
          {
            key: "status",
            header: "Estado",
            render: (row) => (
              <StatusBadge value={row.status ?? "Sin proceso"} />
            )
          },
          {
            key: "concept",
            header: "Concepto",
            render: (row) => (
              <StatusBadge value={row.concept ?? "Sin evaluación"} />
            )
          }
        ]}
      />
    </section>
  );
}
