import React, { useEffect, useState } from "react";
import { Card } from "@/common/components";
import { Keyboard } from "lucide-react";

interface CommandInfo {
  name: string;
  description: string;
  shortcut: string;
}

const COMMAND_DESCRIPTIONS: Record<string, string> = {
  fill_all_inputs: "Fill all detected form fields on the page",
  fill_this_form: "Fill only the form containing the focused element",
  fill_this_input: "Fill only the currently focused input",
};

export const KeyboardShortcuts: React.FC = () => {
  const [commands, setCommands] = useState<CommandInfo[]>([]);

  useEffect(() => {
    chrome.commands.getAll((cmds) => {
      setCommands(
        cmds
          .filter((c) => c.name && c.name !== "_execute_action")
          .map((c) => ({
            name: c.name || "",
            description: COMMAND_DESCRIPTIONS[c.name || ""] || c.description || "",
            shortcut: c.shortcut || "Not set",
          })),
      );
    });
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          Keyboard Shortcuts
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          View and manage keyboard shortcuts for quick form filling.
        </p>
      </div>

      <Card>
        <div className="overflow-hidden rounded-md border border-gray-200 dark:border-gray-700">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/50">
                <th className="px-4 py-2.5 text-left font-medium text-gray-600 dark:text-gray-400">
                  Command
                </th>
                <th className="px-4 py-2.5 text-left font-medium text-gray-600 dark:text-gray-400">
                  Description
                </th>
                <th className="px-4 py-2.5 text-left font-medium text-gray-600 dark:text-gray-400">
                  Shortcut
                </th>
              </tr>
            </thead>
            <tbody>
              {commands.map((cmd) => (
                <tr
                  key={cmd.name}
                  className="border-b border-gray-200 last:border-0 dark:border-gray-700"
                >
                  <td className="px-4 py-2.5 font-mono text-xs text-gray-700 dark:text-gray-300">
                    {cmd.name}
                  </td>
                  <td className="px-4 py-2.5 text-gray-600 dark:text-gray-400">
                    {cmd.description}
                  </td>
                  <td className="px-4 py-2.5">
                    <kbd className="inline-block rounded border border-gray-300 bg-gray-50 px-2 py-0.5 text-xs font-mono text-gray-700 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-300">
                      {cmd.shortcut}
                    </kbd>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <div className="flex items-start gap-3">
          <Keyboard className="h-5 w-5 shrink-0 text-gray-400 mt-0.5" />
          <div>
            <p className="text-sm text-gray-700 dark:text-gray-300">
              To change keyboard shortcuts, visit your browser's extension shortcut settings.
            </p>
            <button
              onClick={() => chrome.tabs.create({ url: "chrome://extensions/shortcuts" })}
              className="mt-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              Open extension shortcuts settings &rarr;
            </button>
          </div>
        </div>
      </Card>
    </div>
  );
};
