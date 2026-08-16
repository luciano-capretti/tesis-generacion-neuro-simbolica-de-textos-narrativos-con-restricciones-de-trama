import { FieldControl, FieldDescription, FieldError, FieldLabel, FieldRoot } from "./Field";

export const Field = {
  Root: FieldRoot,
  Label: FieldLabel,
  Description: FieldDescription,
  Control: FieldControl,
  Error: FieldError,
};

export type {
  FieldRootProps,
  FieldLabelProps,
  FieldDescriptionProps,
  FieldControlProps,
  FieldErrorProps,
} from "./Field";

// Controles skinneados (skin editorial del DS) + el skin para componer.
export {
  Input,
  Textarea,
  Select,
  PasswordInput,
  inputSkin,
  inputSkinBase,
  textareaSkin,
} from "./controls";
export type { PasswordInputLabels } from "./controls";
