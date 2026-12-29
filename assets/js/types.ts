export type Locale = "pt-BR" | "en";
export type Scope = "platform" | "merchant";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: { id: string; key: string | null; name: string };
}

export interface Auth {
  user: AuthUser | null;
  permissions: string[];
  scope: Scope | null;
}

export interface SharedProps {
  auth: Auth;
  locale: Locale;
  [key: string]: unknown;
}

/** Página de uma lista paginada por cursor (props camelCase vindas do backend). */
export interface Page<T> {
  data: T[];
  hasMore: boolean;
  nextCursor: string | null;
}

declare module "@inertiajs/core" {
  export interface InertiaConfig {
    sharedPageProps: SharedProps;
    flashDataType: { info?: string; error?: string };
  }
}
