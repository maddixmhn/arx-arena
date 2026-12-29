package ir.arx.arena;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(ArenaUpdate.class);
        super.onCreate(state);
    }
}
