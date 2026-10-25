import { createBrowserRouter, useRouteError } from "react-router";
import { Button } from "@/components/ui/button";
import { AuthPage } from "@/features/auth/auth-page";
import { ItemDetailPage, itemDetailLoader } from "@/features/wardrobe/item-detail";
import { ItemForm, itemFormLoader } from "@/features/wardrobe/item-form";
import { WardrobePage, wardrobeLoader } from "@/features/wardrobe/wardrobe-page";
import { AppShell } from "./app-shell";
import { appLoader } from "./loaders";

function RouteError() {
  const error = useRouteError();
  return (
    <main className="mx-auto max-w-lg px-6 py-24">
      <h1 className="text-2xl font-bold">暂时无法打开页面</h1>
      <p role="alert" className="my-5">
        {error instanceof Error ? error.message : "请检查网络连接后重试。"}
      </p>
      <Button onClick={() => location.reload()}>重新加载</Button>
    </main>
  );
}
export const router = createBrowserRouter([
  {
    path: "/",
    id: "app",
    loader: appLoader,
    Component: AppShell,
    children: [
      { index: true, loader: wardrobeLoader, Component: WardrobePage },
      { path: "items/new", loader: itemFormLoader, Component: ItemForm },
      { path: "items/:id", loader: itemDetailLoader, Component: ItemDetailPage },
    ],
    ErrorBoundary: RouteError,
    HydrateFallback: () => (
      <main className="p-8" role="status">
        正在打开衣橱…
      </main>
    ),
  },
  { path: "/login", element: <AuthPage key="login" mode="login" /> },
  { path: "/signup", element: <AuthPage key="signup" mode="signup" /> },
  { path: "/verify-email", element: <AuthPage key="verify" mode="verify" /> },
  { path: "/forgot-password", element: <AuthPage key="forgot" mode="forgot" /> },
  { path: "/reset-password", element: <AuthPage key="reset" mode="reset" /> },
  { path: "*", Component: RouteError },
]);
