package com.jiahongw.palette.dev;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

final class SecureSession {
    private static final String LOCAL_ORIGIN = "http://localhost:5191";
    private static final String ENTRY = "cookie";
    private static final String LEGACY_ALIAS = "palette-local-session-v1";
    private static final String LEGACY_ENTRY = "sealed-session";
    private final String alias;
    private final SharedPreferences preferences;
    private final SharedPreferences legacyPreferences;

    SecureSession(Context context, String origin) {
        String namespace = namespace(origin);
        alias = "palette-session-" + namespace;
        preferences = context.getSharedPreferences("palette-private-" + namespace, Context.MODE_PRIVATE);
        legacyPreferences = origin.equals(LOCAL_ORIGIN)
            ? context.getSharedPreferences("palette-private", Context.MODE_PRIVATE)
            : null;
    }

    private static String namespace(String origin) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(origin.getBytes(StandardCharsets.UTF_8));
            return Base64.encodeToString(digest, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
        } catch (Exception failure) {
            throw new IllegalStateException("会话隔离不可用", failure);
        }
    }

    private SecretKey key(String keyAlias, boolean create) throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.getKey(keyAlias, null) instanceof SecretKey key) return key;
        if (!create) throw new IllegalStateException("会话密钥不可用");
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(keyAlias, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build());
        return generator.generateKey();
    }

    String read() throws Exception {
        String stored = preferences.getString(ENTRY, null);
        if (stored != null) return readSealed(stored, alias);
        if (legacyPreferences == null) return null;
        String legacyStored = legacyPreferences.getString(LEGACY_ENTRY, null);
        if (legacyStored == null) return null;
        String cookie = readSealed(legacyStored, LEGACY_ALIAS);
        write(cookie);
        if (!legacyPreferences.edit().remove(LEGACY_ENTRY).commit()) {
            throw new IllegalStateException("无法迁移本地会话");
        }
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(LEGACY_ALIAS)) store.deleteEntry(LEGACY_ALIAS);
        return cookie;
    }

    private String readSealed(String stored, String keyAlias) throws Exception {
        byte[] sealed = Base64.decode(stored, Base64.NO_WRAP);
        if (sealed.length < 29) throw new IllegalStateException("本地会话格式无效");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(keyAlias, false), new GCMParameterSpec(128, sealed, 0, 12));
        return new String(cipher.doFinal(sealed, 12, sealed.length - 12), StandardCharsets.UTF_8);
    }

    void write(String cookie) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key(alias, true));
        byte[] iv = cipher.getIV();
        if (iv.length != 12) throw new IllegalStateException("会话加密不可用");
        byte[] encrypted = cipher.doFinal(cookie.getBytes(StandardCharsets.UTF_8));
        byte[] sealed = new byte[iv.length + encrypted.length];
        System.arraycopy(iv, 0, sealed, 0, iv.length);
        System.arraycopy(encrypted, 0, sealed, iv.length, encrypted.length);
        if (!preferences.edit().putString(ENTRY, Base64.encodeToString(sealed, Base64.NO_WRAP)).commit()) {
            throw new IllegalStateException("无法保存本地会话");
        }
    }

    void remove() throws Exception {
        if (legacyPreferences != null) {
            if (!legacyPreferences.edit().remove(LEGACY_ENTRY).commit()) {
                throw new IllegalStateException("无法清除旧本地会话");
            }
            deleteKey(LEGACY_ALIAS);
        }
        if (!preferences.edit().remove(ENTRY).commit()) throw new IllegalStateException("无法清除本地会话");
        deleteKey(alias);
    }

    private static void deleteKey(String keyAlias) throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(keyAlias)) store.deleteEntry(keyAlias);
    }
}
