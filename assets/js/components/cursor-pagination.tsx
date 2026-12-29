import { router } from "@inertiajs/react";
import { ChevronRight, ChevronsLeft } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import type { Page } from "@/types";

/**
 * Navegação de listas paginadas por cursor (sempre para frente; "Início"
 * volta à primeira página). Recarrega só a prop da lista.
 */
export function CursorPagination({ page, prop }: { page?: Page<unknown>; prop: string }) {
  const { t } = useTranslation();
  const params = new URLSearchParams(window.location.search);
  const onFirstPage = !params.get("cursor");

  const visit = (cursor: string | null) => {
    if (cursor) params.set("cursor", cursor);
    else params.delete("cursor");
    router.get(`${window.location.pathname}?${params}`, {}, { only: [prop], preserveState: true, preserveScroll: true });
  };

  return (
    <div className="flex items-center justify-end gap-2">
      <Button variant="outline" size="sm" disabled={onFirstPage} onClick={() => visit(null)}>
        <ChevronsLeft />
        {t("common.first")}
      </Button>
      <Button variant="outline" size="sm" disabled={!page?.hasMore} onClick={() => visit(page!.nextCursor)}>
        {t("common.next")}
        <ChevronRight />
      </Button>
    </div>
  );
}
