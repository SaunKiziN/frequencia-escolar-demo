"use client";

import {
  ArrowLeftRight,
  BarChart3,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  GraduationCap,
  LayoutGrid,
  LogOut,
  Menu,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { BrandMark } from "@/components/brand-mark";
import { Dialog } from "@/components/ui/dialog";
import type { AppShellUser } from "@/lib/auth/types";
import { demoName } from "@/lib/demo-brand";
import styles from "./app-shell.module.css";

type NavigationItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
  availableInDemo?: boolean;
};

const navigation: NavigationItem[] = [
  { href: "/", label: "Visão geral", icon: LayoutGrid, availableInDemo: true },
  { href: "/registrar", label: "Registrar presença", icon: ClipboardCheck, availableInDemo: true },
  { href: "/relatorios", label: "Relatórios", icon: BarChart3, availableInDemo: true },
  { href: "/turmas", label: "Turmas", icon: GraduationCap, availableInDemo: true },
  { href: "/usuarios", label: "Usuários", icon: Users, adminOnly: true, availableInDemo: true },
  { href: "/ajuda", label: "Ajuda", icon: CircleHelp, availableInDemo: true },
];

function Brand() {
  return (
    <div className={styles.brand}>
      <BrandMark className={styles.brandMark} />
      <p className={styles.brandName}>{demoName}</p>
    </div>
  );
}

function Navigation({ items, current, onNavigate, analysisSearch }: {
  items: NavigationItem[];
  current?: NavigationItem;
  onNavigate?: () => void;
  analysisSearch: string;
}) {
  return (
    <nav className={styles.navigation} aria-label="Navegação principal">
      {items.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href === "/" || href === "/relatorios" ? href + analysisSearch : href} onClick={onNavigate} className={styles.navLink}
          aria-current={current?.href === href ? "page" : undefined}>
          <Icon size={18} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}

type AccountControls = {
  user: AppShellUser;
  signOutAction?: () => Promise<void>;
  onSwitchProfile?: () => void;
};

function AccountPanel({ user, signOutAction, onSwitchProfile }: AccountControls) {
  return (
    <div className={styles.account}>
      <div className={styles.accountIdentity}>
        <span className={styles.avatar} aria-hidden="true">{user.displayName[0]}</span>
        <div className="min-w-0">
          <p className={styles.accountName}>{user.displayName}</p>
          <p className={styles.accountRole}>{user.roleLabel}</p>
        </div>
      </div>
      {onSwitchProfile ? (
        <button type="button" onClick={onSwitchProfile} className={styles.accountButton}>
          <ArrowLeftRight size={16} aria-hidden="true" />
          Trocar papel
        </button>
      ) : (
        <form action={signOutAction}>
          <button type="submit" className={styles.accountButton}>
            <LogOut size={16} aria-hidden="true" />
            Sair
          </button>
        </form>
      )}
    </div>
  );
}

export function AppShell({ children, ...account }: { children: ReactNode } & AccountControls) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const analysisSearch = search && (pathname === "/" || pathname === "/relatorios") ? "?" + search : "";
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isDemo = Boolean(account.onSwitchProfile);
  const visibleNavigation = navigation.filter((item) =>
    (!isDemo || item.availableInDemo) && (!item.adminOnly || account.user.role === "admin"),
  );
  const current = visibleNavigation.find(({ href }) => pathname === href || pathname.startsWith(href + "/"));

  useEffect(() => {
    function closeMobileMenu() {
      setMobileMenuOpen(false);
    }

    window.addEventListener("demo:request-close-mobile-menu", closeMobileMenu);
    const desktop = window.matchMedia("(min-width: 64rem)");
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) closeMobileMenu();
    }
    desktop.addEventListener("change", closeOnDesktop);

    return () => {
      window.removeEventListener("demo:request-close-mobile-menu", closeMobileMenu);
      desktop.removeEventListener("change", closeOnDesktop);
    };
  }, []);

  const closeMenu = () => setMobileMenuOpen(false);

  return (
    <div className={styles.shell}>
      <a href="#conteudo-principal" className={styles.skipLink}>Pular para o conteúdo principal</a>
      <aside className={styles.sidebar}>
        <Brand />
        <Navigation items={visibleNavigation} current={current} analysisSearch={analysisSearch} />
        <div className={styles.sidebarFooter}>
          <AccountPanel {...account} />
        </div>
      </aside>
      <div className={styles.workspace}>
        <header className={styles.header}>
          <div className={styles.headerMobile}>
            <Brand />
            <button type="button" onClick={() => setMobileMenuOpen(true)} className={styles.menuButton}
              aria-label="Abrir menu de navegação" aria-haspopup="dialog" aria-expanded={mobileMenuOpen}>
              <Menu size={19} aria-hidden="true" />
              Menu
            </button>
          </div>
          <div className={styles.headerDesktop}>
            <p className={styles.location}>
              <span>Frequência escolar</span>
              {current ? <>
                <ChevronRight size={14} aria-hidden="true" />
                <strong>{current.label}</strong>
              </> : null}
            </p>
            {isDemo ? <p className={styles.demoNotice}>
              <span className={styles.demoDot} aria-hidden="true" />
              Modo demonstração
            </p> : null}
          </div>
        </header>
        <main id="conteudo-principal" tabIndex={-1} className={styles.main}>
          {isDemo ? <p className="sr-only">Modo demonstração com dados fictícios e papéis simulados neste navegador.</p> : null}
          {children}
        </main>
      </div>
      <Dialog open={mobileMenuOpen} onOpenChange={setMobileMenuOpen} title="Menu"
        description={isDemo ? "Dados fictícios e papéis simulados neste navegador." : undefined}
        variant="drawer" closeLabel="Fechar menu" panelClassName={styles.drawer}
        overlayClassName={styles.drawerOverlay}>
        <Navigation items={visibleNavigation} current={current} onNavigate={closeMenu} analysisSearch={analysisSearch} />
        <div className={styles.drawerFooter}>
          <AccountPanel {...account} onSwitchProfile={account.onSwitchProfile && (() => {
            closeMenu();
            account.onSwitchProfile?.();
          })} />
        </div>
      </Dialog>
    </div>
  );
}

