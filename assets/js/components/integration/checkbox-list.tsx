import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";

/** Múltipla escolha (permissões, eventos) com um Checkbox por opção. */
export function CheckboxList({
  id,
  legend,
  options,
  label,
  value,
  onChange,
  error,
}: {
  id: string;
  legend: string;
  options: string[];
  label: (option: string) => string;
  value: string[];
  onChange: (value: string[]) => void;
  error?: string;
}) {
  return (
    <FieldSet data-invalid={Boolean(error)}>
      <FieldLegend variant="label">{legend}</FieldLegend>
      <div className="grid gap-3 sm:grid-cols-2">
        {options.map((option) => (
          <Field key={option} orientation="horizontal">
            <Checkbox
              id={`${id}-${option}`}
              checked={value.includes(option)}
              onCheckedChange={(checked) =>
                // Mantém a ordem do catálogo.
                onChange(
                  checked === true
                    ? options.filter((o) => o === option || value.includes(o))
                    : value.filter((o) => o !== option),
                )
              }
              aria-invalid={Boolean(error)}
            />
            <FieldLabel htmlFor={`${id}-${option}`} className="font-normal">
              {label(option)}
            </FieldLabel>
          </Field>
        ))}
      </div>
      {error && <FieldError>{error}</FieldError>}
    </FieldSet>
  );
}
