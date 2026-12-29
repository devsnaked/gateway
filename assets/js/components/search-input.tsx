import { router } from "@inertiajs/react";
import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Input } from "@/components/ui/input";

const DEBOUNCE_MS = 300;

/**
 * Busca da lista feita no servidor (`?q=`). Mudar a busca volta para a
 * primeira página (remove `cursor`) e recarrega só as props `only` e `filters`.
 */
export function SearchInput({
  value: initial,
  only,
  placeholder,
}: {
  value?: string;
  only: string[];
  placeholder?: string;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(initial ?? "");
  const timer = useRef<number>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const apply = (next: string) => {
    clearTimeout(timer.current);
    const params = new URLSearchParams(window.location.search);
    const term = next.trim();
    if (term === (params.get("q") ?? "")) return;
    params.delete("cursor");
    if (term) params.set("q", term);
    else params.delete("q");
    const query = params.toString();
    router.get(
      `${window.location.pathname}${query ? `?${query}` : ""}`,
      {},
      { only: [...only, "filters"], preserveState: true, preserveScroll: true, replace: true },
    );
  };

  const change = (next: string) => {
    setValue(next);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => apply(next), DEBOUNCE_MS);
  };

  const clear = () => {
    setValue("");
    apply("");
  };

  return (
    <div className="relative w-full sm:w-72">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        value={value}
        onChange={(event) => change(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.preventDefault();
            clear();
          }
        }}
        placeholder={placeholder ?? t("common.search")}
        aria-label={placeholder ?? t("common.search")}
        className="pr-8 pl-8 [&::-webkit-search-cancel-button]:hidden"
        data-testid="list-search"
      />
      {value && (
        <button
          type="button"
          onClick={clear}
          aria-label={t("common.clearSearch")}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded-sm text-muted-foreground hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          data-testid="list-search-clear"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
