import { usePage } from "@inertiajs/react";
import { useCallback } from "react";

/**
 * Permissões do usuário logado (vindas do backend). Só decide o que mostrar:
 * o backend continua barrando o que o papel não permite.
 */
export function useCan() {
  const { permissions } = usePage().props.auth;
  return useCallback((permission: string) => permissions.includes(permission), [permissions]);
}
