package com.osamaaboelfath.pharaohchess;

import android.net.Uri;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Uses the canonical live app, with browser-owned login, storage and web capabilities. */
public class MainActivity extends LauncherActivity {
    @Override
    protected Uri getLaunchingUrl() {
        Uri data = getIntent().getData();
        return Uri.parse(LaunchUrl.resolve(data == null ? null : data.toString()));
    }
}
