if (typeof window !== "undefined" && supabaseEnabled && supabase) {
  supabase.auth.onAuthStateChange((_event, session) => {
    if (session) {
      void pullFromCloud();
    }
  });

  window.addEventListener("focus", () => {
    void pullFromCloud();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void pullFromCloud();
    }
  });
}