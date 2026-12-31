import { createBrowserRouter, useRouteError } from "react-router";
import { Button } from "../src/components/ui/button";
import { WardrobeStage } from "../src/features/auth/wardrobe-stage";
import { asyncDialog } from "../src/navigation/async-dialog";
import { collectionLoader } from "../src/navigation/collection-loader";
import { appLoader } from "../src/navigation/loaders";

function AuthHydrateFallback() {
  return <WardrobeStage />;
}

function lazyAuthRoute(mode: "login" | "signup" | "verify" | "forgot" | "reset") {
  return {
    lazy: async () => {
      const { AuthPage } = await import("../src/features/auth/auth-page");
      return {
        element: <AuthPage key={mode} mode={mode} />,
      };
    },
    HydrateFallback: AuthHydrateFallback,
  };
}

const itemForm = asyncDialog(
  "编辑衣物",
  async () => {
    const page = await import("../src/features/wardrobe/item-form");
    return { Component: page.ItemForm, loader: page.itemFormLoader };
  },
  "editor",
);
const itemDetail = asyncDialog("衣物详情", async () => {
  const page = await import("../src/features/wardrobe/item-detail");
  return { Component: page.ItemDetailPage, loader: page.itemDetailLoader };
});
const outfitDetail = asyncDialog(
  "穿搭详情",
  () => import("../src/features/outfits/outfit-detail"),
  "outfit-detail",
);
const outfitEditor = asyncDialog(
  "编辑穿搭",
  () => import("../src/features/outfits/outfit-editor"),
  "wide-editor",
);
const appCollection = collectionLoader(() => appLoader(), true);
const wardrobeCollection = collectionLoader(async (args) =>
  (await import("../src/features/wardrobe/wardrobe-page")).wardrobeLoader(args),
);
const outfitCollection = collectionLoader(async (args) =>
  (await import("../src/features/outfits/outfit-list")).loader(args),
);
const historyCollection = collectionLoader(async (args) =>
  (await import("../src/features/wardrobe/clearance-history")).loader(args),
);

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
    ...appCollection,
    lazy: async () => ({ Component: (await import("./app-shell")).AppShell }),
    children: [
      { path: "account", lazy: () => import("../src/features/account/account-page") },
      { path: "stats", lazy: () => import("../src/features/stats/stats-page") },
      { path: "trash", lazy: () => import("../src/features/trash/trash-page") },
      {
        path: "clearances",
        ...historyCollection,
        lazy: async () => {
          const page = await import("../src/features/wardrobe/clearance-history");
          return { Component: page.HistoryCollection };
        },
        children: [
          { index: true, element: null },
          { path: "items/:id/edit", ...itemForm },
          {
            path: "items/:itemId/outfits/:id",
            ...outfitDetail,
          },
          {
            path: "items/:itemId/outfits/:id/edit",
            ...outfitEditor,
          },
          {
            path: "items/:id",
            ...itemDetail,
          },
        ],
      },
      {
        path: "outfits",
        id: "outfits",
        ...outfitCollection,
        lazy: async () => {
          const page = await import("../src/features/outfits/outfit-list");
          return {
            Component: page.OutfitCollection,
          };
        },
        children: [
          { index: true, element: null },
          { path: "new", ...outfitEditor },
          { path: ":outfitId/items/:id/edit", ...itemForm },
          {
            path: ":outfitId/items/:id",
            ...itemDetail,
          },
          { path: ":id/edit", ...outfitEditor },
          { path: ":id", ...outfitDetail },
        ],
      },
      {
        id: "wardrobe",
        ...wardrobeCollection,
        lazy: async () => {
          const page = await import("../src/features/wardrobe/wardrobe-page");
          return {
            Component: page.WardrobeCollection,
          };
        },
        children: [
          { index: true, element: null },
          {
            path: "items/new",
            ...asyncDialog(
              "添加衣物",
              async () => {
                const page = await import("../src/features/wardrobe/item-form");
                return { Component: page.ItemForm, loader: page.itemFormLoader };
              },
              "editor",
            ),
          },
          { path: "items/:id/edit", ...itemForm },
          {
            path: "items/:itemId/outfits/:id",
            ...outfitDetail,
          },
          {
            path: "items/:itemId/outfits/:id/edit",
            ...outfitEditor,
          },
          {
            path: "items/:id",
            ...itemDetail,
          },
        ],
      },
    ],
    ErrorBoundary: RouteError,
    HydrateFallback: () => <WardrobeStage />,
  },
  { path: "/login", ...lazyAuthRoute("login") },
  { path: "/signup", ...lazyAuthRoute("signup") },
  { path: "/verify-email", ...lazyAuthRoute("verify") },
  { path: "/forgot-password", ...lazyAuthRoute("forgot") },
  { path: "/reset-password", ...lazyAuthRoute("reset") },
  { path: "*", Component: RouteError },
]);
