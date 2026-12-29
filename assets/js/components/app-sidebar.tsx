import { Link, router, usePage } from "@inertiajs/react";
import { ChevronsUpDown, LogOut, Zap } from "lucide-react";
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
import { NAV } from "@/lib/navigation";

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
              <Link href="/dashboard">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
                  <Zap className="size-4" fill="currentColor" />
                </span>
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
                      isActive={path.startsWith(item.href)}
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
