type UnloadCallback = () => void;

class GlobalVideoCoordinator {
  private activeId: string | null = null;
  private listeners = new Map<string, UnloadCallback>();

  register(id: string, onForceUnload: UnloadCallback) {
    this.listeners.set(id, onForceUnload);
  }

  unregister(id: string) {
    this.listeners.delete(id);
    if (this.activeId === id) {
      this.activeId = null;
    }
  }

  claim(id: string) {
    if (this.activeId && this.activeId !== id) {
      const prevUnload = this.listeners.get(this.activeId);
      if (prevUnload) {
        try {
          prevUnload();
        } catch {
          // ignore
        }
      }
    }
    // Pause and unload every other registered video defensively
    this.listeners.forEach((unload, listenerId) => {
      if (listenerId !== id) {
        try {
          unload();
        } catch {
          // ignore
        }
      }
    });
    this.activeId = id;
  }

  release(id: string) {
    if (this.activeId === id) {
      this.activeId = null;
    }
  }

  getActiveId(): string | null {
    return this.activeId;
  }
}

export const videoCoordinator = new GlobalVideoCoordinator();
