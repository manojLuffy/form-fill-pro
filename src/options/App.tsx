import { useEffect, useState } from "react";
import { useOptionsStore } from "@/common/store";
import { ToastProvider } from "@/common/components";
import { Sidebar } from "./components/Sidebar";
import { Header } from "./components/Header";
import type { OptionsPage } from "./pages";

// Lazy page imports
import { GeneralSettings } from "./pages/GeneralSettings";
import { CustomFields } from "./pages/CustomFields";
import { Profiles } from "./pages/Profiles";
import { KeyboardShortcuts } from "./pages/KeyboardShortcuts";
import { BackupRestore } from "./pages/BackupRestore";
import { AISettings } from "./pages/AISettings";

function PageContent({ page }: { page: OptionsPage }) {
  switch (page) {
    case "general":
      return <GeneralSettings />;
    case "custom-fields":
      return <CustomFields />;
    case "profiles":
      return <Profiles />;
    case "keyboard-shortcuts":
      return <KeyboardShortcuts />;
    case "backup-restore":
      return <BackupRestore />;
    case "ai-settings":
      return <AISettings />;
  }
}

export default function App() {
  const [page, setPage] = useState<OptionsPage>("general");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { loading, load } = useOptionsStore();

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-50 dark:bg-gray-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
          <p className="text-sm text-gray-500 dark:text-gray-400">Loading settings...</p>
        </div>
      </div>
    );
  }

  return (
    <ToastProvider>
      <div className="flex h-screen bg-gray-50 dark:bg-gray-950">
        <Sidebar
          activePage={page}
          onNavigate={setPage}
          mobileOpen={mobileMenuOpen}
          onMobileClose={() => setMobileMenuOpen(false)}
        />
        <div className="flex flex-1 flex-col overflow-hidden">
          <Header onMenuClick={() => setMobileMenuOpen(true)} />
          <main className="flex-1 overflow-y-auto p-6">
            <div className="mx-auto max-w-3xl">
              <PageContent page={page} />
            </div>
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
