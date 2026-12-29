import { toast } from "sonner";

/** Ações sem formulário (switch, exclusão): mostra o primeiro erro devolvido como toast. */
export function toastErrors(errors: Record<string, string>) {
  const [message] = Object.values(errors);
  if (message) toast.error(message);
}
