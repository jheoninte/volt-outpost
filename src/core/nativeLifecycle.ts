type AppState = { isActive: boolean };
type ActivitySource = {
  addListener(event: 'appStateChange', listener: (state: AppState) => void): Promise<unknown>;
  getState(): Promise<AppState>;
};

/** Subscribe before reading state; a slow initial reply must not undo a newer event. */
export async function observeNativeActivity(app: ActivitySource, onActive: (active: boolean) => void): Promise<void> {
  let revision = 0;
  try {
    await app.addListener('appStateChange', state => { revision++; onActive(state.isActive); });
  } catch { /* Browser visibility events remain available if the bridge fails. */ }
  const requestedAt = revision;
  let state: AppState;
  try { state = await app.getState(); }
  catch { return; }
  if (revision === requestedAt) onActive(state.isActive);
}
