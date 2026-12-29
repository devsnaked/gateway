import type { ReactNode } from "react";

import { FlashToasts } from "@/components/flash-toasts";
import { useLocaleSync } from "@/hooks/use-locale-sync";

/** Layout das páginas públicas (home): a própria página desenha topo e rodapé. */
export default function PublicLayout({ children }: { children: ReactNode }) {
  useLocaleSync();

  return (
    <>
      {children}
      <FlashToasts />
    </>
  );
}
