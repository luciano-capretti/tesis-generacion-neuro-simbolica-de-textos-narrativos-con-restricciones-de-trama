import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  use,
  useEffect,
  useId,
  useMemo,
  useState,
  type HTMLAttributes,
  type LabelHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · Field
// ─────────────────────────────────────────────────────────────────────────────

// El context comparte id/aria-* + estado de error entre subcomponentes; así
// Field.Control cablea aria-describedby/aria-invalid sin que el consumer pase
// nada. Es agnóstico de RHF: el consumer hace spread de {...register("x")}
// sobre el children de Field.Control si lo usa.

export type FieldVariant = "stacked" | "inset";

interface FieldContextValue {
  state: { hasError: boolean; hasDescription: boolean };
  meta: { id: string; descriptionId: string; errorId: string };
  layout: { variant: FieldVariant };
  actions: {
    setHasError: (value: boolean) => void;
    setHasDescription: (value: boolean) => void;
  };
}

const FieldContext = createContext<FieldContextValue | null>(null);

function useFieldContext(component: string): FieldContextValue {
  const ctx = use(FieldContext);
  if (!ctx) {
    throw new Error(`${component} debe usarse dentro de <Field.Root>`);
  }
  return ctx;
}

// Caja inset: mismo skin editorial que Input (border/bg/shadow + focus warm)
// pero en el contenedor (focus-within); el control interno va sin chrome propio.
const insetBoxClass = cn(
  "rounded-sm border border-line bg-surface-raised text-ink",
  "shadow-inset",
  "transition duration-[var(--dur-base)] ease-smooth",
  "hover:border-ink-mute",
  "focus-within:border-accent focus-within:shadow-input-focus",
  "has-[[aria-invalid=true]]:border-danger",
  "[&_:is(input,textarea,select,[role=combobox])]:h-auto",
  "[&_:is(input,textarea,select,[role=combobox])]:w-full",
  "[&_:is(input,textarea,select,[role=combobox])]:border-0",
  "[&_:is(input,textarea,select,[role=combobox])]:bg-transparent",
  // Sólo vertical: el padding horizontal lo da el skin del control (px-3) para
  // no pisar adornos trailing (p. ej. el pr-16 del botón show/hide de PasswordInput).
  "[&_:is(input,textarea,select,[role=combobox])]:pt-0.5",
  "[&_:is(input,textarea,select,[role=combobox])]:pb-2",
  "[&_:is(input,textarea,select,[role=combobox])]:shadow-none",
  "[&_:is(input,textarea,select,[role=combobox])]:outline-none",
  "[&_:is(input,textarea,select,[role=combobox])]:focus-visible:shadow-none",
  "[&_:is(input,textarea,select,[role=combobox])]:focus-visible:ring-0",
  "[&_[role=combobox]]:focus:ring-0",
);

export interface FieldRootProps extends HTMLAttributes<HTMLDivElement> {
  id?: string;
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
  /** "inset": label + control comparten una caja única (label arriba adentro). */
  variant?: FieldVariant;
}

export function FieldRoot({
  id: providedId,
  className,
  children,
  ref,
  variant = "stacked",
  ...props
}: FieldRootProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const [hasError, setHasError] = useState(false);
  const [hasDescription, setHasDescription] = useState(false);

  const value = useMemo<FieldContextValue>(
    () => ({
      state: { hasError, hasDescription },
      meta: { id, descriptionId: `${id}-desc`, errorId: `${id}-error` },
      layout: { variant },
      actions: { setHasError, setHasDescription },
    }),
    [hasError, hasDescription, id, variant],
  );

  if (variant === "inset") {
    // La caja envuelve label + control; Description/Error van debajo, fuera.
    // Sólo mira children de primer nivel: asume children planos (no envueltos en
    // fragments/wrappers), como los pasan todos los consumers.
    const boxed: ReactNode[] = [];
    const below: ReactNode[] = [];
    Children.forEach(children, (child) => {
      if (isValidElement(child) && (child.type === FieldDescription || child.type === FieldError)) {
        below.push(child);
      } else {
        boxed.push(child);
      }
    });
    return (
      <FieldContext value={value}>
        <div ref={ref} className={cn("space-y-1.5", className)} {...props}>
          <div className={insetBoxClass}>{boxed}</div>
          {below}
        </div>
      </FieldContext>
    );
  }

  return (
    <FieldContext value={value}>
      <div ref={ref} className={cn("space-y-1.5", className)} {...props}>
        {children}
      </div>
    </FieldContext>
  );
}

export interface FieldLabelProps extends LabelHTMLAttributes<HTMLLabelElement> {
  ref?: Ref<HTMLLabelElement>;
}

export function FieldLabel({ className, ref, ...props }: FieldLabelProps) {
  const { meta, layout } = useFieldContext("Field.Label");
  const inset = layout.variant === "inset";
  return (
    <Label
      ref={ref}
      htmlFor={meta.id}
      className={cn(
        inset ? "block px-3 pt-1.5 text-xs font-medium text-ink" : "text-sm font-medium text-ink",
        className,
      )}
      {...props}
    />
  );
}

export interface FieldDescriptionProps extends HTMLAttributes<HTMLParagraphElement> {
  ref?: Ref<HTMLParagraphElement>;
}

export function FieldDescription({ className, ref, ...props }: FieldDescriptionProps) {
  const { meta, actions } = useFieldContext("Field.Description");

  // Registra su presencia en el context (igual que Field.Error con hasError)
  // para que Field.Control sólo emita aria-describedby si la description existe
  // en el DOM. Sin esto, los campos sin Description apuntaban a un id inexistente.
  useEffect(() => {
    actions.setHasDescription(true);
    return () => actions.setHasDescription(false);
  }, [actions]);

  return (
    <p
      ref={ref}
      id={meta.descriptionId}
      className={cn("text-xs text-ink-mute", className)}
      {...props}
    />
  );
}

export interface FieldControlProps {
  children: ReactElement<{
    id?: string;
    "aria-describedby"?: string;
    "aria-invalid"?: boolean;
  }>;
}

export function FieldControl({ children }: FieldControlProps) {
  const { state, meta } = useFieldContext("Field.Control");
  if (!isValidElement(children)) return children;

  const describedBy = cn(state.hasDescription && meta.descriptionId, state.hasError && meta.errorId)
    .trim()
    .replace(/\s+/g, " ");

  return cloneElement(children, {
    id: meta.id,
    "aria-describedby": describedBy || undefined,
    "aria-invalid": state.hasError || undefined,
  });
}

export interface FieldErrorProps extends HTMLAttributes<HTMLParagraphElement> {
  children?: ReactNode;
  ref?: Ref<HTMLParagraphElement>;
}

export function FieldError({ className, children, ref, ...props }: FieldErrorProps) {
  const { meta, actions } = useFieldContext("Field.Error");
  const hasContent = Boolean(children);

  useEffect(() => {
    actions.setHasError(hasContent);
    return () => actions.setHasError(false);
  }, [hasContent, actions]);

  if (!hasContent) return null;

  return (
    <p
      ref={ref}
      id={meta.errorId}
      role="alert"
      className={cn("text-xs font-medium text-accent-ink", className)}
      {...props}
    >
      {children}
    </p>
  );
}

// El compound `Field = { Root, Label, ... }` se ensambla en ./index.ts para
// no romper react-refresh/only-export-components al mezclar exports de
// componentes con un export de object.
