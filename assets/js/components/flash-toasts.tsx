import { usePage } from "@inertiajs/react";
import { useEffect } from "react";
import { toast } from "sonner";

import { Toaster } from "@/components/ui/sonner";

/** Mostra o flash do backend (info/error) como toast. */
export function FlashToasts() {
  const { flash } = usePage();

  useEffect(() => {
    if (flash.info) toast.success(flash.info);
    if (flash.error) toast.error(flash.error);
  }, [flash]);

  return <Toaster richColors closeButton position="top-right" />;
}
