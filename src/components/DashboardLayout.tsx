import { ReactNode, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { NavLink, Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Sunrise,
  Building2,
  Megaphone,
  Upload,
  Kanban,
  ClipboardCheck,
  LogOut,
  Menu,
  X,
  FileText,
  Send,
  CalendarClock,
  BarChart3,
  ChevronLeft,
  Settings,
  MessageSquareDot,
  Users,
  BookOpen,
} from "lucide-react";
import { cn } from "@/lib/utils";
import RevenueProgressBar from "@/components/RevenueProgressBar";
import { useTeamRole, ROLE_LABELS } from "@/hooks/useTeamRole";

const allNavItems = [
  { to: "/dashboard",    icon: Sunrise,         label: "Daily Briefing", roles: ["admin","growth_manager","operator","va","observer"] },
  { to: "/brands",       icon: Building2,       label: "Brands",         roles: ["admin","growth_manager"] },
  { to: "/campaigns",    icon: Megaphone,       label: "Campaigns",      roles: ["admin","growth_manager"] },
  { to: "/templates",    icon: FileText,        label: "Templates",      roles: ["admin","growth_manager"] },
  { to: "/template-library", icon: BookOpen,   label: "Template Library", roles: ["admin","growth_manager"] },
  { to: "/leads/import", icon: Upload,          label: "Add Leads",      roles: ["admin","growth_manager"] },
  { to: "/pipeline",     icon: Kanban,          label: "Pipeline",       roles: ["admin","growth_manager","observer"] },
  { to: "/outreach",     icon: Send,            label: "Outreach",       roles: ["admin","growth_manager","operator","va"] },
  { to: "/followups",    icon: CalendarClock,   label: "Follow-ups",     roles: ["admin","growth_manager","operator","va"] },
  { to: "/review",       icon: ClipboardCheck,  label: "Review Queue",   roles: ["admin","growth_manager"] },
  { to: "/analytics",    icon: BarChart3,       label: "Analytics",      roles: ["admin","growth_manager","observer"] },
  { to: "/inbound-dm",   icon: MessageSquareDot,label: "Inbound DM",     roles: ["admin","growth_manager"] },
  { to: "/team",         icon: Users,           label: "Team",           roles: ["admin"] },
  { to: "/settings",     icon: Settings,        label: "Settings",       roles: ["admin","growth_manager","operator","va","observer"] },
];

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const { signOut, user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const isHome = location.pathname === "/dashboard";
  const { role } = useTeamRole();
  const navItems = allNavItems.filter((item) => item.roles.includes(role));

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-60 flex-col transition-transform duration-200 md:static md:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
        style={{ background: "hsl(219 47% 9%)" }}
      >
        {/* Logo - always links home */}
        <Link
          to="/"
          onClick={() => setSidebarOpen(false)}
          className="flex h-16 items-center px-5 border-b gap-2 hover:opacity-90 transition-opacity"
          style={{ borderColor: "hsl(217 30% 14%)" }}
        >
          <img
            src="/opshelm-logo.png"
            alt="OpsHelm OS"
            className="h-8 w-auto flex-1 min-w-0 object-left object-contain"
            draggable={false}
          />
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto md:hidden shrink-0"
            style={{ color: "rgba(255,255,255,0.8)" }}
            onClick={(e) => { e.preventDefault(); setSidebarOpen(false); }}
          >
            <X className="h-5 w-5" />
          </Button>
        </Link>

        {/* Nav items */}
        <nav className="flex-1 space-y-0.5 px-3 py-4 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/dashboard"}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-all duration-150",
                  isActive
                    ? "text-white"
                    : "hover:translate-x-0.5"
                )
              }
              style={({ isActive }) =>
                isActive
                  ? { background: "hsl(217 35% 18%)", color: "hsl(195 68% 68%)" }
                  : { color: "rgba(255,255,255,0.82)" }
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon
                    className="h-4 w-4 shrink-0"
                    style={{ color: isActive ? "hsl(195 68% 68%)" : "rgba(255,255,255,0.75)" }}
                  />
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* User footer */}
        <div className="p-4" style={{ borderTop: "1px solid hsl(217 30% 14%)" }}>
          <div className="flex items-center gap-3">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold"
              style={{ background: "hsl(217 35% 18%)", color: "rgba(255,255,255,0.9)" }}
            >
              {user?.email?.[0]?.toUpperCase() ?? "U"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="truncate text-xs font-medium" style={{ color: "rgba(255,255,255,0.85)" }}>
                {user?.email}
              </p>
              <p className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>{ROLE_LABELS[role]}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={signOut}
              style={{ color: "rgba(255,255,255,0.6)" }}
              className="hover:bg-white/10"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top bar - always visible on all screen sizes */}
        <header className="flex h-14 items-center gap-3 border-b bg-card px-4">
          {/* Hamburger - only needed on mobile since desktop has a permanent sidebar */}
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setSidebarOpen(true)}>
            <Menu className="h-5 w-5" />
          </Button>

          {/* Mobile: show logo. Desktop: show back link when not on home */}
          <Link to="/" className="md:hidden">
            <img src="/opshelm-logo.png" alt="OpsHelm OS" className="h-7 w-auto" draggable={false} />
          </Link>

          {!isHome && (
            <Link
              to="/dashboard"
              className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
              Dashboard
            </Link>
          )}

          {/* Revenue progress - right side, always visible */}
          <RevenueProgressBar />
        </header>

        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
