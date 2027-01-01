package com.jiahongw.few.dev;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.RectF;
import android.media.ExifInterface;
import android.util.Base64;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;

final class PhotoEditor {
    static final int INPUT_BYTES = 40 * 1024 * 1024;

    record Crop(int turns, double aspect, double zoom, double x, double y) {
        static final Crop ORIGINAL = new Crop(0, 0, 1, 50, 50);

        Crop {
            if (turns < 0 || turns > 3 || !(aspect == 0 || aspect == 1 || aspect == 0.75 || aspect == 4.0 / 3)
                || !(zoom >= 1 && zoom <= 3) || !(x >= 0 && x <= 100) || !(y >= 0 && y <= 100)) {
                throw new IllegalArgumentException("无效的裁剪参数");
            }
        }
    }

    static String transform(byte[] bytes, Crop crop) throws Exception {
        var bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
        if (bounds.outWidth < 1 || bounds.outHeight < 1) {
            throw new IllegalArgumentException("无法读取图片");
        }
        var options = new BitmapFactory.Options();
        options.inSampleSize = 1;
        while (Math.max(bounds.outWidth, bounds.outHeight) / options.inSampleSize > 4096) {
            options.inSampleSize *= 2;
        }
        Bitmap decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
        if (decoded == null) throw new IllegalArgumentException("无法读取图片");
        Bitmap normalized = decoded;
        try {
            if ("image/jpeg".equals(bounds.outMimeType)) {
                var exif = new ExifInterface(new ByteArrayInputStream(bytes));
                var orientation = new Matrix();
                int direction = exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
                switch (direction) {
                    case ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> orientation.postScale(-1, 1);
                    case ExifInterface.ORIENTATION_FLIP_VERTICAL -> orientation.postScale(1, -1);
                    case ExifInterface.ORIENTATION_ROTATE_90 -> orientation.postRotate(90);
                    case ExifInterface.ORIENTATION_ROTATE_180 -> orientation.postRotate(180);
                    case ExifInterface.ORIENTATION_ROTATE_270 -> orientation.postRotate(270);
                    case ExifInterface.ORIENTATION_TRANSPOSE -> {
                        orientation.postScale(-1, 1);
                        orientation.postRotate(270);
                    }
                    case ExifInterface.ORIENTATION_TRANSVERSE -> {
                        orientation.postScale(-1, 1);
                        orientation.postRotate(90);
                    }
                    default -> { }
                }
                if (!orientation.isIdentity()) {
                    normalized = Bitmap.createBitmap(decoded, 0, 0, decoded.getWidth(), decoded.getHeight(), orientation, true);
                }
            }
            return encode(normalized, crop);
        } finally {
            if (normalized != decoded) normalized.recycle();
            decoded.recycle();
        }
    }

    private static int pixelLength(double length) {
        // Recover integral dimensions before truncating genuine fractions.
        return Math.max(1, (int) Math.floor(length + length * Math.ulp(1.0) * 4));
    }

    private static String encode(Bitmap photo, Crop crop) throws Exception {
        boolean odd = crop.turns() % 2 != 0;
        double width = odd ? photo.getHeight() : photo.getWidth();
        double height = odd ? photo.getWidth() : photo.getHeight();
        double cropWidth = (crop.aspect() == 0 ? width : Math.min(width, height * crop.aspect())) / crop.zoom();
        double cropHeight = (crop.aspect() == 0 ? height : Math.min(height, width / crop.aspect())) / crop.zoom();
        double left = (width - cropWidth) * crop.x() / 100;
        double top = (height - cropHeight) * crop.y() / 100;

        double scale = Math.min(1, Math.min(2048.0 / Math.max(cropWidth, cropHeight),
            Math.sqrt(4_000_000.0 / (cropWidth * cropHeight))));
        int w = pixelLength(cropWidth * scale);
        int h = pixelLength(cropHeight * scale);
        Bitmap output = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);

        boolean preserveAlpha = photo.hasAlpha();
        try (var out = new ByteArrayOutputStream()) {
            var canvas = new Canvas(output);
            if (!preserveAlpha) {
                canvas.drawColor(Color.WHITE);
            }
            canvas.scale((float) (w / cropWidth), (float) (h / cropHeight));
            canvas.translate((float) (width / 2 - left), (float) (height / 2 - top));
            canvas.rotate(crop.turns() * 90);
            float halfWidth = photo.getWidth() / 2f;
            float halfHeight = photo.getHeight() / 2f;
            canvas.drawBitmap(photo, null, new RectF(-halfWidth, -halfHeight, halfWidth, halfHeight),
                new Paint(Paint.FILTER_BITMAP_FLAG));
            Bitmap.CompressFormat format = preserveAlpha ? Bitmap.CompressFormat.PNG : Bitmap.CompressFormat.JPEG;
            int quality = preserveAlpha ? 100 : 88;
            if (!output.compress(format, quality, out) || out.size() > FewTransport.MAX_BYTES) {
                throw new IllegalStateException("处理后的图片过大");
            }
            return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } finally {
            output.recycle();
        }
    }
}
