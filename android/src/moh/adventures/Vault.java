package moh.adventures;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Keeps the GitHub key encrypted. What unlocks it stays in the phone's own key store and never leaves it. */
final class Vault {
  private static final String NAME = "moh-vault";

  private static SharedPreferences box(Context c) { return c.getSharedPreferences(NAME, Context.MODE_PRIVATE); }

  private static SecretKey lock() throws Exception {
    KeyStore k = KeyStore.getInstance("AndroidKeyStore");
    k.load(null);
    SecretKey s = (SecretKey) k.getKey(NAME, null);
    if (s != null) return s;
    KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
    g.init(new KeyGenParameterSpec.Builder(NAME, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
    return g.generateKey();
  }

  static void write(Context c, String text) throws Exception {
    Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
    x.init(Cipher.ENCRYPT_MODE, lock());
    byte[] b = x.doFinal(text.getBytes(StandardCharsets.UTF_8));
    if (!box(c).edit().putString("iv", Base64.encodeToString(x.getIV(), Base64.NO_WRAP)).putString("v", Base64.encodeToString(b, Base64.NO_WRAP)).commit()) throw new Exception("not saved");
  }

  static String read(Context c) {
    String iv = box(c).getString("iv", null), v = box(c).getString("v", null);
    if (iv == null || v == null) return null;
    try {
      Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
      x.init(Cipher.DECRYPT_MODE, lock(), new GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)));
      return new String(x.doFinal(Base64.decode(v, Base64.NO_WRAP)), StandardCharsets.UTF_8);
    } catch (Exception e) { return null; }
  }

  static void drop(Context c) { box(c).edit().clear().commit(); }
}
