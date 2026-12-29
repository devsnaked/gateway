import { Link, router, usePage } from "@inertiajs/react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Building2,
  ChevronsUpDown,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Plug,
  ShieldCheck,
  Users,
  Webhook,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";

import { PreferencesMenu } from "@/components/preferences-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { useCan } from "@/hooks/use-can";

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  permission: string;
}

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "nav.main",
    items: [{ label: "nav.dashboard", href: "/", icon: LayoutDashboard, permission: "dashboard.view" }],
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

export function AppSidebar() {
  const { t } = useTranslation();
  const can = useCan();
  const { url, props } = usePage();
  const user = props.auth.user!;
  const path = url.split("?")[0];

  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/">
                <Avatar className="size-8 rounded-lg">
                  <AvatarFallback className="rounded-lg bg-primary text-primary-foreground">
                    <Wallet className="size-4" />
                  </AvatarFallback>
                </Avatar>
                <span className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">{t("app.name")}</span>
                  <span className="truncate text-xs text-muted-foreground">{t("app.tagline")}</span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {NAV.map(({ group, items }) => {
          const visible = items.filter((item) => can(item.permission));
          if (visible.length === 0) return null;

          return (
            <SidebarGroup key={group}>
              <SidebarGroupLabel>{t(group)}</SidebarGroupLabel>
              <SidebarMenu>
                {visible.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      tooltip={t(item.label)}
                      isActive={item.href === "/" ? path === "/" : path.startsWith(item.href)}
                    >
                      <Link href={item.href} prefetch>
                        <item.icon />
                        <span>{t(item.label)}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          );
        })}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" data-testid="user-menu">
                  <Avatar className="size-8 rounded-lg">
                    <AvatarFallback className="rounded-lg">{initials}</AvatarFallback>
                  </Avatar>
                  <span className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{user.name}</span>
                    <span className="truncate text-xs text-muted-foreground">{user.email}</span>
                  </span>
                  <ChevronsUpDown className="ml-auto size-4" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="right" align="end" className="min-w-56">
                <DropdownMenuLabel className="font-normal">
                  <span className="block text-sm font-medium">{user.role.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {props.auth.scope && t(`scope.${props.auth.scope}`)}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <PreferencesMenu />
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => router.delete("/logout")} data-testid="logout">
                  <LogOut />
                  {t("userMenu.logout")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
