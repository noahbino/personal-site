import { useEffect, useState } from 'react';
import { fetchOwnerActive } from '../api/chatClient';

export const CHECK_EVERY_MS = 60000;

/** Whether Noah is using the Mac right now. Checked on load, every minute and on returning to the tab. */
export default function useOwnerActive() {
  const [active, setActive] = useState(false);

  useEffect(() => {
    let mounted = true;
    const check = async () => {
      if (document.hidden) return;
      const next = await fetchOwnerActive();
      if (mounted) setActive(next);
    };
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      mounted = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  return active;
}
