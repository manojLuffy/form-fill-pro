export type OptionsPage =
  | "general"
  | "custom-fields"
  | "profiles"
  | "keyboard-shortcuts"
  | "backup-restore"
  | "ai-settings";

export interface NavItem {
  id: OptionsPage;
  label: string;
  icon: string; // lucide icon name
  badge?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { id: "general", label: "General Settings", icon: "Settings" },
  { id: "custom-fields", label: "Custom Fields", icon: "ListPlus" },
  { id: "profiles", label: "Profiles", icon: "Users" },
  { id: "keyboard-shortcuts", label: "Keyboard Shortcuts", icon: "Keyboard" },
  { id: "backup-restore", label: "Backup & Restore", icon: "HardDrive" },
  { id: "ai-settings", label: "AI Settings", icon: "Sparkles" },
];
