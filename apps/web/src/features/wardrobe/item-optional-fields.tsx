import { seasonLabels, seasons } from "@palette/api/garment-types";
import type { ItemDetail, Scene } from "@palette/api/item-contracts";
import { useState } from "react";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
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
  const [color, setColor] = useState({
    name: initialItem?.colorName ?? "",
    hex: initialItem?.colorHex ?? "",
  });
  const [scenes, setScenes] = useState(initialScenes);
  return (
    <div className="optional-fields">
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
        <fieldset>
          <legend className="field-legend">选择颜色</legend>
          <div className="color-swatches">
            {[
              ["白色", "#FFFFFF"],
              ["米色", "#E9DFC8"],
              ["灰色", "#929292"],
              ["黑色", "#252525"],
              ["蓝色", "#5F8DCB"],
              ["绿色", "#7D9D80"],
              ["红色", "#CF6765"],
              ["粉色", "#EBA8BC"],
              ["黄色", "#EACD69"],
              ["棕色", "#99745B"],
              ["紫色", "#AB94BF"],
            ].map(([name, hex]) => (
              <button
                key={name}
                type="button"
                aria-label={name}
                aria-pressed={color.hex === hex}
                style={{ background: hex }}
                onClick={() => setColor({ name: name ?? "", hex: hex ?? "" })}
              />
            ))}
          </div>
          <input type="hidden" name="colorHex" value={color.hex} />
        </fieldset>
        <div className="space-y-2">
          <Label htmlFor="item-color">颜色</Label>
          <Input
            id="item-color"
            value={color.name}
            onChange={(event) => setColor({ name: event.target.value, hex: "" })}
            name="colorName"
            maxLength={40}
            placeholder="未选择 / 自定义颜色"
          />
        </div>
        <div className="form-two-columns">
          <div className="space-y-2">
            <Label htmlFor="item-brand">品牌</Label>
            <Input
              id="item-brand"
              defaultValue={initialItem?.brand ?? ""}
              name="brand"
              maxLength={100}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="item-date">购入日期</Label>
            <Input
              id="item-date"
              defaultValue={initialItem?.purchasedOn ?? ""}
              name="purchasedOn"
              type="date"
            />
          </div>
        </div>
        <div className="form-two-columns">
          <div className="space-y-2">
            <Label htmlFor="item-price">购买价格（元）</Label>
            <Input
              id="item-price"
              defaultValue={
                initialItem?.priceFen == null ? "" : (initialItem.priceFen / 100).toFixed(2)
              }
              name="price"
              inputMode="decimal"
              placeholder="未填写（不计为 0 元）"
              maxLength={15}
            />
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
      </div>
    </div>
  );
}
