import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AppMark, SegmentedToggle } from "../components";
import { Button } from "@/components/ui/button";
import { Spinner, Eyebrow, Field, Input, PasswordInput } from "@/components/primitives";
import { useAuth } from "../context/AuthContext";
import { useRegistrationStatus } from "@/api/queries/auth";
import { useLogin, useRegister } from "@/api/mutations/auth";
import { apiErrorMessage } from "@/api/client";
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from "@/schemas/auth";

type Panel = "login" | "register";

// Alert en accent (naranja/terracotta) para que sea legible en ambos temas
// sobre el card blanco — la variante 'roja' se veía apagada en dark mode.
const alertClass =
  "rounded-md border border-accent bg-accent-soft px-4 py-3 text-sm font-medium text-accent-ink";

// Helper: traduce errores zod (mensajes son keys i18n).
function useFieldErrorText() {
  const { t } = useTranslation();
  return (msg: string | undefined) => (msg ? t(msg) : undefined);
}

// ── Sub-componente: brand link (AppMark + título) ────────────────────────────
function AccesoBrand() {
  const { t } = useTranslation();
  return (
    <Link to="/" className="group inline-flex items-center gap-2 text-ink no-underline">
      <AppMark size={32} className="opacity-90 transition-opacity group-hover:opacity-100" />
      <span className="font-display text-lg leading-none font-normal tracking-tight italic">
        {t("brand.taller")} <em className="text-accent-ink italic">{t("brand.deCuentos")}</em>
      </span>
    </Link>
  );
}

// Aside editorial del split-screen (terracota fija en ambos themes). Usa
// tokens `--color-acceso-*` definidos en index.css con valores fijos a
// proposito — el bg terracota no cambia entre light/dark y el texto debe
// quedar legible siempre.
function AccesoSpecimen() {
  const { t } = useTranslation();
  return (
    <aside className="acceso-left relative overflow-hidden px-8 py-10 text-acceso-paper sm:px-10 sm:py-12">
      <Eyebrow rule="h-px w-6 bg-white/60" className="relative z-[1] mb-4 text-acceso-paper/80">
        {t("welcome.eyebrow")}
      </Eyebrow>
      <h2 className="relative z-[1] m-0 mb-4 max-w-[14ch] font-display text-[clamp(34px,4.2vw,54px)] leading-none font-normal tracking-tight text-acceso-paper italic">
        {t("welcome.title")}
      </h2>
      <p className="relative z-[1] m-0 mb-6 max-w-[38ch] font-serif text-base leading-normal text-acceso-paper/90">
        {t("welcome.p1")}
      </p>
      <p className="relative z-[1] m-0 max-w-[38ch] font-serif text-sm leading-normal text-acceso-paper/75 italic">
        {t("welcome.p2")}
      </p>

      <figure
        aria-hidden
        className="acceso-specimen relative z-[1] mt-12 max-w-90 border border-acceso-ink bg-acceso-card-bg text-acceso-ink shadow-[0_18px_40px_oklch(0_0_0_/_0.22),0_4px_10px_oklch(0_0_0_/_0.14)]"
      >
        <span className="absolute -top-2.5 right-5 border border-acceso-ink bg-acceso-card-bg px-2.5 py-px font-mono text-mini tracking-eyebrow text-acceso-accent uppercase">
          {t("home.preview.badge")}
        </span>

        <header className="flex items-baseline justify-between gap-3 border-b border-acceso-ink bg-acceso-card-header px-4 py-2.5">
          <p className="m-0 font-mono text-mini tracking-caps text-acceso-ink-mute uppercase">
            <strong className="font-medium text-acceso-accent">{t("welcome.specimen.mode")}</strong>
            {` · ${t("welcome.specimen.aoi")}`}
          </p>
          <span className="font-mono text-mini tracking-caps whitespace-nowrap text-acceso-ink-mute uppercase">
            {t("welcome.specimen.tokens")}
          </span>
        </header>

        <div className="px-4 pt-3 pb-2">
          <h4 className="m-0 font-display text-lg leading-none font-normal tracking-tight text-acceso-ink italic">
            <Trans i18nKey="home.preview.title" components={{ 1: <em className="italic" /> }} />
          </h4>
        </div>

        <ul className="m-0 list-none border-t border-black/15 px-4 py-2">
          {(
            [
              ["sensicality", 8],
              ["novelty", 10],
              ["pragmaticality", 8],
              ["desarrollo_personajes", 9],
              ["cierre_resolucion", 8],
            ] as const
          ).map(([k, val]) => (
            <li
              key={k}
              className="grid grid-cols-[1fr_auto_auto] items-center gap-3 border-b border-dashed border-black/10 py-1.5 font-serif text-xs text-acceso-ink/85"
            >
              <span>{t(`home.preview.criteria.${k}`)}</span>
              <span aria-hidden className="flex gap-0.5">
                {Array.from({ length: 10 }).map((_, j) => {
                  // Pico = último segmento lleno, en acento más profundo (como el
                  // Meter del sistema; acá con la paleta fija del card de papel).
                  const peak = j === val - 1;
                  const fill = peak ? "bg-acceso-accent" : "bg-acceso-rating-on";
                  return (
                    <span
                      key={j}
                      className={`h-2.5 w-1 rounded-[1px] ${j < val ? fill : "bg-acceso-ink/20"}`}
                    />
                  );
                })}
              </span>
              <span className="min-w-7 text-right font-mono text-mini text-acceso-ink-mute">
                {val}
                <span className="opacity-60">/10</span>
              </span>
            </li>
          ))}
        </ul>

        <footer className="flex items-center justify-between gap-3 border-t border-acceso-ink bg-acceso-card-header px-4 py-2.5">
          <p className="m-0 font-mono text-mini tracking-caps text-acceso-ink-mute uppercase">
            {t("welcome.specimen.avg")}
          </p>
          <span className="inline-flex items-baseline gap-0.5 font-display text-acceso-accent italic">
            <strong className="text-2xl leading-none font-medium">8,6</strong>
            <span className="text-mini opacity-70">/10</span>
          </span>
        </footer>
      </figure>
    </aside>
  );
}

// ── Form: Login ──────────────────────────────────────────────────────────────
// El switch a "crear cuenta" se muestra sólo si el alta self-service está
// abierta (misma fuente que el gate del backend: en producción queda oculto y
// las cuentas las da de alta el dueño; en development está disponible).
// `notice`: clave i18n de un aviso de éxito a mostrar arriba del form (p.ej.
// "cuenta creada" tras /registro o "contraseña cambiada" tras el cambio).
function LoginForm({
  notice,
  registrationOpen,
  onSwitchToRegister,
}: {
  notice?: string;
  registrationOpen: boolean;
  onSwitchToRegister: () => void;
}) {
  const { t } = useTranslation();
  const errText = useFieldErrorText();
  const togglePwd = { show: t("auth.showPassword"), hide: t("auth.hidePassword") };
  // Sin onSuccess explicito: useLogin invalida qk.auth.me, AuthContext detecta
  // el user nuevo, y el useEffect del page redirige a `from`. Doble navegacion
  // (onSuccess + useEffect) provocaba race conditions con replace history.
  const mutation = useLogin();

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const submit = form.handleSubmit((data) => {
    mutation.mutate({ email: data.email.trim(), password: data.password });
  });

  const apiError = apiErrorMessage(mutation.error);

  return (
    <>
      <header className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="m-0 font-display text-3xl leading-none font-normal tracking-tight text-ink italic">
            {t("auth.loginTitle")}
          </h1>
          <p className="mt-2 max-w-[40ch] font-serif text-sm leading-normal text-ink-mute">
            {t("auth.loginLead")}
          </p>
        </div>
        {registrationOpen ? (
          <SegmentedToggle
            value="login"
            onChange={(next) => {
              if (next === "register") onSwitchToRegister();
            }}
            options={[
              { value: "login", label: t("auth.loginCta") },
              { value: "register", label: t("auth.switchToRegisterButton") },
            ]}
            role="tablist"
            aria-label={t("auth.tabsAria")}
            className="shrink-0"
          />
        ) : null}
      </header>

      {notice ? (
        <div
          role="status"
          className={`mb-6 ${alertClass} border-acceso-success-border bg-acceso-success-bg`}
        >
          {t(notice)}
        </div>
      ) : null}
      {apiError ? (
        <div role="alert" className={`mb-6 ${alertClass}`}>
          {apiError}
        </div>
      ) : null}

      <form onSubmit={submit} className="space-y-1" noValidate>
        <Controller
          control={form.control}
          name="email"
          render={({ field, fieldState }) => (
            <Field.Root id="login-email" variant="inset" className="mb-5">
              <Field.Label>{t("auth.email")}</Field.Label>
              <Field.Control>
                <Input type="email" autoComplete="email" className="text-base" {...field} />
              </Field.Control>
              <Field.Error>{errText(fieldState.error?.message)}</Field.Error>
            </Field.Root>
          )}
        />
        <Controller
          control={form.control}
          name="password"
          render={({ field, fieldState }) => (
            <Field.Root id="login-password" variant="inset" className="mb-5">
              <Field.Label>{t("auth.password")}</Field.Label>
              <Field.Control>
                <PasswordInput
                  autoComplete="current-password"
                  minLength={8}
                  className="text-base"
                  toggleLabels={togglePwd}
                  {...field}
                />
              </Field.Control>
              <Field.Error>{errText(fieldState.error?.message)}</Field.Error>
            </Field.Root>
          )}
        />
        <div className="pt-6">
          <Button
            type="submit"
            size="lg"
            className="w-full justify-center"
            disabled={mutation.isPending}
          >
            {mutation.isPending ? t("auth.working") : t("auth.loginCta")}{" "}
            <span aria-hidden className="font-display italic">
              ⟶
            </span>
          </Button>
        </div>
      </form>
    </>
  );
}

// ── Form: Register ───────────────────────────────────────────────────────────
function RegisterForm({
  onSwitchToLogin,
  panel,
  onSuccess,
}: {
  onSwitchToLogin: () => void;
  panel: Panel;
  onSuccess: () => void;
}) {
  const { t } = useTranslation();
  const errText = useFieldErrorText();
  const togglePwd = { show: t("auth.showPassword"), hide: t("auth.hidePassword") };
  const mutation = useRegister({ onSuccess });

  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { displayName: "", email: "", password: "", passwordConfirm: "" },
  });

  const submit = form.handleSubmit((data) => {
    mutation.mutate({
      email: data.email.trim(),
      password: data.password,
      display_name: data.displayName ?? null,
    });
  });

  const apiError = apiErrorMessage(mutation.error);

  return (
    <>
      <header className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="m-0 font-display text-3xl leading-none font-normal tracking-tight text-ink italic">
            {t("auth.registerTitle")}
          </h1>
          <p className="mt-2 max-w-[40ch] font-serif text-sm leading-normal text-ink-mute">
            {t("auth.registerLead")}
          </p>
        </div>
        <SegmentedToggle
          value={panel}
          onChange={(next) => {
            if (next === "login") onSwitchToLogin();
          }}
          options={[
            { value: "login", label: t("auth.loginCta") },
            { value: "register", label: t("auth.switchToRegisterButton") },
          ]}
          role="tablist"
          aria-label={t("auth.tabsAria")}
          className="shrink-0"
        />
      </header>

      {apiError ? (
        <div role="alert" className={`mb-6 ${alertClass}`}>
          {apiError}
        </div>
      ) : null}

      <form onSubmit={submit} className="space-y-1" noValidate>
        <Controller
          control={form.control}
          name="displayName"
          render={({ field }) => (
            <Field.Root id="reg-displayName" variant="inset" className="mb-5">
              <Field.Label>{t("auth.displayNameOptional")}</Field.Label>
              <Field.Control>
                <Input
                  autoComplete="nickname"
                  className="text-base"
                  {...field}
                  value={field.value ?? ""}
                />
              </Field.Control>
            </Field.Root>
          )}
        />
        <Controller
          control={form.control}
          name="email"
          render={({ field, fieldState }) => (
            <Field.Root id="reg-email" variant="inset" className="mb-5">
              <Field.Label>{t("auth.email")}</Field.Label>
              <Field.Control>
                <Input type="email" autoComplete="email" className="text-base" {...field} />
              </Field.Control>
              <Field.Error>{errText(fieldState.error?.message)}</Field.Error>
            </Field.Root>
          )}
        />
        <Controller
          control={form.control}
          name="password"
          render={({ field, fieldState }) => (
            <Field.Root id="reg-password" variant="inset" className="mb-5">
              <Field.Label>{t("auth.password")}</Field.Label>
              <Field.Control>
                <PasswordInput
                  autoComplete="new-password"
                  minLength={8}
                  className="text-base"
                  toggleLabels={togglePwd}
                  {...field}
                />
              </Field.Control>
              <Field.Description>{t("auth.passwordHelp")}</Field.Description>
              <Field.Error>{errText(fieldState.error?.message)}</Field.Error>
            </Field.Root>
          )}
        />
        <Controller
          control={form.control}
          name="passwordConfirm"
          render={({ field, fieldState }) => (
            <Field.Root id="reg-passwordConfirm" variant="inset" className="mb-5">
              <Field.Label>{t("auth.passwordConfirm")}</Field.Label>
              <Field.Control>
                <PasswordInput
                  autoComplete="new-password"
                  minLength={8}
                  className="text-base"
                  toggleLabels={togglePwd}
                  {...field}
                />
              </Field.Control>
              <Field.Description>{t("auth.passwordConfirmHelp")}</Field.Description>
              <Field.Error>{errText(fieldState.error?.message)}</Field.Error>
            </Field.Root>
          )}
        />
        <div className="pt-6">
          <Button
            type="submit"
            size="lg"
            className="w-full justify-center"
            disabled={mutation.isPending}
          >
            {mutation.isPending ? t("auth.working") : t("auth.registerCta")}{" "}
            <span aria-hidden className="font-display italic">
              ⟶
            </span>
          </Button>
        </div>
      </form>
    </>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────
export default function Acceso() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading } = useAuth();

  const navState = location.state as { from?: string; passwordChanged?: boolean } | null;
  const rawFrom = navState?.from;
  const from =
    rawFrom && rawFrom !== "/login" && rawFrom !== "/registro" ? rawFrom : "/requerimiento";

  const panel: Panel = location.pathname === "/registro" ? "register" : "login";

  // Estado mínimo en la page: solo el flag de "acabás de registrarte"
  // (se muestra como hint arriba del login form).
  const [registerSuccess, setRegisterSuccess] = useState(false);

  // El alta self-service se cierra en producción (misma fuente que el gate del
  // backend). Cuando está cerrada, /registro no es accesible (redirige a
  // /login) y el login no ofrece el switch a "crear cuenta".
  const regStatus = useRegistrationStatus();
  const registrationOpen = regStatus.data?.open === true;

  useEffect(() => {
    if (loading || !user) return;
    navigate(from, { replace: true });
  }, [loading, user, navigate, from]);

  useEffect(() => {
    if (panel !== "register") return;
    // Cerrado, o el flag no se pudo leer: no exponemos el form (conservador).
    if (regStatus.isError || (regStatus.data && !regStatus.data.open)) {
      navigate("/login", { replace: true });
    }
  }, [panel, regStatus.isError, regStatus.data, navigate]);

  function goLogin() {
    navigate("/login", { replace: true, state: navState });
  }
  function goRegister() {
    navigate("/registro", { replace: true, state: navState });
  }
  function onRegisterDone() {
    setRegisterSuccess(true);
    goLogin();
  }

  if (loading || user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-bg px-4">
        <Spinner aria-hidden />
        <p className="font-serif text-sm text-ink-mute">{t("common.loading")}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg">
      <a href="#acceso-main" className="skip-link">
        {t("common.skipToContent")}
      </a>
      <div className="bg-auth-overlay pointer-events-none fixed inset-0 opacity-40" aria-hidden />
      <main
        id="acceso-main"
        tabIndex={-1}
        className="relative mx-auto max-w-280 px-4 py-8 sm:py-10"
      >
        <div className="mb-5 flex items-center justify-between">
          <AccesoBrand />
        </div>

        <div className="acceso-shell grid overflow-hidden rounded-lg border border-line shadow-lg lg:grid-cols-[1.05fr_1fr]">
          <AccesoSpecimen />
          <div id="acceso-panel" className="flex flex-col bg-card px-6 py-8 sm:px-10 sm:py-10">
            <section>
              {panel === "login" ? (
                <LoginForm
                  notice={
                    registerSuccess
                      ? "auth.registerSuccessHint"
                      : navState?.passwordChanged
                        ? "auth.changePasswordSuccess"
                        : undefined
                  }
                  registrationOpen={registrationOpen}
                  onSwitchToRegister={goRegister}
                />
              ) : registrationOpen ? (
                <RegisterForm panel={panel} onSwitchToLogin={goLogin} onSuccess={onRegisterDone} />
              ) : (
                // Flag aún cargando, o cerrado mientras el effect redirige a /login.
                <div className="flex min-h-70 items-center justify-center">
                  <Spinner aria-hidden />
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
