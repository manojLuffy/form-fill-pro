import { sendTabMessage } from "@/common/messaging";
import { useEffect, useState } from "react";
import { BookmarkPlus, FolderOpen, Play, Trash2, X } from "lucide-react";
import { prepare } from "@/common/prepare";
import { pageAddress, pageId, type Review, type SavedForm } from "@/common/saved-forms";

const STORAGE = "savedFormsV1";
type Props = {
  disabled: boolean;
  onBusy: (busy: boolean) => void;
  onScreen: (screen: boolean) => void;
  report: (notice?: { message: string; warning?: boolean }) => void;
};

async function activePage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const address = tab?.url ? pageAddress(tab.url) : "";
  return { address, tabId: tab?.id, id: await pageId(address) };
}

async function readForms(): Promise<SavedForm[]> {
  const data = await chrome.storage.local.get(STORAGE);
  return Array.isArray(data[STORAGE]) ? data[STORAGE] : [];
}

export default function SavedForms({ disabled, onBusy, onScreen, report }: Props) {
  const [forms, setForms] = useState<SavedForm[]>([]);
  const [current, setCurrent] = useState("");
  const [review, setReview] = useState<Review>();
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [manage, setManage] = useState(false);
  const [removing, setRemoving] = useState("");
  const here = forms.filter((f) => f.pageId === current);
  const chosen = review?.fields.filter((f) => selected.has(f.key)) ?? [];

  useEffect(() => {
    let mounted = true;
    Promise.all([activePage(), readForms()])
      .then(([page, saved]) => {
        if (mounted) {
          setCurrent(page.id);
          setForms(saved);
        }
      })
      .catch(() => {
        if (mounted) report({ message: "Could not load saved forms.", warning: true });
      });
    return () => {
      mounted = false;
    };
  }, [report]);

  function close() {
    setReview(undefined);
    setManage(false);
    setRemoving("");
    setSelected(new Set());
    setName("");
    onScreen(false);
    report();
  }

  async function act(run: () => Promise<void>, failure: string) {
    if (disabled) return;
    onBusy(true);
    report();
    try {
      await run();
    } catch {
      report({ message: failure, warning: true });
    } finally {
      onBusy(false);
    }
  }

  function start() {
    return act(async () => {
      const page = await activePage();
      if (!page.tabId || !page.address) throw Error();
      setCurrent(page.id);
      await prepare(page.tabId);
      const data: Review = await sendTabMessage(page.tabId, "reviewForm");
      if (data?.error) {
        report({ message: data.error, warning: true });
        return;
      }
      if (data?.address !== page.address) throw Error();
      if (!data.fields.length) {
        report({ message: "No answers to save. Fill a supported field first.", warning: true });
        return;
      }
      setReview(data);
      setSelected(new Set(data.fields.map((field) => field.key)));
      onScreen(true);
    }, "Open a regular web page, then try saving again.");
  }

  function save() {
    return act(async () => {
      if (!review || !chosen.length || !name.trim()) return;
      const page = await activePage();
      if (!page.address || page.address !== review.address) {
        report({ message: "Page changed. Close this review and start again.", warning: true });
        return;
      }
      const latest = await readForms();
      if (
        latest.some(
          (f) => f.pageId === page.id && f.name.toLowerCase() === name.trim().toLowerCase(),
        )
      ) {
        report({ message: "That name is already in use on this page.", warning: true });
        return;
      }
      const form: SavedForm = {
        id: crypto.randomUUID(),
        name: name.trim(),
        site: new URL(page.address).host,
        pageId: page.id,
        fields: chosen,
      };
      const next = [form, ...latest];
      await chrome.storage.local.set({ [STORAGE]: next });
      setForms(next);
      setCurrent(page.id);
      close();
      report({ message: "Saved “" + form.name + "” on this device." });
    }, "Could not save. Check your extension storage.");
  }

  function replay(id: string) {
    return act(async () => {
      const page = await activePage();
      const form = (await readForms()).find((f) => f.id === id);
      if (!page.tabId || !page.address || !form || page.id !== form.pageId) {
        report({ message: "Reopen the popup on the original page.", warning: true });
        return;
      }
      await prepare(page.tabId);
      const result = await sendTabMessage(page.tabId, "replayForm", {
        address: page.address,
        fields: form.fields,
      });
      if (result?.error) {
        report({ message: result.error, warning: true });
        return;
      }
      const count = result?.count ?? 0;
      const skipped = form.fields.length - count;
      if (!count)
        report({ message: "No empty matching fields. Existing answers were kept.", warning: true });
      else
        report({
          message:
            "Replayed " +
            count +
            (count === 1 ? " field" : " fields") +
            (skipped ? " · " + skipped + " skipped" : ""),
        });
    }, "Could not replay. Refresh the form and try again.");
  }

  function remove(id: string) {
    return act(async () => {
      const next = (await readForms()).filter((f) => f.id !== id);
      if (next.length) await chrome.storage.local.set({ [STORAGE]: next });
      else await chrome.storage.local.remove(STORAGE);
      setForms(next);
      setRemoving("");
      if (!next.length) close();
      report({ message: "Saved form deleted." });
    }, "Could not delete this form.");
  }

  if (review || manage)
    return (
      <section className="saved screen">
        <div className="row">
          <h2>{review ? "Save form" : "Manage saved forms"}</h2>
          <button aria-label="Back to main" disabled={disabled} onClick={close}>
            <X size={18} />
          </button>
        </div>
        {review ? (
          <>
            <p>
              Choose answers for <strong>{new URL(review.address).host}</strong>. Keep private
              details out. Storage is local and unencrypted.
            </p>
            <label className="name">
              Form name
              <input
                autoFocus
                maxLength={50}
                value={name}
                placeholder="e.g. Weekly check-in"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <div className="choices">
              <strong>
                {chosen.length} of {review.fields.length} selected
              </strong>
              <button
                onClick={() =>
                  setSelected(
                    chosen.length === review.fields.length
                      ? new Set()
                      : new Set(review.fields.map((f) => f.key)),
                  )
                }
              >
                {chosen.length === review.fields.length ? "Clear selection" : "Select all"}
              </button>
            </div>
            <div className="answers">
              {review.fields.map((f) => (
                <label key={f.key}>
                  <input
                    type="checkbox"
                    aria-label={f.label}
                    checked={selected.has(f.key)}
                    onChange={(e) => {
                      const next = new Set(selected);
                      if (e.target.checked) next.add(f.key);
                      else next.delete(f.key);
                      setSelected(next);
                    }}
                  />
                  <span>
                    <strong>{f.label}</strong>
                    <small>{f.display}</small>
                  </span>
                </label>
              ))}
            </div>
            <button
              className="primary"
              onClick={save}
              disabled={disabled || !name.trim() || !chosen.length}
            >
              <BookmarkPlus size={17} /> Save {chosen.length}{" "}
              {chosen.length === 1 ? "answer" : "answers"}
            </button>
          </>
        ) : (
          <>
            <p>Saved in this Chrome profile. Visit the original page to replay.</p>
            <div className="manage-list">
              {forms.map((f) => (
                <div key={f.id}>
                  <span>
                    <strong>{f.name}</strong>
                    <small>
                      {f.site} · {f.fields.length} {f.fields.length === 1 ? "field" : "fields"}
                    </small>
                  </span>
                  {removing === f.id ? (
                    <>
                      <button disabled={disabled} onClick={() => setRemoving("")}>
                        Cancel
                      </button>
                      <button className="danger" disabled={disabled} onClick={() => remove(f.id)}>
                        Delete
                      </button>
                    </>
                  ) : (
                    <button
                      aria-label={"Delete " + f.name}
                      disabled={disabled}
                      onClick={() => setRemoving(f.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    );

  return (
    <section className="saved">
      <div className="row">
        <h2>Save &amp; replay</h2>
        <button className="save" disabled={disabled} onClick={start}>
          <BookmarkPlus size={16} />
          Save form
        </button>
        {!!forms.length && (
          <button
            aria-label="Manage saved forms"
            title="Manage saved forms"
            className="manage"
            disabled={disabled}
            onClick={() => {
              setManage(true);
              onScreen(true);
              report();
            }}
          >
            <FolderOpen size={17} />
          </button>
        )}
      </div>
      {!here.length ? (
        <p>Save your answers here and reuse them in one click.</p>
      ) : (
        <div className="replays">
          {here.map((f) => (
            <button
              key={f.id}
              aria-label={"Replay " + f.name}
              disabled={disabled}
              onClick={() => replay(f.id)}
            >
              <Play size={15} fill="currentColor" />
              <strong>{f.name}</strong>
              <span>Replay</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
