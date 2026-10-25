import { createBrowserRouter, useRouteError } from "react-router";
import { Button } from "@/components/ui/button";
import { AuthPage } from "@/features/auth/auth-page";
import { appLoader } from "./loaders";

async function loadItemForm() {
  const page = await import("@/features/wardrobe/item-form");
  return { Component: page.ItemForm, loader: page.itemFormLoader };
}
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
    lazy: async () => ({ Component: (await import("./app-shell")).AppShell }),
    children: [
      { path: "account", lazy: () => import("@/features/account/account-page") },
      { path: "stats", lazy: () => import("@/features/stats/stats-page") },
      { path: "trash", lazy: () => import("@/features/trash/trash-page") },
      { path: "clearances", lazy: () => import("@/features/wardrobe/clearance-history") },
      { path: "outfits", lazy: () => import("@/features/outfits/outfit-list") },
      { path: "outfits/new", lazy: () => import("@/features/outfits/outfit-editor") },
      { path: "outfits/:id/edit", lazy: () => import("@/features/outfits/outfit-editor") },
      { path: "outfits/:id", lazy: () => import("@/features/outfits/outfit-detail") },
      {
        index: true,
        lazy: async () => {
          const page = await import("@/features/wardrobe/wardrobe-page");
          return { Component: page.WardrobePage, loader: page.wardrobeLoader };
        },
      },
      { path: "items/new", lazy: loadItemForm },
      { path: "items/:id/edit", lazy: loadItemForm },
      {
        path: "items/:id",
        lazy: async () => {
          const page = await import("@/features/wardrobe/item-detail");
          return { Component: page.ItemDetailPage, loader: page.itemDetailLoader };
        },
      },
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
