import { create } from 'zustand';
import type { WorkspaceInfo } from '@/types';

interface WorkspaceState {
  workspace: WorkspaceInfo;
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileNavOpen: (open: boolean) => void;
  toggleMobileNav: () => void;
}

const DEFAULT_WORKSPACE: WorkspaceInfo = {
  id: 'vit-tech-collective',
  name: 'VIT Tech Collective',
  tagline: 'Student Technical Society • Est. 2021',
  memberCount: 28,
  activeProjectsCount: 3,
};

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  workspace: DEFAULT_WORKSPACE,
  sidebarCollapsed: false,
  mobileNavOpen: false,
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
  toggleMobileNav: () => set((state) => ({ mobileNavOpen: !state.mobileNavOpen })),
}));
