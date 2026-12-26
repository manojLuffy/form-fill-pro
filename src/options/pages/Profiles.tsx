import React, { useState, useRef, useCallback, useEffect } from "react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useOptionsStore } from "@/common/store";
import { Button, Card, Input, ConfirmDialog, EmptyState, useToast } from "@/common/components";
import { cn } from "@/common/cn";
import { ProfileEditor } from "../components/ProfileEditor";
import { UrlMatchTester } from "../components/UrlMatchTester";
import { FieldCard } from "../components/FieldCard";
import { FieldEditor } from "../components/FieldEditor";
import type { ICustomField, IProfile } from "@/common/types";
import { GripVertical, Plus, Trash2, Users } from "lucide-react";

// ── Sortable profile item ──────────────────────────────────────────

interface SortableProfileItemProps {
  profile: IProfile;
  active: boolean;
  onClick: () => void;
}

const SortableProfileItem: React.FC<SortableProfileItemProps> = ({ profile, active, onClick }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: profile.id,
  });

  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center gap-2 rounded-md px-3 py-2 text-sm cursor-pointer transition-colors",
        active
          ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300"
          : "text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800",
        isDragging && "opacity-50",
      )}
      onClick={onClick}
    >
      <button
        {...attributes}
        {...listeners}
        className="cursor-grab touch-none text-gray-400 active:cursor-grabbing"
        onClick={(e) => e.stopPropagation()}
      >
        <GripVertical className="h-3.5 w-3.5" />
      </button>
      <span className="truncate">{profile.name}</span>
      <span className="ml-auto text-xs text-gray-400 dark:text-gray-500">
        {profile.fields.length} fields
      </span>
    </div>
  );
};

// ── Main component ─────────────────────────────────────────────────

export const Profiles: React.FC = () => {
  const {
    options,
    addProfile,
    updateProfile,
    removeProfile,
    reorderProfiles,
    addProfileField,
    updateProfileField,
    removeProfileField,
    reorderProfileFields,
  } = useOptionsStore();
  const { toast } = useToast();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
  const [deleteProfileId, setDeleteProfileId] = useState<string | null>(null);

  // Profile field editor state
  const [fieldEditorOpen, setFieldEditorOpen] = useState(false);
  const [editFieldIndex, setEditFieldIndex] = useState<number | null>(null);
  const [deleteFieldIndex, setDeleteFieldIndex] = useState<number | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const fieldIdCounter = useRef(0);
  const fieldIdMapRef = useRef(new WeakMap<ICustomField, string>());

  useEffect(() => {
    return () => clearTimeout(debounceRef.current);
  }, []);

  const debouncedUpdateProfile = useCallback(
    (id: string, partial: Partial<IProfile>) => {
      updateProfile(id, partial);
      clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        toast("Profile saved");
      }, 400);
    },
    [updateProfile, toast],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  /** Get a stable ID for a field object using a WeakMap. */
  const getFieldId = useCallback((field: ICustomField): string => {
    let id = fieldIdMapRef.current.get(field);
    if (!id) {
      id = `pf-${++fieldIdCounter.current}`;
      fieldIdMapRef.current.set(field, id);
    }
    return id;
  }, []);

  if (!options) return null;

  const profiles = options.profiles;
  const selected = profiles.find((p) => p.id === selectedId) || null;

  const handleProfileDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIdx = profiles.findIndex((p) => p.id === active.id);
      const newIdx = profiles.findIndex((p) => p.id === over.id);
      if (oldIdx !== -1 && newIdx !== -1) reorderProfiles(oldIdx, newIdx);
    }
  };

  const handleFieldDragEnd = (event: DragEndEvent) => {
    if (!selected) return;
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIdx = selected.fields.findIndex((f) => getFieldId(f) === active.id);
      const newIdx = selected.fields.findIndex((f) => getFieldId(f) === over.id);
      if (oldIdx !== -1 && newIdx !== -1) reorderProfileFields(selected.id, oldIdx, newIdx);
    }
  };

  const handleCreateProfile = async (name: string, urlMatch: string) => {
    const id = crypto.randomUUID();
    await addProfile({ id, name, urlMatch, fields: [] });
    setSelectedId(id);
    toast("Profile created");
  };

  const handleDeleteProfile = async () => {
    if (!deleteProfileId) return;
    await removeProfile(deleteProfileId);
    if (selectedId === deleteProfileId) setSelectedId(null);
    setDeleteProfileId(null);
    toast("Profile deleted");
  };

  const handleSaveField = async (field: ICustomField) => {
    if (!selected) return;
    if (editFieldIndex !== null) {
      await updateProfileField(selected.id, editFieldIndex, field);
      toast("Field updated");
    } else {
      await addProfileField(selected.id, field);
      toast("Field added");
    }
    setEditFieldIndex(null);
  };

  const handleConfirmDeleteField = async () => {
    if (!selected || deleteFieldIndex === null) return;
    await removeProfileField(selected.id, deleteFieldIndex);
    toast("Field deleted");
    setDeleteFieldIndex(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Profiles</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Create profiles with custom fields for specific websites. When a page URL matches a
          profile, its fields are used instead of global fields.
        </p>
      </div>

      {profiles.length === 0 && !selected ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No profiles"
          description="Profiles let you use different field configurations for different websites."
          action={
            <Button size="sm" onClick={() => setProfileEditorOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Create Profile
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
          {/* Profile list */}
          <Card className="self-start">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Profiles</h3>
              <Button size="sm" variant="ghost" onClick={() => setProfileEditorOpen(true)}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleProfileDragEnd}
            >
              <SortableContext
                items={profiles.map((p) => p.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-0.5">
                  {profiles.map((profile) => (
                    <SortableProfileItem
                      key={profile.id}
                      profile={profile}
                      active={selectedId === profile.id}
                      onClick={() => setSelectedId(profile.id)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </Card>

          {/* Profile details */}
          {selected ? (
            <div className="space-y-4">
              <Card>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                      Profile Details
                    </h3>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteProfileId(selected.id)}
                      className="text-red-600 hover:text-red-700 dark:text-red-400"
                    >
                      <Trash2 className="mr-1 h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                  <Input
                    label="Name"
                    value={selected.name}
                    onChange={(e) => debouncedUpdateProfile(selected.id, { name: e.target.value })}
                  />
                  <Input
                    label="URL Match Pattern (regex)"
                    value={selected.urlMatch}
                    onChange={(e) =>
                      debouncedUpdateProfile(selected.id, { urlMatch: e.target.value })
                    }
                    placeholder=".*example\\.com.*"
                  />
                  <UrlMatchTester pattern={selected.urlMatch} />
                </div>
              </Card>

              {/* Profile fields */}
              <Card>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    Fields ({selected.fields.length})
                  </h3>
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditFieldIndex(null);
                      setFieldEditorOpen(true);
                    }}
                  >
                    <Plus className="mr-1.5 h-4 w-4" />
                    Add Field
                  </Button>
                </div>

                {selected.fields.length === 0 ? (
                  <p className="py-4 text-center text-sm text-gray-400 dark:text-gray-500">
                    No fields yet. Add fields specific to this profile.
                  </p>
                ) : (
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleFieldDragEnd}
                  >
                    <SortableContext
                      items={selected.fields.map((f) => getFieldId(f))}
                      strategy={verticalListSortingStrategy}
                    >
                      <div className="space-y-2">
                        {selected.fields.map((field, i) => (
                          <FieldCard
                            key={getFieldId(field)}
                            id={getFieldId(field)}
                            field={field}
                            onEdit={() => {
                              setEditFieldIndex(i);
                              setFieldEditorOpen(true);
                            }}
                            onDelete={() => setDeleteFieldIndex(i)}
                          />
                        ))}
                      </div>
                    </SortableContext>
                  </DndContext>
                )}
              </Card>
            </div>
          ) : (
            <div className="flex items-center justify-center rounded-lg border border-dashed border-gray-300 dark:border-gray-700 py-16">
              <p className="text-sm text-gray-400 dark:text-gray-500">
                Select a profile to view details
              </p>
            </div>
          )}
        </div>
      )}

      <ProfileEditor
        open={profileEditorOpen}
        onClose={() => setProfileEditorOpen(false)}
        onSave={handleCreateProfile}
      />

      <FieldEditor
        open={fieldEditorOpen}
        onClose={() => {
          setFieldEditorOpen(false);
          setEditFieldIndex(null);
        }}
        onSave={handleSaveField}
        initial={editFieldIndex !== null && selected ? selected.fields[editFieldIndex] : undefined}
      />

      <ConfirmDialog
        open={deleteProfileId !== null}
        message="Delete this profile and all its fields? This cannot be undone."
        onConfirm={handleDeleteProfile}
        onCancel={() => setDeleteProfileId(null)}
      />

      <ConfirmDialog
        open={deleteFieldIndex !== null}
        message={
          deleteFieldIndex !== null && selected
            ? `Delete "${selected.fields[deleteFieldIndex]?.name}"?`
            : ""
        }
        onConfirm={handleConfirmDeleteField}
        onCancel={() => setDeleteFieldIndex(null)}
      />
    </div>
  );
};
