import React, { useRef } from "react";
import { useOptionsStore } from "@/common/store";
import { Card, Button, useToast } from "@/common/components";
import {
  exportOptionsAsBase64,
  exportOptionsAsJson,
  downloadAsFile,
  generateBackupFilename,
  parseBackupFile,
} from "@/common/backup";
import { Download, Upload, Copy, FileText, FileJson } from "lucide-react";

export const BackupRestore: React.FC = () => {
  const { options, replaceOptions } = useOptionsStore();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!options) return null;

  const handleExportBase64 = () => {
    const content = exportOptionsAsBase64(options);
    downloadAsFile(content, generateBackupFilename());
    toast("Settings exported as Base64 file");
  };

  const handleExportJson = () => {
    const content = exportOptionsAsJson(options);
    downloadAsFile(content, generateBackupFilename().replace(".txt", ".json"));
    toast("Settings exported as JSON file");
  };

  const handleCopyJson = async () => {
    const content = exportOptionsAsJson(options);
    await navigator.clipboard.writeText(content);
    toast("Settings copied to clipboard");
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = parseBackupFile(reader.result as string, options);
        if (!window.confirm("Replace fill rules, profiles and preferences with this backup?"))
          return;
        await replaceOptions(parsed);
        toast("Fill settings restored");
      } catch (err) {
        toast(err instanceof Error ? err.message : "Failed to import settings", "error");
      }
    };
    reader.onerror = () => toast("Could not read this backup.", "error");
    reader.readAsText(file);

    // Reset so the same file can be re-imported
    e.target.value = "";
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Backup & Restore</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Export your settings for safekeeping or transfer them to another browser.
        </p>
      </div>

      {/* Export */}
      <Card title="Export Settings" description="Download or copy your current settings.">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={handleExportBase64}>
            <FileText className="mr-1.5 h-4 w-4" />
            Export as Base64
          </Button>
          <Button variant="secondary" onClick={handleExportJson}>
            <FileJson className="mr-1.5 h-4 w-4" />
            Export as JSON
          </Button>
          <Button variant="secondary" onClick={handleCopyJson}>
            <Copy className="mr-1.5 h-4 w-4" />
            Copy as JSON
          </Button>
        </div>
      </Card>

      {/* Import */}
      <Card
        title="Import Settings"
        description="Restore settings from a previously exported file. AI settings, sync preferences and the test password stay unchanged."
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.json"
          onChange={handleImport}
          className="hidden"
        />
        <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
          <Upload className="mr-1.5 h-4 w-4" />
          Choose File
        </Button>
      </Card>

      {/* Info */}
      <Card>
        <div className="flex items-start gap-3">
          <Download className="h-5 w-5 shrink-0 text-gray-400 mt-0.5" />
          <div>
            <p className="text-sm text-gray-700 dark:text-gray-300">
              We recommend exporting a backup before making major changes to your settings.
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Exports exclude the API key, AI settings and test password. Both formats are readable.
              Review your custom values and profile patterns before sharing.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
};
