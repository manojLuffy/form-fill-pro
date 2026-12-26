import React, { useState, useEffect, useCallback } from "react";
import { useOptionsStore } from "@/common/store";
import { sendMessage } from "@/common/messaging";
import { Modal, Input, Textarea, Button, useToast } from "@/common/components";
import { Sparkles } from "lucide-react";

interface PersonaEditorModalProps {
  open: boolean;
  onClose: () => void;
  editingPersonaId: string | null;
}

export const PersonaEditorModal: React.FC<PersonaEditorModalProps> = ({
  open,
  onClose,
  editingPersonaId,
}) => {
  const { options, addPersona, updatePersona } = useOptionsStore();
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [generatedData, setGeneratedData] = useState<Record<string, string> | null>(null);
  const [generating, setGenerating] = useState(false);

  const editingPersona = editingPersonaId
    ? options?.aiSettings.personas.find((p) => p.id === editingPersonaId)
    : null;

  // Populate fields when editing
  useEffect(() => {
    if (open && editingPersona) {
      setName(editingPersona.name);
      setDescription(editingPersona.description);
      setGeneratedData(editingPersona.generatedData);
    } else if (open) {
      setName("");
      setDescription("");
      setGeneratedData(null);
    }
  }, [open, editingPersona]);

  const handleGenerate = useCallback(async () => {
    if (!description.trim()) {
      toast("Enter a persona description first", "error");
      return;
    }
    setGenerating(true);
    try {
      const response = await sendMessage("aiGeneratePersona", {
        description: description.trim(),
      });
      setGeneratedData(response.persona);
      toast("Persona data generated");
    } catch {
      toast("Failed to generate persona data", "error");
    } finally {
      setGenerating(false);
    }
  }, [description, toast]);

  const handleSave = useCallback(() => {
    if (!name.trim()) {
      toast("Enter a persona name", "error");
      return;
    }

    if (editingPersonaId && editingPersona) {
      updatePersona(editingPersonaId, {
        name: name.trim(),
        description: description.trim(),
        generatedData,
      });
      toast("Persona updated");
    } else {
      addPersona({
        id: `persona-${Date.now()}`,
        name: name.trim(),
        description: description.trim(),
        isBuiltIn: false,
        generatedData,
        createdAt: Date.now(),
      });
      toast("Persona created");
    }

    onClose();
  }, [
    name,
    description,
    generatedData,
    editingPersonaId,
    editingPersona,
    addPersona,
    updatePersona,
    toast,
    onClose,
  ]);

  const DISPLAY_KEYS = [
    "firstName",
    "lastName",
    "email",
    "phone",
    "address",
    "city",
    "state",
    "country",
    "zipCode",
    "company",
    "jobTitle",
    "website",
    "username",
    "dateOfBirth",
    "gender",
    "bio",
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingPersonaId ? "Edit Persona" : "Create Persona"}
      size="lg"
    >
      <div className="space-y-4">
        <Input
          label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g., Marketing Manager"
          disabled={editingPersona?.isBuiltIn && !!editingPersonaId}
        />

        <Textarea
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe the persona (age, gender, location, profession, interests...)"
          rows={3}
          disabled={editingPersona?.isBuiltIn && !!editingPersonaId}
        />

        <Button
          variant="secondary"
          size="sm"
          onClick={handleGenerate}
          loading={generating}
          disabled={!description.trim() || !options?.aiSettings.apiKey}
        >
          <Sparkles className="h-3.5 w-3.5 mr-1" />
          Generate with AI
        </Button>

        {/* Generated data preview */}
        {generatedData && (
          <div className="rounded-md border border-gray-200 dark:border-gray-700 overflow-hidden">
            <div className="bg-gray-50 dark:bg-gray-700/50 px-3 py-2 text-xs font-medium text-gray-600 dark:text-gray-400">
              Generated Data
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 p-3">
              {DISPLAY_KEYS.map((key) => {
                const value = generatedData[key];
                if (!value) return null;
                return (
                  <div key={key} className="text-xs">
                    <span className="text-gray-500 dark:text-gray-400">
                      {key.replace(/([A-Z])/g, " $1").trim()}:{" "}
                    </span>
                    <span className="text-gray-900 dark:text-gray-100">{value}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave}>{editingPersonaId ? "Save" : "Create"}</Button>
        </div>
      </div>
    </Modal>
  );
};
