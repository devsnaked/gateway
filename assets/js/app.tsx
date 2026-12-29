import { createInertiaApp } from "@inertiajs/react";
import { createRoot } from "react-dom/client";

import { setupI18n } from "@/i18n";
import AppLayout from "@/layouts/app-layout";
import GuestLayout from "@/layouts/guest-layout";
import type { SharedProps } from "@/types";

// Páginas sem layout próprio usam o painel quando há usuário logado e o
// layout de visitante caso contrário (login, erros sem sessão). No Inertia v3
// o callback recebe as props da página e devolve o componente de layout.
const defaultLayout = (props: SharedProps) => (props.auth.user ? AppLayout : GuestLayout);

createInertiaApp({
  // o Phoenix lê o token CSRF do header x-csrf-token
  http: { xsrfHeaderName: "x-csrf-token" },
  progress: { color: "var(--primary)", delay: 150 },
  resolve: async (name) => {
    // A página é escolhida pelo servidor em runtime; o import dinâmico gera um chunk por página.
    const page = await import(`./pages/${name}.tsx`);
    page.default.layout ??= defaultLayout;
    return page;
  },
  setup({ el, App, props }) {
    setupI18n(props.initialPage.props.locale);
    createRoot(el).render(<App {...props} />);
  },
});
