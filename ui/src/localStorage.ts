// The key and format are the ones the Redux store used before #21, so a
// browser keeps its saved settings across the upgrade: {"settings": {...}}.
const LOCAL_STORAGE_KEY = "asynqmon:state";

// loadSettings returns the saved settings object, or undefined when there is
// none or it can't be read. The caller merges it over its defaults.
export function loadSettings(): Record<string, unknown> | undefined {
  try {
    const serializedState = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (serializedState === null) {
      return undefined;
    }
    const savedState = JSON.parse(serializedState);
    return savedState?.settings ?? undefined;
  } catch (err) {
    console.log("loadSettings: could not load settings ", err);
    return undefined;
  }
}

export function saveSettings(settings: object) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({ settings }));
  } catch (err) {
    console.error("saveSettings: could not save settings: ", err);
  }
}
