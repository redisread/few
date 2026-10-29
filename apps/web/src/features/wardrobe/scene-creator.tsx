import type { Scene } from "@palette/api/item-contracts";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { api } from "../../lib/http";
export function SceneCreator({
  revision,
  onCreated,
}: {
  revision: number;
  onCreated: (scene: Scene, revision: number) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function create() {
    if (!name.trim()) return;
    setPending(true);
    setError("");
    try {
      const result = await api<{ id: string; revision: number }>("/scenes", {
        method: "POST",
        body: JSON.stringify({ revision, name }),
      });
      onCreated({ id: result.id, name: name.trim(), sortOrder: 0 }, result.revision);
      setName("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "新增场景失败");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          aria-label="新场景名称"
          placeholder="例如：旅行"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={40}
        />
        <Button type="button" variant="outline" disabled={pending || !name.trim()} onClick={create}>
          {pending ? "添加中…" : "新增场景"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
