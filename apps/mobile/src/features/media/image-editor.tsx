import { File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as Picker from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import { Image, Linking, Text, View } from "react-native";
import { Button } from "../../components/ui/button";
import { Card, ui } from "../../components/ui/layout";
import type { ApiClient } from "../../data/api";
import { useWardrobeAccess } from "../wardrobe/access";
import { PrivateImage } from "../wardrobe/private-image";
import { imageDimensions } from "./limits";

export type { DraftImage } from "./upload";

import { type DraftImage, uploadDraftImages } from "./upload";
export function uploadImages(
  api: ApiClient,
  images: DraftImage[],
  ready: (key: string, id: string) => void,
  signal: AbortSignal,
) {
  return uploadDraftImages(api, images, ready, signal, async (uri) => {
    const file = new File(uri);
    if (file.size > 8 * 1024 * 1024) throw Error("处理后的图片仍超过8MB，请选择更小的图片");
    return file.bytes();
  });
}
export function ImageEditor({
  images,
  onChange,
  max = 5,
  disabled = false,
  onBusyChange,
}: {
  images: DraftImage[];
  onChange: (images: DraftImage[]) => void;
  max?: number;
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const { reader, ownerId, cookie } = useWardrobeAccess();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [denied, setDenied] = useState(false);
  const locked = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function run(action: () => Promise<void>) {
    if (locked.current || disabled) return;
    locked.current = true;
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    try {
      await action();
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : "图片处理失败，请重试");
    } finally {
      locked.current = false;
      if (mounted.current) {
        setBusy(false);
        onBusyChange?.(false);
      }
    }
  }
  async function encode(uri: string, width: number, height: number) {
    const size = imageDimensions(width, height);
    const context = ImageManipulator.manipulate(uri, {
      maxWidth: size.width,
      maxHeight: size.height,
    });
    context.resize(size);
    const rendered = await context.renderAsync();
    try {
      return await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
    } finally {
      rendered.release();
      context.release();
    }
  }
  function pick(camera: boolean) {
    void run(async () => {
      if (images.length >= max) return;
      if (camera) {
        const permission = await Picker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setDenied(true);
          throw Error("相机权限未开启，可以改用相册或前往设置开启。");
        }
      }
      const result = await (camera ? Picker.launchCameraAsync : Picker.launchImageLibraryAsync)({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 1,
        exif: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) return;
      if ((asset.fileSize ?? new File(asset.uri).size) > 40 * 1024 * 1024)
        throw Error("原图不能超过40MB");
      const encoded = await encode(asset.uri, asset.width, asset.height);
      if (mounted.current) onChange([...images, { key: encoded.uri, uri: encoded.uri }]);
    });
  }
  function transform(index: number, crop: boolean) {
    void run(async () => {
      const image = images[index];
      if (!image) return;
      let downloaded: File | undefined;
      let uri = image.uri;
      try {
        if (!uri && image.id) {
          downloaded = await File.downloadFileAsync(
            reader.imageURL(image.id, ownerId),
            new File(Paths.cache, `palette-${Date.now()}.jpg`),
            { headers: { Cookie: cookie } },
          );
          uri = downloaded.uri;
        }
        if (!uri) throw Error("图片不可用");
        const context = ImageManipulator.manipulate(uri, { maxWidth: 2000, maxHeight: 2000 });
        if (crop) {
          const original = await context.renderAsync();
          const side = Math.min(original.width, original.height);
          context.crop({
            originX: Math.floor((original.width - side) / 2),
            originY: Math.floor((original.height - side) / 2),
            width: side,
            height: side,
          });
          original.release();
        } else context.rotate(90);
        const result = await context.renderAsync();
        const saved = await result.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
        result.release();
        context.release();
        if (mounted.current)
          onChange(images.map((x, i) => (i === index ? { key: saved.uri, uri: saved.uri } : x)));
      } finally {
        downloaded?.delete();
      }
    });
  }
  return (
    <Card>
      <Text style={ui.text}>
        图片 {images.length}/{max}（第一张为主图）
      </Text>
      <Text style={ui.muted}>选择时可裁剪；照片仅在保存时上传。</Text>
      {images.map((image, index) => (
        <View key={image.key} style={{ gap: 10 }}>
          {image.uri ? (
            <Image
              source={{ uri: image.uri }}
              style={{ height: 200, width: "100%" }}
              resizeMode="contain"
            />
          ) : (
            <PrivateImage id={image.id ?? null} name={`图片${index + 1}`} height={200} />
          )}
          <View style={ui.row}>
            <Button
              label="旋转"
              disabled={busy || disabled}
              onPress={() => transform(index, false)}
            />
            <Button
              label="居中裁方"
              disabled={busy || disabled}
              onPress={() => transform(index, true)}
            />
            {index > 0 && (
              <Button
                label="设为主图"
                disabled={busy || disabled}
                onPress={() => onChange([image, ...images.filter((_, i) => i !== index)])}
              />
            )}
            <Button
              label="移除图片"
              disabled={busy || disabled}
              onPress={() => onChange(images.filter((_, i) => i !== index))}
            />
          </View>
        </View>
      ))}
      {images.length < max && (
        <View style={ui.row}>
          <Button
            label={busy ? "处理图片中…" : "相册选图"}
            disabled={busy || disabled}
            onPress={() => pick(false)}
          />
          <Button label="拍照" disabled={busy || disabled} onPress={() => pick(true)} />
        </View>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={ui.error}>
          {error}
        </Text>
      )}
      {denied && <Button label="打开系统设置" onPress={() => void Linking.openSettings()} />}
    </Card>
  );
}
