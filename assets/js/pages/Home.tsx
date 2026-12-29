import { Head, Link, usePage } from "@inertiajs/react";
import { ArrowRight, Settings2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { BrandLogo } from "@/components/brand-logo";
import { PreferencesMenu } from "@/components/preferences-menu";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import PublicLayout from "@/layouts/public-layout";

const HIGHLIGHTS = ["charges", "payouts", "webhooks"];

export default function Home() {
  const { t } = useTranslation();
  const { auth } = usePage().props;
  const panel = auth.user ? { href: "/dashboard", label: t("home.goToPanel") } : { href: "/login", label: t("home.signIn") };

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <Head title={t("home.hero.title")} />

      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
        <Link href="/">
          <BrandLogo />
        </Link>
        <div className="flex items-center gap-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="preferences" data-testid="home-preferences">
                <Settings2 />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-48">
              <PreferencesMenu />
            </DropdownMenuContent>
          </DropdownMenu>
          <Button size="sm" asChild data-testid="home-panel-link">
            <Link href={panel.href}>{panel.label}</Link>
          </Button>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-3xl px-6 pt-16 pb-12 text-center duration-500 animate-in fade-in-0 sm:pt-24">
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">{t("home.hero.title")}</h1>
          <p className="mx-auto mt-5 max-w-xl text-base text-muted-foreground text-pretty sm:text-lg">
            {t("home.hero.subtitle")}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-2">
            <Button size="lg" asChild>
              <Link href={auth.user ? "/dashboard" : "/login"}>
                {t("home.hero.primary")}
                <ArrowRight />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/docs">{t("home.hero.secondary")}</Link>
            </Button>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 duration-700 animate-in fade-in-0 slide-in-from-bottom-4">
          <div className="overflow-hidden rounded-xl border bg-muted/40 p-2 shadow-xl shadow-primary/5">
            <img
              src="/images/dashboard-light.jpg"
              alt={t("home.screenshotAlt")}
              className="block w-full rounded-lg border dark:hidden"
            />
            <img
              src="/images/dashboard-dark.jpg"
              alt={t("home.screenshotAlt")}
              className="hidden w-full rounded-lg border dark:block"
            />
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-8 px-6 py-20 sm:grid-cols-3">
          {HIGHLIGHTS.map((key) => (
            <div key={key} className="space-y-1.5">
              <h2 className="text-sm font-semibold">{t(`home.highlights.${key}.title`)}</h2>
              <p className="text-sm text-muted-foreground">{t(`home.highlights.${key}.description`)}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6 text-xs text-muted-foreground">
          <span>{t("home.footer.rights")}</span>
          <nav className="flex items-center gap-4">
            <Link href="/docs" className="hover:text-foreground">
              {t("home.nav.docs")}
            </Link>
            <a href="/api/health" className="hover:text-foreground">
              {t("home.footer.health")}
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

Home.layout = PublicLayout;
