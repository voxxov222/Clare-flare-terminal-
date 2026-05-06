/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import { create } from 'zustand';
import { io, Socket } from 'socket.io-client';
import { NetworkState } from '../shared/types';

interface NetworkStore {
  socket: Socket | null;
  networkState: NetworkState | null;
  selectedNodeId: string | null;
  visualSettings: {
    showLabels: boolean;
    bloomIntensity: number;
    rotationSpeed: number;
    showEdges: boolean;
    particleCount: number;
  };
  connect: () => void;
  setSelectedNodeId: (id: string | null) => void;
  updateVisualSettings: (settings: Partial<NetworkStore['visualSettings']>) => void;
}

export const globalNetworkState: { current: NetworkState | null } = { current: null };
let lastUiUpdate = 0;

export const useNetworkStore = create<NetworkStore>((set, get) => ({
  socket: null,
  networkState: null,
  selectedNodeId: null,
  visualSettings: {
    showLabels: true,
    bloomIntensity: 1.0,
    rotationSpeed: 0.5,
    showEdges: true,
    particleCount: 5000,
  },
  connect: () => {
    if (get().socket) return;
    
    const socket = io();

    socket.on('connect', () => {
      console.log('Connected to simulation server');
    });

    socket.on('init', (state: NetworkState) => {
      globalNetworkState.current = state;
      set({ networkState: state });
    });

    socket.on('state', (state: NetworkState) => {
      globalNetworkState.current = state;
      const now = Date.now();
      if (now - lastUiUpdate > 100) { // Throttle React updates to 10Hz
        set({ networkState: state });
        lastUiUpdate = now;
      }
    });

    set({ socket });
  },
  setSelectedNodeId: (id) => set({ selectedNodeId: id }),
  updateVisualSettings: (settings) => set((state) => ({ 
    visualSettings: { ...state.visualSettings, ...settings } 
  })),
}));
