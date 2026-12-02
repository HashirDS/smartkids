import { lazy } from 'react';

const RELOAD_KEY = 'ai_tutor_chunk_reload';

// React.lazy with one safety net: if a page's code can't be downloaded (weak connection, or the
// site was updated while this tab was open), reload once to get the fresh files instead of
// showing a blank screen.
export const lazyPage = (load) =>
  lazy(() =>
    load()
      .then((module) => {
        sessionStorage.removeItem(RELOAD_KEY);
        return module;
      })
      .catch((error) => {
        if (!sessionStorage.getItem(RELOAD_KEY)) {
          sessionStorage.setItem(RELOAD_KEY, '1');
          window.location.reload();
          return new Promise(() => {});
        }
        throw error;
      })
  );
