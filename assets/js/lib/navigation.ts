import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BookOpen,
  Building2,
  KeyRound,
  LayoutDashboard,
  Plug,
  ShieldCheck,
  Users,
  Webhook,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Sem permissão: visível para qualquer usuário logado. */
  permission?: string;
}

export interface NavGroup {
  group: string;
  items: NavItem[];
}

/** Navegação do painel: sidebar, breadcrumb e busca (Ctrl+K) usam esta lista. */
export const NAV: NavGroup[] = [
  {
    group: "nav.main",
    items: [{ label: "nav.dashboard", href: "/dashboard", icon: LayoutDashboard, permission: "dashboard.view" }],
  },
  {
    group: "nav.operations",
    items: [
      { label: "nav.charges", href: "/charges", icon: ArrowDownToLine, permission: "charges.read" },
      { label: "nav.payouts", href: "/payouts", icon: ArrowUpFromLine, permission: "payouts.read" },
    ],
  },
  {
    group: "nav.registry",
    items: [
      { label: "nav.merchants", href: "/merchants", icon: Building2, permission: "merchants.read" },
      { label: "nav.providers", href: "/providers", icon: Plug, permission: "providers.read" },
    ],
  },
  {
    group: "nav.integration",
    items: [
      { label: "nav.apiKeys", href: "/api-keys", icon: KeyRound, permission: "api_keys.read" },
      { label: "nav.webhooks", href: "/webhooks", icon: Webhook, permission: "webhooks.read" },
      { label: "nav.docs", href: "/docs", icon: BookOpen },
    ],
  },
  {
    group: "nav.access",
    items: [
      { label: "nav.users", href: "/users", icon: Users, permission: "users.read" },
      { label: "nav.roles", href: "/roles", icon: ShieldCheck, permission: "roles.read" },
    ],
  },
];

/** Grupo e item da navegação que correspondem ao caminho atual. */
export function findNav(path: string): { group: NavGroup; item: NavItem } | null {
  for (const group of NAV) {
    const item = group.items.find((candidate) => path === candidate.href || path.startsWith(`${candidate.href}/`));
    if (item) return { group, item };
  }
  return null;
}
