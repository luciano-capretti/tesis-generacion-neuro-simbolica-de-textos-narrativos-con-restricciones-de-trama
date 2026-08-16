import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Field, PasswordInput } from "./index";
import { SelectDropdown } from "@/components/SelectDropdown";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · Field
// ─────────────────────────────────────────────────────────────────────────────

describe("Field compound", () => {
  it("cablea htmlFor + aria-describedby al control sin prop drilling", () => {
    render(
      <Field.Root>
        <Field.Label>Email</Field.Label>
        <Field.Description>Usaremos esto para login</Field.Description>
        <Field.Control>
          <input type="email" />
        </Field.Control>
      </Field.Root>,
    );

    const input = screen.getByLabelText("Email");
    const description = screen.getByText("Usaremos esto para login");
    expect(input.getAttribute("aria-describedby")).toContain(description.id);
    expect(input.getAttribute("aria-invalid")).toBeNull();
  });

  it("marca aria-invalid y aria-describedby con el error cuando Field.Error tiene contenido", () => {
    render(
      <Field.Root>
        <Field.Label>Password</Field.Label>
        <Field.Control>
          <input type="password" />
        </Field.Control>
        <Field.Error>Mínimo 8 caracteres</Field.Error>
      </Field.Root>,
    );

    const input = screen.getByLabelText("Password");
    const error = screen.getByRole("alert");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toContain(error.id);
  });

  it("Field.Error sin children no renderiza nada", () => {
    render(
      <Field.Root>
        <Field.Label>Nombre</Field.Label>
        <Field.Control>
          <input />
        </Field.Control>
        <Field.Error />
      </Field.Root>,
    );

    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("no emite aria-describedby si no hay Description ni Error en el DOM", () => {
    render(
      <Field.Root>
        <Field.Label>Solo control</Field.Label>
        <Field.Control>
          <input />
        </Field.Control>
      </Field.Root>,
    );

    expect(screen.getByLabelText("Solo control").getAttribute("aria-describedby")).toBeNull();
  });

  it("variant inset: preserva htmlFor/id y aria al control", () => {
    render(
      <Field.Root variant="inset">
        <Field.Label>Correo</Field.Label>
        <Field.Control>
          <input type="email" />
        </Field.Control>
        <Field.Error>Inválido</Field.Error>
      </Field.Root>,
    );

    const input = screen.getByLabelText("Correo");
    const error = screen.getByRole("alert");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toContain(error.id);
  });

  it("variant inset: label + control comparten la caja; Error va debajo (fuera)", () => {
    const { container } = render(
      <Field.Root variant="inset">
        <Field.Label>Nota</Field.Label>
        <Field.Control>
          <input />
        </Field.Control>
        <Field.Error>Requerido</Field.Error>
      </Field.Root>,
    );

    const input = screen.getByLabelText("Nota");
    const error = screen.getByRole("alert");
    const box = input.parentElement;
    // La caja contiene label+control pero NO el error (que es hermano debajo).
    expect(box).not.toBe(container.firstElementChild);
    expect(box?.contains(screen.getByText("Nota"))).toBe(true);
    expect(box?.contains(error)).toBe(false);
  });

  it("variant stacked (default): sin caja, el control es hijo directo del root", () => {
    const { container } = render(
      <Field.Root>
        <Field.Label>Nombre</Field.Label>
        <Field.Control>
          <input />
        </Field.Control>
      </Field.Root>,
    );

    expect(screen.getByLabelText("Nombre").parentElement).toBe(container.firstElementChild);
  });

  it("variant inset: PasswordInput conserva su padding trailing (pr-16) y su botón", () => {
    // El desnudado de la caja no debe pisar el pr-16 que reserva lugar al botón
    // show/hide (si lo pisara, el texto de la contraseña quedaría debajo).
    render(
      <Field.Root variant="inset">
        <Field.Label>Clave</Field.Label>
        <Field.Control>
          <PasswordInput toggleLabels={{ show: "Mostrar", hide: "Ocultar" }} />
        </Field.Control>
      </Field.Root>,
    );

    expect(screen.getByLabelText("Clave").className).toContain("pr-16");
    expect(screen.getByRole("button", { name: "Mostrar" })).toBeTruthy();
  });

  it("variant inset: SelectDropdown (combobox, fuera de Field.Control) queda asociado al label", () => {
    render(
      <Field.Root id="f-inset-select" variant="inset">
        <Field.Label>Modo</Field.Label>
        <SelectDropdown
          id="f-inset-select"
          value=""
          options={[{ value: "a", label: "A" }]}
          onChange={() => {}}
          ariaLabel="Modo"
        />
      </Field.Root>,
    );

    expect(screen.getByRole("combobox")).toHaveAttribute("id", "f-inset-select");
  });

  it("tira error si un subcomponente se monta fuera de Field.Root", () => {
    // Suprimir el log del error boundary de React durante el test.
    const consoleError = console.error;
    console.error = () => {};
    try {
      expect(() => render(<Field.Label>Solo</Field.Label>)).toThrow(/Field\.Label/);
    } finally {
      console.error = consoleError;
    }
  });
});
