package ir.arx.arena;

import android.content.Intent;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.net.URL;
import java.security.MessageDigest;
import javax.net.ssl.HttpsURLConnection;

@CapacitorPlugin(name = "ArenaUpdate")
public class ArenaUpdate extends Plugin {
    @PluginMethod public void install(PluginCall call) {
        String url = call.getString("url", "");
        String digest = call.getString("digest", "");
        if (!url.matches("https://github[.]com/maddixmhn/arx-arena/releases/download/v[0-9]+[.][0-9]+[.][0-9]+/arena[.]apk")
                || !digest.matches("[a-f0-9]{64}")) {
            call.reject("Invalid release");
            return;
        }
        new Thread(() -> {
            File apk = null;
            try {
                File updates = new File(getContext().getCacheDir(), "updates");
                if (!updates.isDirectory() && !updates.mkdirs()) throw new IOException();
                apk = File.createTempFile("arena-", ".apk", updates);
                MessageDigest hash = MessageDigest.getInstance("SHA-256");
                HttpsURLConnection connection = (HttpsURLConnection) new URL(url).openConnection();
                connection.setConnectTimeout(15000);
                connection.setReadTimeout(30000);
                try (InputStream in = connection.getInputStream();
                     OutputStream out = new FileOutputStream(apk)) {
                    byte[] data = new byte[32768];
                    int total = 0;
                    for (int n; (n = in.read(data)) != -1;) {
                        if ((total += n) > 512 * 1024 * 1024) throw new IOException();
                        hash.update(data, 0, n);
                        out.write(data, 0, n);
                    }
                } finally { connection.disconnect(); }
                StringBuilder hex = new StringBuilder();
                for (byte b : hash.digest()) hex.append(String.format("%02x", b & 255));
                if (!digest.equals(hex.toString())) throw new IOException();
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(FileProvider.getUriForFile(getContext(),
                    getContext().getPackageName() + ".fileprovider", apk),
                    "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                getActivity().startActivity(intent);
                call.resolve();
            } catch (Exception error) {
                if (apk != null) apk.delete();
                call.reject("Update failed");
            }
        }).start();
    }
}
