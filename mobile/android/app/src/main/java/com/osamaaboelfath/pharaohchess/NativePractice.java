package com.osamaaboelfath.pharaohchess;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import java.io.*;
import java.util.concurrent.*;
import org.json.JSONObject;
import org.mozilla.javascript.Scriptable;

/** Local chess rules run in a Java interpreter. App screens remain native Android views. */
final class NativePractice implements AutoCloseable {
    interface Reply { void complete(JSONObject position,String error); }
    private final ExecutorService executor=Executors.newSingleThreadExecutor();
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final String rules,engine;
    private Scriptable scope;
    private volatile boolean closed;
    NativePractice(Context context) {
        rules=asset(context,"chess-rules.js");engine=asset(context,"practice.js");
    }
    private String asset(Context context,String name){try(InputStream input=context.getAssets().open(name);ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] buffer=new byte[8192];int n;while((n=input.read(buffer))!=-1)out.write(buffer,0,n);return out.toString("UTF-8");}catch(IOException e){throw new IllegalStateException(e);}}
    void run(String script,Reply reply){if(closed)return;executor.submit(()->{
        JSONObject result=null;String failure=null;
        org.mozilla.javascript.Context cx=org.mozilla.javascript.Context.enter();
        try{cx.setOptimizationLevel(-1);cx.setLanguageVersion(org.mozilla.javascript.Context.VERSION_ES6);cx.setClassShutter(name->false);
            if(scope==null){scope=cx.initSafeStandardObjects();cx.evaluateString(scope,rules,"chess-rules",1,null);cx.evaluateString(scope,engine,"practice",1,null);}
            result=new JSONObject(org.mozilla.javascript.Context.toString(cx.evaluateString(scope,script,"action",1,null)));
        }catch(Exception e){failure=e.getMessage();}finally{org.mozilla.javascript.Context.exit();}
        final JSONObject data=result;final String error=failure;handler.post(()->{if(!closed)reply.complete(data,error);});
    });}
    @Override public void close(){closed=true;executor.shutdownNow();}
}
