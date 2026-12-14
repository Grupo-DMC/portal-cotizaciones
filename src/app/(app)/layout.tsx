import { Suspense } from "react";
import { AppNav } from "@/components/app-nav";
import { AvisoUrl } from "@/components/ui/aviso-url";
import { AvisosProvider } from "@/components/ui/avisos";
import { cerrarSesion } from "@/app/login/actions";
import { puede, requireUser } from "@/server/auth/dal";
import { puedeUsarDemo } from "@/server/auth/demo";
import { bandejaDe, estadoDemo } from "@/server/data/queries";
import { GRUPOS, PAGINAS } from "@/lib/permisos";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // El layout no se vuelve a renderizar al navegar: las actions que cambian datos revalidan el layout.
  const [bandeja, demo] = await Promise.all([bandejaDe(user), puedeUsarDemo(user) ? estadoDemo() : null]);

  // El menú muestra solo lo que el rol puede abrir (la autorización real se hace en cada página/acción).
  const grupos = GRUPOS.map((g) => ({
    grupo: g,
    items: PAGINAS.filter((p) => p.grupo === g && puede(user, p.codigo)).map((p) => ({ href: p.href, label: p.label })),
  })).filter((g) => g.items.length > 0);

  return (
    <AvisosProvider>
      <Suspense fallback={null}>
        <AvisoUrl />
      </Suspense>
      <div className="app">
        <a className="skip-link" href="#contenido">Saltar al contenido</a>
        <AppNav
          grupos={grupos}
          nombre={user.nombre}
          rol={user.rol.nombre}
          bandeja={bandeja}
          demo={demo}
          cerrarSesion={
            <form action={cerrarSesion}>
              <button type="submit" className="btn-logout">
                Salir
              </button>
            </form>
          }
        />
        <main className="wrap" id="contenido" tabIndex={-1}>
          {children}
        </main>
        <footer className="foot">
          <span>Comercializadora DMC S.p.A. · Sistema de cotizaciones</span>
          <span>v1.0</span>
        </footer>
      </div>
    </AvisosProvider>
  );
}
