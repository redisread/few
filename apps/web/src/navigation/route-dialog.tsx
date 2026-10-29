import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useLayoutEffect,
  useRef,
} from "react";
import { useLocation, useNavigate } from "react-router";
import { Dialog, DialogContent, DialogTitle } from "../components/ui/dialog";
import { useCollectionHref } from "./collection-navigation";
import { useDialogNavigation } from "./dialog-navigation";

export type DialogPresentation = "detail" | "outfit-detail" | "editor" | "wide-editor";

type CloseOptions = { closeTo: string; busy?: boolean };
const PersistentHost = createContext<RefObject<CloseOptions | null> | null>(null);

// 外壳处于 Suspense 外，页面注册关闭策略，但不再创建另一个 Dialog。
export function PersistentRouteDialog({
  children,
  closeTo,
  presentation,
}: {
  children: ReactNode;
  closeTo: string;
  presentation: DialogPresentation;
}) {
  const options = useRef<CloseOptions | null>(null);
  return (
    <PersistentHost value={options}>
      <DialogFrame
        closeTo={closeTo}
        options={options}
        wide={presentation === "wide-editor"}
        presentation={presentation}
      >
        {children}
      </DialogFrame>
    </PersistentHost>
  );
}

function DialogFrame({
  children,
  closeTo,
  busy,
  wide = false,
  options,
  presentation,
}: CloseOptions & {
  children: ReactNode;
  wide?: boolean;
  options?: RefObject<CloseOptions | null>;
  presentation?: DialogPresentation;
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
        const current = options?.current ?? { closeTo, busy };
        if (!open && !current.busy) {
          const navigationOptions = {
            replace: true,
            preventScrollReset: true,
            state: location.pathname.endsWith("/edit") ? location.state : undefined,
          };
          if (lifecycle) lifecycle.close(href(current.closeTo), navigationOptions);
          else navigate(href(current.closeTo), navigationOptions);
        }
      }}
    >
      <DialogContent
        className={`prototype-dialog${wide ? " prototype-dialog-wide" : ""}${presentation ? " stable-dialog" : ""}`}
        data-presentation={presentation}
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
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function RouteDialog({
  title,
  closeTo,
  children,
  footer,
  wide = false,
  busy = false,
  pending = false,
}: CloseOptions & {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  pending?: boolean;
}) {
  const host = useContext(PersistentHost);
  useLayoutEffect(() => {
    if (!host) return;
    const options = { closeTo, busy };
    host.current = options;
    return () => {
      if (host.current === options) host.current = null;
    };
  }, [host, closeTo, busy]);
  const contents = (
    <>
      <header className="prototype-dialog-head">
        <DialogTitle>{title}</DialogTitle>
      </header>
      <div className="prototype-dialog-body" data-pending={pending} aria-busy={pending}>
        {children}
      </div>
      {footer && <footer className="prototype-dialog-foot">{footer}</footer>}
    </>
  );
  return host ? (
    contents
  ) : (
    <DialogFrame closeTo={closeTo} busy={busy} wide={wide}>
      {contents}
    </DialogFrame>
  );
}
