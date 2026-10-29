export type CropSettings = {
  turns: number;
  aspect: number | null;
  zoom: number;
  x: number;
  y: number;
};
export function renderCrop(bitmap: ImageBitmap, settings: CropSettings) {
  const rotated = document.createElement("canvas");
  const odd = settings.turns % 2 !== 0;
  rotated.width = odd ? bitmap.height : bitmap.width;
  rotated.height = odd ? bitmap.width : bitmap.height;
  const context = rotated.getContext("2d");
  if (!context) throw new Error("无法处理图片");
  context.translate(rotated.width / 2, rotated.height / 2);
  context.rotate((settings.turns * Math.PI) / 2);
  context.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
  const aspect = settings.aspect ?? rotated.width / rotated.height;
  const baseWidth = Math.min(rotated.width, rotated.height * aspect);
  const width = baseWidth / settings.zoom;
  const height = width / aspect;
  const x = ((rotated.width - width) * settings.x) / 100;
  const y = ((rotated.height - height) * settings.y) / 100;
  const output = document.createElement("canvas");
  output.width = Math.max(1, Math.floor(width));
  output.height = Math.max(1, Math.floor(height));
  const target = output.getContext("2d");
  if (!target) throw new Error("无法处理图片");
  target.drawImage(rotated, x, y, width, height, 0, 0, output.width, output.height);
  return output;
}
