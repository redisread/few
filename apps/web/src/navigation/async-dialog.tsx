import type { ItemList } from "@palette/api/item-contracts";
import { type ComponentType, createContext, Suspense, useContext, useEffect } from "react";
import {
  Await,
  type LoaderFunctionArgs,
  Navigate,
  useAsyncError,
  useLoaderData,
  useLocation,
  useParams,
  useRevalidator,
  useRouteLoaderData,
} from "react-router";
import { Button } from "../components/ui/button";
import { DialogNavigation } from "./dialog-navigation";
import { DialogPlaceholder } from "./dialog-placeholder";
import { type DialogPresentation, PersistentRouteDialog, RouteDialog } from "./route-dialog";

const DialogData = createContext<unknown>(null);
export function useDialogData<T extends (...args: never[]) => unknown>(): Awaited<ReturnType<T>> {
  return useContext(DialogData) as Awaited<ReturnType<T>>;
}
function returnPath(input: string) {
  const path = input.replace(/\/+$/, "");
  if (/\/edit$/i.test(path)) return path.slice(0, -5);
  if (/\/outfits\/new$/i.test(path)) return path.slice(0, -4);
  return path.split("/").slice(0, -2).join("/") || "/";
}
function pendingReturnPath(location: ReturnType<typeof useLocation>) {
  return !/\/edit\/?$/i.test(location.pathname) &&
    typeof location.state?.dialogReturnTo === "string" &&
    location.state.dialogReturnTo.startsWith("/")
    ? location.state.dialogReturnTo
    : returnPath(location.pathname);
}
function PendingDialog({
  title,
  presentation,
  failed = false,
}: {
  title: string;
  presentation: DialogPresentation;
  failed?: boolean;
}) {
  const location = useLocation();
  const revalidator = useRevalidator();
  const { id } = useParams();
  const wardrobe = useRouteLoaderData("wardrobe") as ItemList | undefined;
  const item = /\/items\/[^/]+(?:\/edit)?\/?$/i.test(location.pathname)
    ? wardrobe?.items.find((item) => item.id === id)
    : undefined;
  return (
    <RouteDialog
      title={title}
      closeTo={pendingReturnPath(location)}
      pending={!failed}
      footer={
        <div className="dialog-placeholder-actions" aria-hidden="true">
          <span className="dialog-placeholder-bar" />
          <span className="dialog-placeholder-bar" />
        </div>
      }
    >
      {!failed && <DialogPlaceholder item={item} presentation={presentation} />}
      <div className="dialog-loading-status" role={failed ? "alert" : "status"}>
        {failed ? "暂时无法读取，请重试。" : "正在加载衣物与穿搭信息…"}
        {failed && (
          <Button className="ml-3" onClick={() => revalidator.revalidate()}>
            重试
          </Button>
        )}
      </div>
    </RouteDialog>
  );
}
function DialogFailure({
  title,
  presentation,
}: {
  title: string;
  presentation: DialogPresentation;
}) {
  const error = useAsyncError();
  if (error instanceof Response && error.headers.has("Location"))
    return <Navigate to={error.headers.get("Location") ?? "/login"} replace />;
  return <PendingDialog title={title} presentation={presentation} failed />;
}
export function asyncDialog(
  title: string,
  load: () => Promise<{
    Component: ComponentType;
    loader: (args: LoaderFunctionArgs) => Promise<unknown>;
  }>,
  presentation: DialogPresentation = "detail",
) {
  function loader(args: LoaderFunctionArgs) {
    const controller = new AbortController();
    const request = new Request(args.request, { signal: controller.signal });
    const result = load().then(async (module) => ({
      Component: module.Component,
      data: await module.loader({ ...args, request }),
    }));
    // 导航可以在请求结束前被关闭；拒绝始终由局部 Await 展示。
    void result.catch(() => {});
    return { result, title, controller, presentation };
  }
  return { loader, Component: AsyncDialog };
}

const cancellations = new WeakMap<AbortController, ReturnType<typeof setTimeout>>();
function AsyncDialog() {
  const { result, title, controller, presentation } = useLoaderData<{
    presentation: DialogPresentation;
    controller: AbortController;
    result: Promise<{ Component: ComponentType; data: unknown }>;
    title: string;
  }>();
  const location = useLocation();
  useEffect(() => {
    clearTimeout(cancellations.get(controller));
    return () => {
      cancellations.set(
        controller,
        setTimeout(() => controller.abort(), 0),
      );
    };
  }, [controller]);
  return (
    <DialogNavigation key={location.pathname}>
      <PersistentRouteDialog closeTo={pendingReturnPath(location)} presentation={presentation}>
        <Suspense fallback={<PendingDialog title={title} presentation={presentation} />}>
          <Await
            resolve={result}
            errorElement={<DialogFailure title={title} presentation={presentation} />}
          >
            {({ Component: Page, data }) => (
              <DialogData value={data}>
                <Page />
              </DialogData>
            )}
          </Await>
        </Suspense>
      </PersistentRouteDialog>
    </DialogNavigation>
  );
}
