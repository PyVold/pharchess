package com.osamaaboelfath.pharaohchess;

import static org.junit.Assert.*;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;
import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.Shadows;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.LooperMode;
import org.robolectric.android.controller.ActivityController;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 28)
@LooperMode(LooperMode.Mode.PAUSED)
public class MainActivityTest {
    public static class TestActivity extends MainActivity {
        FakeApi fake;
        @Override protected NativeApi createApi() { fake = new FakeApi(this); return fake; }
    }
    static class FakeApi extends NativeApi {
        final List<String> requests = new ArrayList<>();
        FakeApi(Context context) { super(context); }
        @Override void get(String path, Callback callback) {
            requests.add(path);
            if (path.equals("/api/session")) callback.complete(json("user", JSONObject.NULL), null);
        }
        @Override void post(String path, JSONObject body, Callback callback) {
            requests.add(path + ":" + body.optString("action"));
            if (path.equals("/api/matchmaking")) callback.complete(json("started", System.currentTimeMillis()), null);
        }
    }
    private View findText(View view, String title) {
        if (view instanceof TextView && ((TextView) view).getText().toString().equals(title)) return view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                View match = findText(group.getChildAt(i), title);
                if (match != null) return match;
            }
        }
        return null;
    }
    private void assertNativeViews(View view) {
        assertFalse(view.getClass().getName(), view instanceof android.webkit.WebView);
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) assertNativeViews(group.getChildAt(i));
        }
    }
    @Test public void appStartsWithoutABrowserAndSearchesThroughTheApi() throws Exception {
        try (ActivityController<TestActivity> controller = Robolectric.buildActivity(TestActivity.class)) {
            TestActivity app = controller.create().start().resume().visible().get();
            View decor = app.getWindow().getDecorView();
            assertNativeViews(decor);
            assertNull(Shadows.shadowOf(app).getNextStartedActivity());
            assertNotNull(findText(decor, "شطرنج الفراعنة"));
            assertNotNull(findText(decor, "العب دلوقتي"));
            findText(decor, "ابحث عن لاعب").performClick();
            assertTrue(app.fake.requests.contains("/api/matchmaking:start"));
            assertNull(Shadows.shadowOf(app).getNextStartedActivity());
            findText(decor, "إلغاء البحث").performClick();
            assertTrue(app.fake.requests.contains("/api/matchmaking:cancel"));
        }
    }
    @Test public void searchCounterKeepsTimeAcrossNavigationAndPause() throws Exception {
        try(ActivityController<TestActivity> controller=Robolectric.buildActivity(TestActivity.class)){
            TestActivity app=controller.create().start().resume().visible().get();View decor=app.getWindow().getDecorView();
            findText(decor,"ابحث عن لاعب").performClick();
            Shadows.shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofMillis(3500));
            java.lang.reflect.Field counter=MainActivity.class.getDeclaredField("searchCounter");counter.setAccessible(true);
            java.lang.reflect.Field started=MainActivity.class.getDeclaredField("searchStarted");started.setAccessible(true);
            assertEquals("now="+android.os.SystemClock.elapsedRealtime()+" start="+started.getLong(app),"بندور على منافس… 00:03",((TextView)counter.get(app)).getText().toString());
            java.lang.reflect.Method render=MainActivity.class.getDeclaredMethod("render",String.class);render.setAccessible(true);render.invoke(app,"friends");
            Shadows.shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofSeconds(2));render.invoke(app,"matchmaking");
            assertNotNull(findText(decor,"بندور على منافس… 00:05"));
            controller.pause();Shadows.shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofSeconds(2));controller.resume();
            Shadows.shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofSeconds(1));
            assertNotNull(findText(decor,"بندور على منافس… 00:08"));
        }
    }
    @Test public void boardAlwaysMeasuresSquareAndFitsItsAvailableWidth(){
        ChessBoardView board=new ChessBoardView(org.robolectric.RuntimeEnvironment.getApplication());
        board.measure(View.MeasureSpec.makeMeasureSpec(393,View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(0,View.MeasureSpec.UNSPECIFIED));
        assertEquals(393,board.getMeasuredWidth());assertEquals(393,board.getMeasuredHeight());
    }
    @Test public void sharedAndHistoricalLinksRequestNativeReplays() {
        String share = "0123456789abcdef0123456789abcdef";
        Intent classic = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(
            "https://pharchess.com/?section=classics&classic=historic-18"));
        try (ActivityController<TestActivity> controller = Robolectric.buildActivity(TestActivity.class, classic)) {
            TestActivity app = controller.create().start().resume().visible().get();
            assertTrue(app.fake.requests.contains("/api/native-replay?classic=historic-18"));
            Intent shared = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(
                "https://pharchess.com/?section=shared&share=" + share));
            controller.newIntent(shared);
            assertTrue(app.fake.requests.contains("/api/native-replay?share=" + share));
            assertNull(Shadows.shadowOf(app).getNextStartedActivity());
        }
    }
    @Test public void malformedAuthLinksDoNotOpenBrowserOrExchangeCredentials() {
        Intent intent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("pharaohchess://auth?code=bad&state=bad"));
        try (ActivityController<TestActivity> controller = Robolectric.buildActivity(TestActivity.class, intent)) {
            TestActivity app = controller.create().start().resume().visible().get();
            assertFalse(app.fake.requests.stream().anyMatch(path -> path.startsWith("/api/native-session")));
            assertNull(Shadows.shadowOf(app).getNextStartedActivity());
        }
    }
    @Test public void nativeBoardAcceptsOnlyLegalOwnTurnMoves() {
        Context context = org.robolectric.RuntimeEnvironment.getApplication();
        ChessBoardView board = new ChessBoardView(context);
        android.widget.FrameLayout parent = new android.widget.FrameLayout(context);
        parent.addView(board);
        board.layout(0, 0, 400, 400);
        List<String> moves = new ArrayList<>();
        board.setMoveListener((from, to) -> moves.add(from + to));
        org.json.JSONArray legal = new org.json.JSONArray();
        legal.put(NativeApi.json("from", "e2", "to", "e4"));
        board.setPosition("8/8/8/8/8/8/4P3/8 w - - 0 1", "w", legal, null, true);
        tap(board, 225, 325); tap(board, 225, 225);
        assertEquals(java.util.Collections.singletonList("e2e4"), moves);
    }
    @Test
    @org.robolectric.annotation.GraphicsMode(org.robolectric.annotation.GraphicsMode.Mode.NATIVE)
    public void nativeHomeRendersToBitmap() throws Exception {
        try (ActivityController<TestActivity> controller = Robolectric.buildActivity(TestActivity.class)) {
            TestActivity app = controller.create().start().resume().visible().get();
            View decor = app.getWindow().getDecorView();
            decor.measure(View.MeasureSpec.makeMeasureSpec(432, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(900, View.MeasureSpec.EXACTLY));
            decor.layout(0, 0, 432, 900);
            Bitmap bitmap = Bitmap.createBitmap(432, 900, Bitmap.Config.ARGB_8888);
            decor.draw(new Canvas(bitmap));
            assertNotEquals(0, bitmap.getPixel(50, 300));
            File directory = new File("build/reports/native-preview");
            directory.mkdirs();
            try (FileOutputStream output = new FileOutputStream(new File(directory, "home.png"))) {
                bitmap.compress(Bitmap.CompressFormat.PNG, 100, output);
            }
        }
    }
    @Test
    @org.robolectric.annotation.GraphicsMode(org.robolectric.annotation.GraphicsMode.Mode.NATIVE)
    public void searchAndMatchHaveNativeVisualPreviews() throws Exception {
        try(ActivityController<TestActivity> controller=Robolectric.buildActivity(TestActivity.class)) {
            TestActivity app=controller.create().start().resume().visible().get();View decor=app.getWindow().getDecorView();
            findText(decor,"ابحث عن لاعب").performClick();Shadows.shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofMillis(3500));savePreview(decor,"search");
            JSONObject position=NativeApi.json("id","123456abcdef","fen","rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1","turn","b","joined",true,"result",JSONObject.NULL,"names",NativeApi.json("w","Osama","b","Horus PC"),"clock",NativeApi.json("remaining",NativeApi.json("w",300000,"b",299000),"running",true,"active","b"),"history",new org.json.JSONArray().put("e4"),"last",NativeApi.json("from","e2","to","e4"));
            for(String field:new String[]{"room","seat","game"}){java.lang.reflect.Field member=MainActivity.class.getDeclaredField(field);member.setAccessible(true);member.set(app,field.equals("room")?"123456abcdef":field.equals("seat")?"w":position);}
            java.lang.reflect.Method render=MainActivity.class.getDeclaredMethod("renderMatch");render.setAccessible(true);render.invoke(app);savePreview(decor,"match");
        }
    }
    private void savePreview(View decor,String name) throws Exception {
        decor.measure(View.MeasureSpec.makeMeasureSpec(432,View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(900,View.MeasureSpec.EXACTLY));decor.layout(0,0,432,900);
        Bitmap bitmap=Bitmap.createBitmap(432,900,Bitmap.Config.ARGB_8888);decor.draw(new Canvas(bitmap));
        File directory=new File("build/reports/native-preview");directory.mkdirs();try(FileOutputStream output=new FileOutputStream(new File(directory,name+".png"))){bitmap.compress(Bitmap.CompressFormat.PNG,100,output);}
    }
    private void tap(View view, float x, float y) {
        view.onTouchEvent(android.view.MotionEvent.obtain(0, 0, android.view.MotionEvent.ACTION_DOWN, x, y, 0));
        view.onTouchEvent(android.view.MotionEvent.obtain(0, 1, android.view.MotionEvent.ACTION_UP, x, y, 0));
    }
}
