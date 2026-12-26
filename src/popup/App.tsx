import { useEffect, useState } from "react";
import { sendMessage } from "@/common/messaging";
import { getOptions } from "@/common/storage";
import type { IFormFillOptions } from "@/common/types";
import {
  Settings,
  FileCheck2,
  ClipboardList,
  TextCursorInput,
  Undo2,
  Braces,
  Copy,
  Sparkles,
  Check,
  ArrowRight,
  LoaderCircle,
  CircleHelp,
  ShieldCheck,
  X,
} from "lucide-react";
import SavedForms from "./SavedForms";
import "./popup.css";

type Action = "fillAll" | "fillForm" | "fillInput" | "undoFill" | "previewSteps" | "aiFillAll";
type Notice = { message: string; warning?: boolean };

export default function App() {
  const [options, setOptions] = useState<IFormFillOptions>();
  const [tabId, setTabId] = useState<number>();
  const [profileId, setProfileId] = useState("");
  const [auto, setAuto] = useState("Auto");
  const [busy, setBusy] = useState<Action>();
  const [notice, setNotice] = useState<Notice>();
  const [steps, setSteps] = useState("");
  const [shortcut, setShortcut] = useState("");
  const [persona, setPersona] = useState("");
  const [prompt, setPrompt] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedScreen, setSavedScreen] = useState(false);
  const ai = options?.aiSettings;

  useEffect(() => {
    const init = async () => {
      const [opts, [tab], commands] = await Promise.all([
        getOptions(),
        chrome.tabs.query({ active: true, currentWindow: true }),
        chrome.commands.getAll(),
      ]);
      setShortcut(commands.find((command) => command.name === "fill_all_inputs")?.shortcut || "");
      setOptions(opts);
      setPersona(opts.aiSettings.activePersonaId || "");
      if (!tab?.id) return;
      setTabId(tab.id);
      for (const profile of opts.profiles) {
        try {
          if (profile.urlMatch && new RegExp(profile.urlMatch, "i").test(tab.url || "")) {
            setAuto("Auto · " + profile.name);
            break;
          }
        } catch {
          /* ignore a malformed legacy profile */
        }
      }
      const previous = await sendMessage("getProfileOverride", { tabId: tab.id });
      if (opts.profiles.some((p) => p.id === previous?.profileId))
        setProfileId(previous.profileId!);
    };
    init().catch(() =>
      setNotice({ warning: true, message: "Could not load settings. Reopen the popup." }),
    );
  }, []);

  async function run(action: Action) {
    if (busy) return;
    setBusy(action);
    setNotice(undefined);
    setSteps("");
    try {
      if (action === "previewSteps") {
        const result = await sendMessage("previewSteps");
        if (result?.steps) setSteps(result.steps);
        else
          setNotice({
            warning: true,
            message:
              result?.error || "No repeatable fields. Run a regular fill on this page first.",
          });
        return;
      }
      const result =
        action === "aiFillAll"
          ? await sendMessage(action, {
              customPrompt: prompt || undefined,
              personaId: persona || undefined,
            })
          : await sendMessage(action);
      const count = result?.count || 0;
      if (result?.error) setNotice({ warning: true, message: result.error });
      else if (count)
        setNotice({
          message:
            (action === "undoFill" ? "Restored " : "Filled ") +
            count +
            (count === 1 ? " field" : " fields"),
        });
      else
        setNotice({
          warning: true,
          message:
            action === "undoFill"
              ? "No unchanged fields to restore."
              : action === "fillInput" || action === "fillForm"
                ? "Click an empty field in the form first."
                : "No eligible fields changed on this page.",
        });
    } catch {
      setNotice({ warning: true, message: "Unable to reach the page. Refresh it and try again." });
    } finally {
      setBusy(undefined);
    }
  }

  const pending = saving || !!busy || !options;
  return (
    <main className="panel">
      <header>
        <img src="/icons/icon-48.png" width="36" height="36" alt="" />
        <h1>Form Fill Pro</h1>
        <button
          aria-label="Settings"
          title="Settings"
          className="settings"
          onClick={() => chrome.runtime.openOptionsPage()}
        >
          <Settings size={19} />
        </button>
      </header>
      {steps ? (
        <section className="preview">
          <div className="row">
            <h2>Playwright steps</h2>
            <button
              aria-label="Back to fill"
              onClick={() => {
                setSteps("");
                setNotice(undefined);
              }}
            >
              <X size={18} />
            </button>
          </div>
          <p>
            Review the values before sharing. Passwords, ambiguous selectors and some controls are
            omitted.
          </p>
          <textarea
            aria-label="Playwright code"
            readOnly
            value={steps}
            onFocus={(e) => e.target.select()}
          />
          <button
            className="primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(steps);
                setNotice({ message: "Steps copied" });
              } catch {
                setNotice({ warning: true, message: "Select the steps above and copy manually." });
              }
            }}
          >
            <Copy size={16} />
            Copy steps
          </button>
        </section>
      ) : (
        <>
          <div hidden={savedScreen}>
            {!!options?.profiles.length && (
              <select
                aria-label="Profile"
                value={profileId}
                onChange={async (e) => {
                  const id = e.target.value;
                  if (tabId)
                    await sendMessage("setProfileOverride", { tabId, profileId: id || null });
                  setProfileId(id);
                }}
              >
                <option value="">{auto}</option>
                {options.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            <button
              className="primary"
              aria-label="Fill page"
              disabled={pending}
              onClick={() => run("fillAll")}
            >
              {busy === "fillAll" ? (
                <LoaderCircle className="animate-spin" size={19} />
              ) : (
                <ClipboardList size={19} />
              )}
              Fill page{" "}
              {shortcut ? <kbd>{shortcut}</kbd> : <ArrowRight className="ml-auto" size={16} />}
            </button>
            <div className="pair">
              <button disabled={pending} onClick={() => run("fillForm")}>
                <FileCheck2 size={16} />
                Fill form
              </button>
              <button disabled={pending} onClick={() => run("fillInput")}>
                <TextCursorInput size={16} />
                Fill field
              </button>
            </div>
            <p className="hint">Fill uses test data. Click a field first to target it.</p>
          </div>
          <SavedForms
            disabled={pending}
            report={setNotice}
            onBusy={setSaving}
            onScreen={setSavedScreen}
          />
          <div hidden={savedScreen}>
            <div className="tools">
              <button disabled={pending} onClick={() => run("undoFill")}>
                <Undo2 size={17} />
                Undo last fill
              </button>
              <button disabled={pending} onClick={() => run("previewSteps")}>
                <Braces size={17} />
                Playwright steps
                <ArrowRight className="ml-auto" size={15} />
              </button>
            </div>
            {ai?.enabled && (
              <section className="ai">
                {ai.engine === "cloud" && ai.mode === "persona" && (
                  <select
                    aria-label="Persona"
                    value={persona}
                    onChange={(e) => setPersona(e.target.value)}
                  >
                    <option value="">Select persona</option>
                    {ai.personas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                )}
                {ai.engine === "cloud" && ai.mode === "context" && (
                  <input
                    aria-label="Instructions"
                    placeholder="Optional instructions"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                  />
                )}
                <button disabled={pending} onClick={() => run("aiFillAll")}>
                  <Sparkles size={16} />
                  {busy === "aiFillAll"
                    ? "Working…"
                    : ai.engine === "cloud"
                      ? "Fill with " + ai.provider
                      : "Fill with local AI"}
                </button>
              </section>
            )}
          </div>
        </>
      )}
      <footer role="status" aria-live="polite" className={notice?.warning ? "warning" : ""}>
        {notice ? (
          notice.warning ? (
            <CircleHelp size={16} />
          ) : (
            <Check size={16} />
          )
        ) : (
          <ShieldCheck size={16} />
        )}
        {notice?.message ||
          (savedScreen
            ? "Saved locally · No sync or cloud backup"
            : steps
              ? "Review before copying"
              : options?.ignoreFieldsWithContent
                ? "Existing entries are kept"
                : "Existing entries can be replaced")}
      </footer>
    </main>
  );
}
