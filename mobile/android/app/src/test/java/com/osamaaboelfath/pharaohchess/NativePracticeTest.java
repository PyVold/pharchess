package com.osamaaboelfath.pharaohchess;

import static org.junit.Assert.*;
import android.os.Looper;
import org.json.JSONObject;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.*;
import java.util.concurrent.atomic.AtomicReference;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=28)
@LooperMode(LooperMode.Mode.PAUSED)
public class NativePracticeTest {
    private JSONObject action(NativePractice engine,String script) throws Exception {
        AtomicReference<JSONObject> value=new AtomicReference<>();AtomicReference<String> error=new AtomicReference<>();
        engine.run(script,(data,failure)->{value.set(data);error.set(failure);});
        long deadline=System.nanoTime()+java.util.concurrent.TimeUnit.SECONDS.toNanos(15);
        while(value.get()==null&&error.get()==null&&System.nanoTime()<deadline){Thread.sleep(10);Shadows.shadowOf(Looper.getMainLooper()).idle();}
        assertNull(error.get(),error.get());assertNotNull("Native rules did not respond",value.get());return value.get();
    }
    @Test public void localRulesRejectIllegalMovesAndComputerMakesLegalReply() throws Exception {
        try(NativePractice engine=new NativePractice(RuntimeEnvironment.getApplication())){
            assertEquals(20,action(engine,"reset()").getJSONArray("legal").length());
            JSONObject e4=action(engine,"play('e2','e4','q')");assertEquals("b",e4.getString("turn"));
            JSONObject reply=action(engine,"computer(1)");assertEquals("w",reply.getString("turn"));assertEquals(2,reply.getJSONArray("history").length());
            assertEquals(0,action(engine,"undo(true,'w')").getJSONArray("history").length());
        }
    }
    @Test public void customSupportsPromotionAndCheckmate() throws Exception {
        try(NativePractice engine=new NativePractice(RuntimeEnvironment.getApplication())){
            action(engine,"reset('7k/P7/8/8/8/8/8/7K w - - 0 1')");
            assertTrue(action(engine,"play('a7','a8','q')").getString("fen").startsWith("Q6k/"));
            action(engine,"reset()");action(engine,"play('f2','f3','q')");action(engine,"play('e7','e5','q')");action(engine,"play('g2','g4','q')");
            assertEquals("black-win",action(engine,"play('d8','h4','q')").getString("result"));
        }
    }
}
