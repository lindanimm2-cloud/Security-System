'use client';

/** First-sign-in client walkthrough: seen flag (per user when known) + replay event. */
const PREFIX = '4ds_client_tutorial_seen_v2';
export const TUTORIAL_EVENT = 'client-tutorial';
export const TUTORIAL_PREPARE_EVENT = 'client-tutorial-prepare';

export type TutorialPrepareDetail = { settingsMenu: boolean; active: boolean };

export function prepareTutorial(detail: TutorialPrepareDetail) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<TutorialPrepareDetail>(TUTORIAL_PREPARE_EVENT, { detail }));
}

export function tutorialKey(userId?: string | null) {
  return userId ? `${PREFIX}:${userId}` : PREFIX;
}

export function tutorialSeen(userId?: string | null) {
  try {
    return localStorage.getItem(tutorialKey(userId)) === '1';
  } catch {
    return true;
  }
}

export function markTutorialSeen(userId?: string | null) {
  try {
    localStorage.setItem(tutorialKey(userId), '1');
  } catch {
    /* ignore */
  }
}

export function startClientTutorial() {
  window.dispatchEvent(new Event(TUTORIAL_EVENT));
}
