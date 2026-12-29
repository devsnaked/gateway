import type { Scope } from "@/types";
import type { Ref } from "@/types/payments";

/** Resumo de papel (selects e badges). `key` só existe nos papéis de sistema. */
export interface RoleRef {
  id: string;
  key: string | null;
  name: string;
  scope: Scope;
}

export interface AccessUser {
  id: string;
  name: string;
  email: string;
  active: boolean;
  createdAt: string;
  role: RoleRef;
  merchant: Ref | null;
}

export interface Role extends RoleRef {
  description: string | null;
  permissions: string[];
  system: boolean;
  usersCount: number;
}

/** Permissão do catálogo (`Core.Authz.catalog/0`) e os escopos em que cabe. */
export interface CatalogEntry {
  name: string;
  scopes: Scope[];
}
