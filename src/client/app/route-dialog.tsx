import { type ReactNode, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useCollectionHref } from "./collection-navigation";
import { useDialogNavigation } from "./dialog-navigation";

export function RouteDialog({
  title,
  closeTo,
  children,
  footer,
  wide = false,
  busy = false,
}: {
  title: string;
  closeTo: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  busy?: boolean;
}) {
  const trigger = useRef(
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  const lifecycle = useDialogNavigation();
  const navigate = useNavigate();
  const location = useLocation();
  const href = useCollectionHref();
  return (
    <Dialog
      open={lifecycle?.open ?? true}
      onOpenChange={(open) => {
        if (!open && !busy) {
          const options = {
            replace: true,
            preventScrollReset: true,
            state: location.pathname.endsWith("/edit") ? location.state : undefined,
          };
          if (lifecycle) lifecycle.close(href(closeTo), options);
          else navigate(href(closeTo), options);
        }
      }}
    >
      <DialogContent
        className={`prototype-dialog${wide ? " prototype-dialog-wide" : ""}`}
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          requestAnimationFrame(() => {
            const target =
              trigger.current?.isConnected && !trigger.current.closest('[aria-hidden="true"]')
                ? trigger.current
                : document.querySelector<HTMLElement>('[role="dialog"] h2, #main-content h1');
            if (target?.matches("h1,h2")) target.setAttribute("tabindex", "-1");
            target?.focus({ preventScroll: true });
          });
        }}
      >
        <header className="prototype-dialog-head">
          <DialogTitle>{title}</DialogTitle>
        </header>
        <div className="prototype-dialog-body">{children}</div>
        {footer && <footer className="prototype-dialog-foot">{footer}</footer>}
      </DialogContent>
    </Dialog>
  );
}
