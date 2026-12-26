import React from "react";
import { cn } from "@/common/cn";
import { NAV_ITEMS, type OptionsPage } from "../pages";
import { Badge } from "@/common/components";
import { Settings, ListPlus, Users, Keyboard, HardDrive, Sparkles, X } from "lucide-react";

const ICON_MAP: Record<string, React.FC<{ className?: string }>> = {
  Settings,
  ListPlus,
  Users,
  Keyboard,
  HardDrive,
  Sparkles,
};

interface SidebarProps {
  activePage: OptionsPage;
  onNavigate: (page: OptionsPage) => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  mobileOpen,
  onMobileClose,
}) => {
  const nav = (
    <nav className="flex flex-col gap-0.5">
      {NAV_ITEMS.map((item) => {
        const Icon = ICON_MAP[item.icon] || Settings;
        const active = activePage === item.id;

        return (
          <button
            key={item.id}
            onClick={() => {
              onNavigate(item.id);
              onMobileClose();
            }}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300"
                : "text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {item.label}
            {item.badge && (
              <Badge variant="warning" className="ml-auto text-[10px]">
                {item.badge}
              </Badge>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-black/30 lg:hidden" onClick={onMobileClose} />
      )}

      {/* Sidebar panel */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900 lg:static lg:z-auto",
          "transition-transform duration-200 lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        {/* Logo */}
        <div className="flex items-center gap-2.5 border-b border-gray-200 dark:border-gray-700 px-4 py-4">
          <img src="/icons/icon-48.png" width="28" height="28" alt="" />
          <span className="text-base font-bold text-gray-900 dark:text-gray-100">
            Form Fill Pro
          </span>
          {/* Mobile close */}
          <button
            onClick={onMobileClose}
            className="ml-auto rounded-md p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3">{nav}</div>

        {/* Footer */}
        <div className="border-t border-gray-200 dark:border-gray-700 px-4 py-3">
          <p className="text-xs text-gray-400 dark:text-gray-500">
            v{chrome.runtime.getManifest().version}
          </p>
        </div>
      </aside>
    </>
  );
};
