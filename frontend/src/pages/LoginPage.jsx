import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import LoginForm from "../components/forms/LoginForm";
import RecaptchaCheckbox from "../components/forms/RecatchaCheckbox";
import { ROUTES } from "../constants/routes";
import { login, loginGoogle } from "../features/auth/authSlice";

export default function LoginPage() {
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState(null);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname ?? ROUTES.dashboard;
  const googleButtonRef = useRef(null);
  const [captchaToken, setCaptchaToken] = useState("");

  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId || !googleButtonRef.current) return undefined;

    async function handleGoogleResponse(response) {
      if (!response.credential) return;

      setStatus("loading");
      setError(null);

      try {
        await dispatch(loginGoogle(response.credential)).unwrap();
        setStatus("authenticated");
        navigate(redirectTo, { replace: true });
      } catch (loginError) {
        setStatus("error");
        setError(
          typeof loginError === "string"
            ? loginError
            : loginError?.message ??
                "No se pudo iniciar sesión con Google. Inténtalo nuevamente.",
        );
      }
    }

    function initializeGoogleButton() {
      if (!window.google || !googleButtonRef.current) return;

      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: handleGoogleResponse
      });
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        locale: "es"
      });
    }

    let script = document.querySelector("script[data-agendavital-google-identity]");

    if (window.google) {
      initializeGoogleButton();
    } else {
      if (!script) {
        script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.dataset.agendavitalGoogleIdentity = "true";
      }
      script?.addEventListener("load", initializeGoogleButton);
      if (!script.isConnected) document.head.appendChild(script);
    }

    return () => script?.removeEventListener("load", initializeGoogleButton);
  }, [dispatch, navigate, redirectTo]);

  async function handleLogin(values) {
    if (!captchaToken) {
      setStatus("error");
      setError("Completa el reCAPTCHA antes de ingresar.");
      return;
    }

    setStatus("loading");
    setError(null);

    try {
      await dispatch(login({ ...values, captchaToken })).unwrap();
      setStatus("authenticated");
      navigate(redirectTo, { replace: true });
    } catch (loginError) {
      setStatus("error");
      setError(
        typeof loginError === "string"
        ? loginError
        : loginError?.message ?? "No se pudo iniciar sesión. Intentalo nuevamente."
      );
    } finally {
      setCaptchaToken("");
      window.grecaptcha?.enterprise?.reset();
    }
  }

  return (
    <div className="auth-card">
      <Link className="auth-home-link" to="/">
        ← Volver al inicio
      </Link>
      <h2>Inicio de sesión</h2>
      <p>Acceso seguro por usuario, contrasena y rol.</p>
      <LoginForm
        onSubmit={handleLogin}
        error={error}
        loading={status === "loading"}
        captcha={<RecaptchaCheckbox onToken={setCaptchaToken} />}
      />
      <div ref={googleButtonRef} className="google-sign-in-button" />
    </div>
  );
}
