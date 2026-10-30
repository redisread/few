import { useEffect, useRef, useState } from "react";
import { useWardrobeAccess } from "../features/wardrobe/access";
import { ApiError, errorMessage } from "./api";
export function useOperation() {
  const { refreshAuth } = useWardrobeAccess();
  const controller = useRef(new AbortController());
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const c = new AbortController();
    controller.current = c;
    return () => c.abort();
  }, []);
  async function run(work: (signal: AbortSignal) => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      await work(controller.current.signal);
    } catch (e) {
      if (controller.current.signal.aborted) return;
      if (e instanceof ApiError && e.status === 401) refreshAuth();
      setError(errorMessage(e));
    } finally {
      locked.current = false;
      if (!controller.current.signal.aborted) setBusy(false);
    }
  }
  return { busy, error, run };
}
