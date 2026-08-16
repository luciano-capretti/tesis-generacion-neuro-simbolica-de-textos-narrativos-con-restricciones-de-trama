import {
  useState,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { Input as UIInput } from "@/components/ui/input";
import { Textarea as UITextarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · Field controls
// ─────────────────────────────────────────────────────────────────────────────

/* Skin editorial sobre los componentes shadcn (que se quedan crudos a
   propósito): superficie raised + inset highlight + ring warm en focus, radio
   y altura del DS. Es la capa canónica de inputs/textareas/selects; los
   wrappers de abajo y el compound `Field` la reusan para no duplicar las
   clases de focus/hover/ring. */
// eslint-disable-next-line react-refresh/only-export-components
export const inputSkinBase = cn(
  "rounded-sm border-line bg-surface-raised text-sm text-ink",
  "shadow-inset",
  "transition duration-[var(--dur-base)] ease-smooth",
  "placeholder:text-ink-mute hover:border-ink-mute",
  "focus-visible:border-accent focus-visible:shadow-input-focus focus-visible:outline-none focus-visible:ring-0",
);
// eslint-disable-next-line react-refresh/only-export-components
export const inputSkin = cn(inputSkinBase, "h-9 px-3 py-0");
// eslint-disable-next-line react-refresh/only-export-components
export const textareaSkin = cn(inputSkinBase, "min-h-24 resize-y leading-normal p-3");

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <UIInput {...props} className={cn(inputSkin, className)} />;
}

export type PasswordInputLabels = { show: string; hide: string };

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  toggleLabels: PasswordInputLabels;
};

/** Campo de contraseña con toggle de mostrar/ocultar (no reemplaza la validación server-side). */
export function PasswordInput({ toggleLabels, className, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <UIInput
        {...props}
        type={visible ? "text" : "password"}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        className={cn(inputSkin, "pr-16", className)}
      />
      <button
        type="button"
        className={cn(
          "absolute inset-y-0 right-0 flex items-center px-3 text-xs font-medium",
          "text-ink-2 border-l border-transparent hover:border-line hover:text-ink",
          "rounded-r-sm transition-colors",
        )}
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? toggleLabels.hide : toggleLabels.show}
        aria-pressed={visible}
      >
        {visible ? toggleLabels.hide : toggleLabels.show}
      </button>
    </div>
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <UITextarea {...props} className={cn(textareaSkin, className)} />;
}

/** Select nativo: mantenemos `<select>` + `<option>` para no forzar a los
 * consumidores a la API controlada de shadcn Select. El SelectDropdown de más
 * alto nivel sí usa la versión Radix. */
export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cn(inputSkin, "select-chevron pr-8", props.className)} />;
}
