package com.jiahongw.palette.dev;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.media.ExifInterface;
import android.util.Base64;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;

final class PhotoEditor {
    static final int INPUT_BYTES = 40 * 1024 * 1024;

    static String transform(byte[] bytes, int turns, boolean square) throws Exception {
        var bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
        if (bounds.outWidth < 1 || bounds.outHeight < 1 || turns < 0 || turns > 3) {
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
            return encode(normalized, turns, square);
        } finally {
            if (normalized != decoded) normalized.recycle();
            decoded.recycle();
        }
    }

    private static String encode(Bitmap photo, int turns, boolean square) throws Exception {
        int width = photo.getWidth();
        int height = photo.getHeight();
        int side = Math.min(width, height);
        int cropWidth = square ? side : width;
        int cropHeight = square ? side : height;
        int left = (width - cropWidth) / 2;
        int top = (height - cropHeight) / 2;
        var crop = new Rect(left, top, left + cropWidth, top + cropHeight);

        double scale = Math.min(1, Math.min(2048.0 / Math.max(cropWidth, cropHeight),
            Math.sqrt(4_000_000.0 / (cropWidth * (double) cropHeight))));
        int w = Math.max(1, (int) (cropWidth * scale));
        int h = Math.max(1, (int) (cropHeight * scale));
        Bitmap output = Bitmap.createBitmap(turns % 2 == 0 ? w : h, turns % 2 == 0 ? h : w, Bitmap.Config.ARGB_8888);

        try (var jpeg = new ByteArrayOutputStream()) {
            var canvas = new Canvas(output);
            canvas.drawColor(Color.WHITE);
            canvas.translate(output.getWidth() / 2f, output.getHeight() / 2f);
            canvas.rotate(turns * 90);
            canvas.drawBitmap(photo, crop, new RectF(-w / 2f, -h / 2f, w / 2f, h / 2f), new Paint(Paint.FILTER_BITMAP_FLAG));
            if (!output.compress(Bitmap.CompressFormat.JPEG, 88, jpeg) || jpeg.size() > PaletteTransport.MAX_BYTES) {
                throw new IllegalStateException("处理后的图片过大");
            }
            return Base64.encodeToString(jpeg.toByteArray(), Base64.NO_WRAP);
        } finally {
            output.recycle();
        }
    }
}
