import React, { useState, useEffect } from "react";
import { Modal, Input, Button } from "@/common/components";

interface ProfileEditorProps {
  open: boolean;
  onClose: () => void;
  onSave: (name: string, urlMatch: string) => void;
  initial?: { name: string; urlMatch: string };
}

export const ProfileEditor: React.FC<ProfileEditorProps> = ({
  open,
  onClose,
  onSave,
  initial,
}) => {
  const [name, setName] = useState("");
  const [urlMatch, setUrlMatch] = useState("");
  const [error, setError] = useState("");
  const [urlError, setUrlError] = useState("");

  useEffect(() => {
    if (open) {
      setName(initial?.name || "");
      setUrlMatch(initial?.urlMatch || "");
      setError("");
      setUrlError("");
    }
  }, [open, initial]);

  const handleSave = () => {
    if (!name.trim()) {
      setError("Profile name is required.");
      return;
    }
    const trimmedUrl = urlMatch.trim();
    if (trimmedUrl) {
      try {
        new RegExp(trimmedUrl);
      } catch {
        setUrlError("Invalid regular expression.");
        return;
      }
    }
    onSave(name.trim(), trimmedUrl);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? "Edit Profile" : "New Profile"}
      size="sm"
    >
      <div className="space-y-4">
        <Input
          label="Profile Name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError("");
          }}
          error={error}
          placeholder="e.g. Work, Personal"
        />
        <Input
          label="URL Match Pattern (regex)"
          value={urlMatch}
          onChange={(e) => {
            setUrlMatch(e.target.value);
            setUrlError("");
          }}
          error={urlError}
          placeholder="e.g. .*example\\.com.*"
        />
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Fields in this profile will be used instead of global fields when the page URL matches this
          regex pattern.
        </p>
      </div>
      <div className="mt-5 flex justify-end gap-2 border-t border-gray-200 dark:border-gray-700 pt-4">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={handleSave}>{initial ? "Save Changes" : "Create Profile"}</Button>
      </div>
    </Modal>
  );
};
