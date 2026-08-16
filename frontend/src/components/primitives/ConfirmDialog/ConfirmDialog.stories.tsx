import { useEffect } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { I18nextProvider } from "react-i18next";
import { Button } from "@/components/ui/button";
import i18n from "@/i18n";
import { ConfirmProvider, useConfirm } from "./index";

function Demo({ variant, autoOpen = true }: { variant?: "default" | "danger"; autoOpen?: boolean }) {
  const confirm = useConfirm();
  const openConfirm = () =>
    confirm({
      title: variant === "danger" ? "Eliminar generación" : "Confirmar acción",
      description:
        variant === "danger"
          ? "Se va a borrar la generación y todas sus revisiones. No se puede deshacer."
          : "¿Querés continuar con la acción?",
      confirmLabel: variant === "danger" ? "Eliminar" : undefined,
      variant,
    });

  // Auto-abre el confirm al montar la story para que el dialog se vea en
  // el showcase sin que el lector tenga que clickear.
   
  // openConfirm es un closure nuevo por render; incluirlo reabriría el dialog en
  // loop. El efecto sólo debe correr al montar / cambiar `variant` (demo de Storybook).
  useEffect(() => {
    if (autoOpen) void openConfirm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen, variant]);

  return (
    <Button onClick={openConfirm} variant={variant === "danger" ? "destructive" : "default"}>
      {variant === "danger" ? "Eliminar" : "Abrir confirm"}
    </Button>
  );
}

const meta = {
  title: "Primitives/ConfirmDialog",
  component: Demo,
  tags: ["autodocs"],
  decorators: [
    (Story) => (
      <I18nextProvider i18n={i18n}>
        <ConfirmProvider>
          <Story />
        </ConfirmProvider>
      </I18nextProvider>
    ),
  ],
} satisfies Meta<typeof Demo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: {} };
export const Danger: Story = { args: { variant: "danger" } };
