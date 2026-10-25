import { LogOut, Shirt } from "lucide-react";
import {
  createBrowserRouter,
  redirect,
  useLoaderData,
  useNavigate,
  useRouteError,
} from "react-router";
import { Button } from "@/components/ui/button";
import { AuthPage } from "@/features/auth/auth-page";
import { authClient } from "@/lib/auth-client";
import { ApiError, api } from "@/lib/http";

async function wardrobeLoader() {
  try {
    return await api<{ user: { name: string; email: string } }>("/me");
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) throw redirect("/login");
    if (error instanceof ApiError && error.status === 403) throw redirect("/verify-email");
    throw error;
  }
}
function WardrobeHome() {
  const { user } = useLoaderData<typeof wardrobeLoader>();
  const navigate = useNavigate();
  return (
    <main className="mx-auto max-w-6xl px-5 py-8">
      <header className="flex items-center justify-between gap-4">
        <div className="brand">
          <Shirt /> Palette 衣谱
        </div>
        <Button
          variant="ghost"
          onClick={async () => {
            const response = await authClient.signOut();
            if (!response.error) navigate("/login");
          }}
        >
          <LogOut />
          退出登录
        </Button>
      </header>
      <section className="py-12">
        <p className="eyebrow">YOUR PERSONAL WARDROBE</p>
        <h1 className="text-4xl font-bold mt-3">{user.name}的衣橱</h1>
        <p className="mt-4 text-muted-foreground">把已有的衣物整理好，让每一天的搭配更轻松。</p>
      </section>
    </main>
  );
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
    loader: wardrobeLoader,
    Component: WardrobeHome,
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
