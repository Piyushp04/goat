package com.nutrinova.label;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import static java.nio.charset.StandardCharsets.UTF_8;

final class ReaderSettings {
    private static final String ALIAS="nutrinova.gemini";
    private final SharedPreferences prefs;
    ReaderSettings(Context context) {
        prefs=context.getSharedPreferences("reader",Context.MODE_PRIVATE);
    }
    private SecretKey key() throws Exception {
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if(ks.containsAlias(ALIAS))return (SecretKey)ks.getKey(ALIAS,null);
        KeyGenerator gen=KeyGenerator.getInstance("AES","AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(ALIAS,
            KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes("GCM").setEncryptionPaddings("NoPadding").build());
        return gen.generateKey();
    }
    @JavascriptInterface public boolean save(String value) {
        if(value.isEmpty())return prefs.edit().clear().commit();
        try {
            Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE,key());
            byte[] bytes=c.doFinal(value.getBytes(UTF_8));
            return prefs.edit().putString("iv",Base64.encodeToString(c.getIV(),2))
                .putString("data",Base64.encodeToString(bytes,2)).commit();
        } catch(Exception e){return false;}
    }
    @JavascriptInterface public String load() {
        if(!prefs.contains("data"))return "";
        try {
            Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(prefs.getString("iv",""),2)));
            return new String(c.doFinal(Base64.decode(prefs.getString("data",""),2)),UTF_8);
        } catch(Exception e){return "";}
    }
}
