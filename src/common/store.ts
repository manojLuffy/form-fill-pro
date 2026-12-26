import { create } from "zustand";
import type { IFormFillOptions, ICustomField, IProfile, IAISettings, IAIPersona } from "./types";
import { getOptions, setOptions, onOptionsChanged } from "./storage";

interface OptionsStore {
  options: IFormFillOptions | null;
  loading: boolean;

  /** Load options from storage. Call once on mount. */
  load: () => Promise<void>;

  /** Replace entire options (e.g. backup restore). */
  replaceOptions: (options: IFormFillOptions) => Promise<void>;

  /** Patch top-level options fields. */
  patch: (partial: Partial<IFormFillOptions>) => Promise<void>;

  // ── Field CRUD ───────────────────────────────────────────────────
  addField: (field: ICustomField) => Promise<void>;
  updateField: (index: number, field: ICustomField) => Promise<void>;
  removeField: (index: number) => Promise<void>;
  reorderFields: (fromIndex: number, toIndex: number) => Promise<void>;

  // ── Profile CRUD ─────────────────────────────────────────────────
  addProfile: (profile: IProfile) => Promise<void>;
  updateProfile: (id: string, partial: Partial<IProfile>) => Promise<void>;
  removeProfile: (id: string) => Promise<void>;
  reorderProfiles: (fromIndex: number, toIndex: number) => Promise<void>;

  // ── Per-profile field CRUD ───────────────────────────────────────
  addProfileField: (profileId: string, field: ICustomField) => Promise<void>;
  updateProfileField: (profileId: string, index: number, field: ICustomField) => Promise<void>;
  removeProfileField: (profileId: string, index: number) => Promise<void>;
  reorderProfileFields: (profileId: string, fromIndex: number, toIndex: number) => Promise<void>;

  // ── AI settings ────────────────────────────────────────────────
  patchAISettings: (partial: Partial<IAISettings>) => Promise<void>;
  addPersona: (persona: IAIPersona) => Promise<void>;
  updatePersona: (id: string, partial: Partial<IAIPersona>) => Promise<void>;
  removePersona: (id: string) => Promise<void>;
  setActivePersona: (id: string | null) => Promise<void>;
}

async function persist(options: IFormFillOptions) {
  await setOptions(options);
}

function arrayMove<T>(arr: T[], from: number, to: number): T[] {
  const next = [...arr];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

let unsubscribe: (() => void) | null = null;

export const useOptionsStore = create<OptionsStore>((set, get) => ({
  options: null,
  loading: true,

  async load() {
    const options = await getOptions();
    set({ options, loading: false });

    // Cross-tab sync — guard against duplicate listeners
    if (unsubscribe) unsubscribe();
    unsubscribe = onOptionsChanged((newOptions) => {
      set({ options: newOptions });
    });
  },

  async replaceOptions(options) {
    set({ options });
    await persist(options);
  },

  async patch(partial) {
    const current = get().options;
    if (!current) return;
    const updated = { ...current, ...partial };
    set({ options: updated });
    await persist(updated);
  },

  // ── Fields ─────────────────────────────────────────────────────────

  async addField(field) {
    const current = get().options;
    if (!current) return;
    const updated = { ...current, fields: [...current.fields, field] };
    set({ options: updated });
    await persist(updated);
  },

  async updateField(index, field) {
    const current = get().options;
    if (!current) return;
    const fields = [...current.fields];
    fields[index] = field;
    const updated = { ...current, fields };
    set({ options: updated });
    await persist(updated);
  },

  async removeField(index) {
    const current = get().options;
    if (!current) return;
    const fields = current.fields.filter((_, i) => i !== index);
    const updated = { ...current, fields };
    set({ options: updated });
    await persist(updated);
  },

  async reorderFields(fromIndex, toIndex) {
    const current = get().options;
    if (!current) return;
    const updated = { ...current, fields: arrayMove(current.fields, fromIndex, toIndex) };
    set({ options: updated });
    await persist(updated);
  },

  // ── Profiles ───────────────────────────────────────────────────────

  async addProfile(profile) {
    const current = get().options;
    if (!current) return;
    const updated = { ...current, profiles: [...current.profiles, profile] };
    set({ options: updated });
    await persist(updated);
  },

  async updateProfile(id, partial) {
    const current = get().options;
    if (!current) return;
    const profiles = current.profiles.map((p) => (p.id === id ? { ...p, ...partial } : p));
    const updated = { ...current, profiles };
    set({ options: updated });
    await persist(updated);
  },

  async removeProfile(id) {
    const current = get().options;
    if (!current) return;
    const profiles = current.profiles.filter((p) => p.id !== id);
    const updated = { ...current, profiles };
    set({ options: updated });
    await persist(updated);
  },

  async reorderProfiles(fromIndex, toIndex) {
    const current = get().options;
    if (!current) return;
    const updated = { ...current, profiles: arrayMove(current.profiles, fromIndex, toIndex) };
    set({ options: updated });
    await persist(updated);
  },

  // ── Per-profile fields ─────────────────────────────────────────────

  async addProfileField(profileId, field) {
    const current = get().options;
    if (!current) return;
    const profiles = current.profiles.map((p) =>
      p.id === profileId ? { ...p, fields: [...p.fields, field] } : p,
    );
    const updated = { ...current, profiles };
    set({ options: updated });
    await persist(updated);
  },

  async updateProfileField(profileId, index, field) {
    const current = get().options;
    if (!current) return;
    const profiles = current.profiles.map((p) => {
      if (p.id !== profileId) return p;
      const fields = [...p.fields];
      fields[index] = field;
      return { ...p, fields };
    });
    const updated = { ...current, profiles };
    set({ options: updated });
    await persist(updated);
  },

  async removeProfileField(profileId, index) {
    const current = get().options;
    if (!current) return;
    const profiles = current.profiles.map((p) =>
      p.id === profileId ? { ...p, fields: p.fields.filter((_, i) => i !== index) } : p,
    );
    const updated = { ...current, profiles };
    set({ options: updated });
    await persist(updated);
  },

  async reorderProfileFields(profileId, fromIndex, toIndex) {
    const current = get().options;
    if (!current) return;
    const profiles = current.profiles.map((p) =>
      p.id === profileId ? { ...p, fields: arrayMove(p.fields, fromIndex, toIndex) } : p,
    );
    const updated = { ...current, profiles };
    set({ options: updated });
    await persist(updated);
  },

  // ── AI settings ───────────────────────────────────────────────────

  async patchAISettings(partial) {
    const current = get().options;
    if (!current) return;
    const updated = {
      ...current,
      aiSettings: { ...current.aiSettings, ...partial },
    };
    set({ options: updated });
    await persist(updated);
  },

  async addPersona(persona) {
    const current = get().options;
    if (!current) return;
    const updated = {
      ...current,
      aiSettings: {
        ...current.aiSettings,
        personas: [...current.aiSettings.personas, persona],
      },
    };
    set({ options: updated });
    await persist(updated);
  },

  async updatePersona(id, partial) {
    const current = get().options;
    if (!current) return;
    const personas = current.aiSettings.personas.map((p) =>
      p.id === id ? { ...p, ...partial } : p,
    );
    const updated = {
      ...current,
      aiSettings: { ...current.aiSettings, personas },
    };
    set({ options: updated });
    await persist(updated);
  },

  async removePersona(id) {
    const current = get().options;
    if (!current) return;
    const personas = current.aiSettings.personas.filter((p) => p.id !== id);
    const activePersonaId =
      current.aiSettings.activePersonaId === id ? null : current.aiSettings.activePersonaId;
    const updated = {
      ...current,
      aiSettings: { ...current.aiSettings, personas, activePersonaId },
    };
    set({ options: updated });
    await persist(updated);
  },

  async setActivePersona(id) {
    const current = get().options;
    if (!current) return;
    const updated = {
      ...current,
      aiSettings: { ...current.aiSettings, activePersonaId: id },
    };
    set({ options: updated });
    await persist(updated);
  },
}));
