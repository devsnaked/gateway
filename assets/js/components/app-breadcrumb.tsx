import { Link, usePage } from "@inertiajs/react";
import { Fragment } from "react";
import { useTranslation } from "react-i18next";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { findNav } from "@/lib/navigation";

/** Breadcrumb derivado da URL: seção › página › detalhe. */
export function AppBreadcrumb() {
  const { t } = useTranslation();
  const path = usePage().url.split("?")[0];
  const match = findNav(path);
  if (!match) return null;

  const isDetail = path !== match.item.href;
  const crumbs: { label: string; href?: string }[] = [
    { label: t(match.group.group) },
    { label: t(match.item.label), href: isDetail ? match.item.href : undefined },
    ...(isDetail ? [{ label: t("shell.details") }] : []),
  ];

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {crumbs.map((crumb, index) => (
          <Fragment key={index}>
            {index > 0 && <BreadcrumbSeparator className={index === 1 ? "hidden md:block" : undefined} />}
            <BreadcrumbItem className={index === 0 ? "hidden md:block" : undefined}>
              {index === crumbs.length - 1 ? (
                <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
              ) : crumb.href ? (
                <BreadcrumbLink asChild>
                  <Link href={crumb.href}>{crumb.label}</Link>
                </BreadcrumbLink>
              ) : (
                <span>{crumb.label}</span>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
