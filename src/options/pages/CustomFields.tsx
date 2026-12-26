import React, { useState } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { useOptionsStore } from "@/common/store";
import { Button, ConfirmDialog, EmptyState, useToast } from "@/common/components";
import { FieldCard } from "../components/FieldCard";
import { FieldEditor } from "../components/FieldEditor";
import type { ICustomField } from "@/common/types";
import { ListPlus, Plus } from "lucide-react";

export const CustomFields: React.FC = () => {
  const { options, addField, updateField, removeField, reorderFields } = useOptionsStore();
  const { toast } = useToast();

  const [editorOpen, setEditorOpen] = useState(false);
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  if (!options) return null;

  const fields = options.fields;

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = fields.findIndex((_, i) => `field-${i}` === active.id);
      const newIndex = fields.findIndex((_, i) => `field-${i}` === over.id);
      if (oldIndex !== -1 && newIndex !== -1) {
        reorderFields(oldIndex, newIndex);
      }
    }
  };

  const handleSave = async (field: ICustomField) => {
    if (editIndex !== null) {
      await updateField(editIndex, field);
      toast("Field updated");
    } else {
      await addField(field);
      toast("Field added");
    }
    setEditIndex(null);
  };

  const handleConfirmDelete = async () => {
    if (deleteIndex !== null) {
      await removeField(deleteIndex);
      toast("Field deleted");
      setDeleteIndex(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
            Custom Fields
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Define how different form fields are detected and filled. Drag to reorder priority.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setEditIndex(null);
            setEditorOpen(true);
          }}
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Add Field
        </Button>
      </div>

      {fields.length === 0 ? (
        <EmptyState
          icon={<ListPlus className="h-6 w-6" />}
          title="No custom fields"
          description="Add your first custom field to start defining how form fields get filled."
          action={
            <Button
              size="sm"
              onClick={() => {
                setEditIndex(null);
                setEditorOpen(true);
              }}
            >
              Add Field
            </Button>
          }
        />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={fields.map((_, i) => `field-${i}`)}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-2">
              {fields.map((field, index) => (
                <FieldCard
                  key={`field-${index}`}
                  id={`field-${index}`}
                  field={field}
                  onEdit={() => {
                    setEditIndex(index);
                    setEditorOpen(true);
                  }}
                  onDelete={() => setDeleteIndex(index)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <FieldEditor
        open={editorOpen}
        onClose={() => {
          setEditorOpen(false);
          setEditIndex(null);
        }}
        onSave={handleSave}
        initial={editIndex !== null ? fields[editIndex] : undefined}
      />

      <ConfirmDialog
        open={deleteIndex !== null}
        message={
          deleteIndex !== null
            ? `Delete "${fields[deleteIndex]?.name}"? This cannot be undone.`
            : ""
        }
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteIndex(null)}
      />
    </div>
  );
};
