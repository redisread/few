package com.jiahongw.palette.dev;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Base64;
import android.widget.TextView;
import com.longbridge.nsh.NshCacheOptions;
import com.longbridge.nsh.NshHostReply;
import com.longbridge.nsh.NshView;
import java.io.FileInputStream;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class PaletteActivity extends Activity {
    private static final int CAPTURE_IMAGE = 91;
    private static final int CAMERA_FLAGS = Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private NshView client;
    private NshHostReply camera;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        CameraFile.file(this).delete();
        var origin = BuildConfig.PALETTE_API_ORIGIN;
        var transport = new PaletteTransport(new SecureSession(this, origin));
        client = new NshView(this);
        client.handle("palette.config", (input, reply) -> reply.resolve(origin));
        client.setCacheOptions(NshCacheOptions.builder().noDiskCache().imagesOff().build());
        client.handle("palette.http", (input, reply) -> worker.execute(() -> {
            try {
                if (!(input instanceof Map<?, ?> fields)) throw new IllegalArgumentException();
                reply.resolve(transport.send(fields));
            } catch (Exception failure) {
                reply.reject("本地请求未完成，请检查连接");
            }
        }));
        client.handle("palette.photo", (input, reply) -> worker.execute(() -> {
            try {
                if (!(input instanceof Map<?, ?> args) || !(args.get("data") instanceof String data)
                    || !(args.get("turns") instanceof Number turns) || turns.intValue() != turns.doubleValue()
                    || !(args.get("aspect") instanceof Number aspect) || !(args.get("zoom") instanceof Number zoom)
                    || !(args.get("x") instanceof Number x) || !(args.get("y") instanceof Number y)
                    || data.length() > (PhotoEditor.INPUT_BYTES + 2) / 3 * 4) {
                    throw new IllegalArgumentException();
                }
                byte[] bytes = Base64.decode(data, Base64.NO_WRAP);
                if (bytes.length > PhotoEditor.INPUT_BYTES) throw new IllegalArgumentException();
                reply.resolve(PhotoEditor.transform(bytes, new PhotoEditor.Crop(
                    turns.intValue(), aspect.doubleValue(), zoom.doubleValue(), x.doubleValue(), y.doubleValue())));
            } catch (Exception failure) {
                reply.reject("无法处理图片");
            }
        }));
        client.handle("palette.camera", (input, reply) -> takePhoto(reply));
        setContentView(client);
        if (!client.loadAssetBundle("nsh")) {
            var label = new TextView(this);
            label.setText("无法启动衣谱客户端");
            setContentView(label);
        }
    }

    @Override @SuppressWarnings("deprecation")
    public void onBackPressed() {
        // NSH installs its own Activity back listener from API 28 onward.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P && client != null && client.handleBack()) return;
        super.onBackPressed();
    }

    @SuppressWarnings("deprecation")
    private void takePhoto(NshHostReply reply) {
        if (camera != null) {
            reply.reject("相机已经打开");
            return;
        }
        var output = CameraFile.file(this);
        var uri = CameraFile.uri(this);
        try {
            if (output.exists() && !output.delete()) throw new IllegalStateException();
            if (!output.createNewFile()) throw new IllegalStateException();
            var request = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            request.putExtra(MediaStore.EXTRA_OUTPUT, uri);
            request.setClipData(ClipData.newRawUri("Palette 相机临时照片", uri));
            request.addFlags(CAMERA_FLAGS);
            camera = reply;
            startActivityForResult(request, CAPTURE_IMAGE);
        } catch (Exception failure) {
            camera = null;
            revokeUriPermission(uri, CAMERA_FLAGS);
            output.delete();
            reply.reject("当前设备无法打开相机");
        }
    }

    @Override @SuppressWarnings("deprecation")
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code != CAPTURE_IMAGE || camera == null) return;
        var reply = camera;
        var file = CameraFile.file(this);
        revokeUriPermission(CameraFile.uri(this), CAMERA_FLAGS);
        if (result != RESULT_OK) {
            camera = null;
            file.delete();
            reply.resolve(null);
            return;
        }
        worker.execute(() -> {
            try (var stream = new FileInputStream(file)) {
                byte[] photo = PaletteTransport.readBounded(stream, PhotoEditor.INPUT_BYTES);
                reply.resolve(PhotoEditor.transform(photo, PhotoEditor.Crop.ORIGINAL));
            } catch (Exception failure) {
                reply.reject("无法读取拍摄的照片");
            } finally {
                file.delete();
                runOnUiThread(() -> camera = null);
            }
        });
    }

    @Override protected void onDestroy() {
        if (camera != null) {
            camera.reject("相机已关闭");
            camera = null;
            revokeUriPermission(CameraFile.uri(this), CAMERA_FLAGS);
            CameraFile.file(this).delete();
        }
        if (client != null) client.destroy();
        worker.shutdownNow();
        super.onDestroy();
    }
}
