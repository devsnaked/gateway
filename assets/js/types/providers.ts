import type { Ref } from "@/types/payments";

export type Environment = "sandbox" | "production";
export type Method = "pix_in" | "pix_out";

/** Campo de credencial declarado pelo adapter do tipo de provedor. */
export interface CredentialField {
  key: string;
  secret: boolean;
  required: boolean;
}

export interface ProviderKind {
  kind: string;
  fields: CredentialField[];
  methods: Method[];
}

/** Resumo de um campo salvo: secretos nunca trazem `value`, só `set`. */
export interface Credential extends CredentialField {
  set: boolean;
  value: string | null;
}

export interface Provider {
  id: string;
  name: string;
  kind: string;
  environment: Environment;
  active: boolean;
  lastCheckedAt: string | null;
  lastCheckError: string | null;
  insertedAt: string;
  routesCount: number;
}

export interface ProviderRoute {
  id: string;
  merchant: Ref;
  method: Method;
  priority: number;
  active: boolean;
}

export interface ProviderDetail extends Provider {
  methods: Method[];
  credentials: Credential[];
  routes: ProviderRoute[];
}

export type CheckResult =
  | { ok: true; availableCents: number; blockedCents: number }
  | { ok: false; error: string };
