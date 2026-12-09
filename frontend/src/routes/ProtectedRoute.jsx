import { useEffect } from "react";
import { useDispatch } from "react-redux";
import { Navigate, useLocation } from "react-router-dom";
import { restoreSession } from "../features/auth/authSlice";
import { useAuth } from "../hooks/useAuth";
import { ROUTES } from "../constants/routes";

export default function ProtectedRoute({ children }) {
  const dispatch = useDispatch();
  const { isAuthenticated, status } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (status === "checking") dispatch(restoreSession());
  }, [dispatch, status]);

  if (status === "checking") {
    return <p role="status">Verificando la sesión...</p>;
  }

  if (!isAuthenticated) {
    return <Navigate to={ROUTES.login} replace state={{ from: location }} />;
  }

  return children;
}
