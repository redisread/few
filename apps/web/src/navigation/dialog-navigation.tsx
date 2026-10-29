import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { type NavigateOptions, useNavigate } from "react-router";

const Navigation = createContext<{
  open: boolean;
  close: (href: string, options: NavigateOptions) => void;
} | null>(null);
export const useDialogNavigation = () => useContext(Navigation);
export function DialogNavigation({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navigate = useNavigate();
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  function close(href: string, options: NavigateOptions) {
    if (timer.current !== null) return;
    setOpen(false);
    timer.current = setTimeout(
      () => navigate(href, options),
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 150,
    );
  }
  return <Navigation value={{ open, close }}>{children}</Navigation>;
}
