import { create } from "zustand";

/** Whether the "Surprise me" popup is open. Opened from the home screen and from the results list. */
export const useSurprise = create<{ open: boolean; show: () => void; hide: () => void }>((set) => ({
  open: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}));
