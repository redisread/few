import { Shirt } from "lucide-react";

export function App() {
  return (
    <main className="mx-auto flex min-h-screen max-w-6xl items-center px-6">
      <div className="max-w-xl space-y-6">
        <div className="flex items-center gap-3 text-xl font-bold">
          <Shirt aria-hidden="true" /> Palette 衣谱
        </div>
        <h1 className="text-5xl leading-tight font-bold">
          衣物是你的色彩，
          <br />
          穿搭是你的作品。
        </h1>
        <p className="text-lg text-muted-foreground">
          整理已有的衣服，保存自己的搭配，让每一件都被看见。
        </p>
      </div>
    </main>
  );
}
