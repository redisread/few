package com.jiahongw.palette.dev;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.File;
import java.io.FileNotFoundException;

public final class CameraFile extends ContentProvider {
    static File file(Context context) {
        return new File(context.getCacheDir(), "palette-camera.jpg");
    }

    static Uri uri(Context context) {
        return Uri.parse("content://" + context.getPackageName() + ".camera/photo.jpg");
    }

    @Override public boolean onCreate() { return true; }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        Context context = getContext();
        if (context == null || !uri(context).equals(uri) || !file(context).isFile()) {
            throw new FileNotFoundException();
        }
        return ParcelFileDescriptor.open(file(context), ParcelFileDescriptor.parseMode(mode));
    }

    @Override public String getType(Uri uri) { return "image/jpeg"; }

    @Override public Cursor query(Uri uri, String[] p, String s, String[] a, String sort) {
        return null;
    }

    @Override public Uri insert(Uri uri, ContentValues values) {
        throw new UnsupportedOperationException();
    }

    @Override public int update(Uri uri, ContentValues values, String s, String[] a) {
        throw new UnsupportedOperationException();
    }

    @Override public int delete(Uri uri, String s, String[] a) {
        throw new UnsupportedOperationException();
    }
}
