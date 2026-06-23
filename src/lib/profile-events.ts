export const PROFILE_UPDATED_EVENT = "enbox-focus-board:profile-updated";

export function dispatchProfileUpdated() {
  window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
}
