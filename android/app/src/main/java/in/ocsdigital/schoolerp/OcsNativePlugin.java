package in.ocsdigital.schoolerp;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** App ki chhoti native zarooratein: print aur Firebase (push) check. */
@CapacitorPlugin(name = "OcsNative")
public class OcsNativePlugin extends Plugin {

    /** Web page (ID card, report card, receipt) -> Android print / "Save as PDF". */
    @PluginMethod
    public void print(PluginCall call) {
        String name = call.getString("name", "School Document");
        getActivity().runOnUiThread(() -> {
            PrintManager pm = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
            PrintDocumentAdapter adapter = getBridge().getWebView().createPrintDocumentAdapter(name);
            pm.print(name, adapter, new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
            call.resolve();
        });
    }

    /** google-services.json ke saath build hua? Nahi to push register karne par app crash hoti, isliye pehle check. */
    @PluginMethod
    public void hasPush(PluginCall call) {
        Context c = getContext();
        int id = c.getResources().getIdentifier("google_app_id", "string", c.getPackageName());
        JSObject r = new JSObject();
        r.put("enabled", id != 0);
        call.resolve(r);
    }
}
