package com.osamaaboelfath.pharaohchess;

import android.content.Context;
import android.graphics.*;
import android.graphics.drawable.Drawable;

/** The website's approved temple-wall artwork, tiled at the same visual scale. */
final class SiteBackground extends Drawable {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    SiteBackground(Context context) {
        Bitmap bitmap=BitmapFactory.decodeResource(context.getResources(),R.drawable.temple_reliefs);
        BitmapShader shader=new BitmapShader(bitmap,Shader.TileMode.REPEAT,Shader.TileMode.REPEAT);
        Matrix scale=new Matrix();float density=context.getResources().getDisplayMetrics().density;
        scale.setScale(density,density);shader.setLocalMatrix(scale);paint.setShader(shader);paint.setAlpha(62);
    }
    @Override public void draw(Canvas canvas){canvas.drawColor(0xff071c30);canvas.drawRect(getBounds(),paint);}
    @Override public void setAlpha(int alpha){paint.setAlpha(alpha);}
    @Override public void setColorFilter(ColorFilter filter){paint.setColorFilter(filter);}
    @Override public int getOpacity(){return PixelFormat.OPAQUE;}
}
