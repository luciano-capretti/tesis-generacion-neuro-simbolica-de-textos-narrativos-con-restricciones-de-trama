import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Field, PasswordInput } from "@/components/primitives";
import { apiErrorMessage } from "@/api/client";
import { useChangePassword } from "@/api/mutations/auth";
import { changePasswordSchema, type ChangePasswordInput } from "@/schemas/auth";

// ─────────────────────────────────────────────────────────────────────────────
// PAGE · CambiarContrasena
// ─────────────────────────────────────────────────────────────────────────────

const alertClass =
  "rounded-md border border-accent bg-accent-soft px-4 py-3 text-sm font-medium text-accent-ink";

export default function CambiarContrasena() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const togglePwd = { show: t("auth.showPassword"), hide: t("auth.hidePassword") };
  const errText = (msg: string | undefined) => (msg ? t(msg) : undefined);

  // Al cambiar la contraseña el backend revoca la sesión y borra la cookie.
  // La mutation limpia el cache; redirigimos a /login con un aviso de éxito.
  const mutation = useChangePassword({
    onSuccess: () => navigate("/login", { replace: true, state: { passwordChanged: true } }),
  });

  const form = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", newPasswordConfirm: "" },
  });

  const submit = form.handleSubmit((data) => {
    mutation.mutate({ current_password: data.currentPassword, new_password: data.newPassword });
  });

  const apiError = apiErrorMessage(mutation.error);

  return (
    <section className="mx-auto w-full max-w-115 py-8">
      <header className="mb-6">
        <h1 className="m-0 font-display text-3xl leading-none font-normal tracking-tight text-ink italic">
          {t("auth.changePasswordTitle")}
        </h1>
        <p className="mt-2 max-w-[42ch] font-serif text-sm leading-normal text-ink-mute">
          {t("auth.changePasswordLead")}
        </p>
      </header>

      {apiError ? (
        <div role="alert" className={`mb-6 ${alertClass}`}>
          {apiError}
        </div>
      ) : null}

      <form onSubmit={submit} className="space-y-1" noValidate>
        <Controller
          control={form.control}
          name="currentPassword"
          render={({ field, fieldState }) => (
            <Field.Root id="cp-current" variant="inset" className="mb-5">
              <Field.Label>{t("auth.currentPassword")}</Field.Label>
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
        <Controller
          control={form.control}
          name="newPassword"
          render={({ field, fieldState }) => (
            <Field.Root id="cp-new" variant="inset" className="mb-5">
              <Field.Label>{t("auth.newPassword")}</Field.Label>
              <Field.Control>
                <PasswordInput
                  autoComplete="new-password"
                  minLength={8}
                  className="text-base"
                  toggleLabels={togglePwd}
                  {...field}
                />
              </Field.Control>
              <Field.Description>{t("auth.newPasswordHelp")}</Field.Description>
              <Field.Error>{errText(fieldState.error?.message)}</Field.Error>
            </Field.Root>
          )}
        />
        <Controller
          control={form.control}
          name="newPasswordConfirm"
          render={({ field, fieldState }) => (
            <Field.Root id="cp-confirm" variant="inset" className="mb-5">
              <Field.Label>{t("auth.newPasswordConfirm")}</Field.Label>
              <Field.Control>
                <PasswordInput
                  autoComplete="new-password"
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
        <div className="flex items-center gap-3 pt-6">
          <Button type="submit" size="lg" disabled={mutation.isPending}>
            {mutation.isPending ? t("auth.working") : t("auth.changePasswordCta")}
          </Button>
          <Button type="button" variant="ghost" size="lg" onClick={() => navigate(-1)}>
            {t("common.cancel")}
          </Button>
        </div>
      </form>
    </section>
  );
}
