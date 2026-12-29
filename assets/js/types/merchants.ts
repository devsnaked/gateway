export type MerchantStatus = "active" | "suspended";
export type RouteMethod = "pix_in" | "pix_out";
export type ProviderEnvironment = "sandbox" | "production";

export interface Merchant {
  id: string;
  name: string;
  /** Só dígitos (CPF ou CNPJ); formatado no front. */
  document: string;
  email: string;
  status: MerchantStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MerchantRow extends Merchant {
  usersCount: number;
  apiKeysCount: number;
}

export interface MerchantRoute {
  id: string;
  method: RouteMethod;
  priority: number;
  active: boolean;
  provider: { id: string; name: string; environment: ProviderEnvironment; active: boolean };
}

export interface ProviderOption {
  id: string;
  name: string;
  environment: ProviderEnvironment;
  methods: RouteMethod[];
}
