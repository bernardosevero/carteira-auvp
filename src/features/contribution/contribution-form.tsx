import Form from "next/form";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

/** GET form: the amount goes to ?valor= and the page calculates on the server. */
export function ContributionForm({ defaultValue }: { defaultValue: string }) {
  return (
    <Form action="/aporte" className="flex items-end gap-2">
      <Field className="flex-1">
        <FieldLabel htmlFor="contribution-amount">Valor do aporte (R$)</FieldLabel>
        <Input
          id="contribution-amount"
          name="valor"
          inputMode="decimal"
          placeholder="1.000,00"
          defaultValue={defaultValue}
          required
        />
      </Field>
      <Button type="submit">Calcular</Button>
    </Form>
  );
}
