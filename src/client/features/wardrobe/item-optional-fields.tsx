import { seasonLabels, seasons } from "@shared/garment-types";
import type { ItemDetail, Scene } from "@shared/item-contracts";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SceneCreator } from "./scene-creator";
export function ItemOptionalFields({
  initialScenes,
  initialItem,
  revision,
  onRevision,
}: {
  initialScenes: Scene[];
  initialItem: ItemDetail | null;
  revision: number;
  onRevision: (value: number) => void;
}) {
  const [scenes, setScenes] = useState(initialScenes);
  return (
    <details className="optional-fields">
      <summary>补充季节、场景与购入信息</summary>
      <div className="space-y-6 pt-5">
        <fieldset>
          <legend className="field-legend">适合季节</legend>
          <div className="choice-grid">
            {seasons.map((season) => (
              <label key={season}>
                <input
                  type="checkbox"
                  name="seasons"
                  value={season}
                  defaultChecked={initialItem?.seasons.includes(season)}
                />
                {seasonLabels[season]}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="field-legend">使用场景</legend>
          <div className="choice-grid">
            {scenes.map((scene) => (
              <label key={scene.id}>
                <input
                  type="checkbox"
                  name="sceneIds"
                  value={scene.id}
                  defaultChecked={initialItem?.sceneIds.includes(scene.id)}
                />
                {scene.name}
              </label>
            ))}
          </div>
        </fieldset>
        <SceneCreator
          revision={revision}
          onCreated={(scene, nextRevision) => {
            setScenes([...scenes, scene]);
            onRevision(nextRevision);
          }}
        />
        <div className="form-two-columns">
          <div className="space-y-2">
            <Label htmlFor="item-color">颜色</Label>
            <Input
              id="item-color"
              defaultValue={initialItem?.colorName ?? ""}
              name="colorName"
              maxLength={40}
              placeholder="例如：米白、多色"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="item-brand">品牌</Label>
            <Input
              id="item-brand"
              defaultValue={initialItem?.brand ?? ""}
              name="brand"
              maxLength={100}
            />
          </div>
        </div>
        <div className="form-two-columns">
          <div className="space-y-2">
            <Label htmlFor="item-date">购入日期</Label>
            <Input
              id="item-date"
              defaultValue={initialItem?.purchasedOn ?? ""}
              name="purchasedOn"
              type="date"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="item-price">购买价格（元）</Label>
            <Input
              id="item-price"
              defaultValue={
                initialItem?.priceFen == null ? "" : (initialItem.priceFen / 100).toFixed(2)
              }
              name="price"
              inputMode="decimal"
              placeholder="未填写"
              maxLength={15}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="item-notes">备注</Label>
          <Textarea
            id="item-notes"
            defaultValue={initialItem?.notes ?? ""}
            name="notes"
            maxLength={2000}
            placeholder="面料、尺码，或你喜欢它的原因"
          />
        </div>
      </div>
    </details>
  );
}
