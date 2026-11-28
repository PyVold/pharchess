package com.osamaaboelfath.pharaohchess;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.view.MotionEvent;
import android.view.View;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/** A native Canvas chessboard. Move legality and clocks remain authoritative on the API. */
final class ChessBoardView extends View {
    interface SquareListener { void select(String square); }
    private SquareListener squareListener;
    void setSquareListener(SquareListener listener){squareListener=listener;}
    interface MoveListener { void move(String from, String to); }
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final Map<Character, Bitmap> sprites = new HashMap<>();
    private final Map<String, Character> pieces = new HashMap<>();
    private final Set<String> targets = new HashSet<>();
    private JSONArray legal = new JSONArray();
    private MoveListener listener;
    private String selected = "", lastFrom = "", lastTo = "", ownColor = "", turn = "w";
    private String touchStart = "", castleRights = "";
    private java.util.List<JSONObject> premoves = java.util.Collections.emptyList();
    private final Map<String, Character> actualPieces = new HashMap<>();
    private Runnable cancelPremoves;
    private boolean flipped, enabledMoves;
    private float startX, startY;
    private int pale = Color.rgb(238, 238, 240), dark = Color.rgb(37, 38, 42);

    ChessBoardView(Context context) {
        super(context);
        setContentDescription("Chess board");
        setFocusable(true);
        setPieceStyle(context.getSharedPreferences("appearance", Context.MODE_PRIVATE).getString("pieceStyle", "sculpted"));
        setPalette(false);
    }

    void setMoveListener(MoveListener value) { listener = value; }
    void setFlipped(boolean value) { flipped = value; invalidate(); }
    boolean isFlipped() { return flipped; }
    void setPieceStyle(String style) {
        sprites.clear();
        for(char symbol : "KQRBNPkqrbnp".toCharArray()){
            String suffix=(Character.isUpperCase(symbol)?"w_":"b_")+Character.toLowerCase(symbol);
            int id=getResources().getIdentifier(style+"_"+suffix,"drawable",getContext().getPackageName());
            if(id==0)id=getResources().getIdentifier("piece_"+suffix,"drawable",getContext().getPackageName());
            if(id!=0)sprites.put(symbol,BitmapFactory.decodeResource(getResources(),id));
        }
        invalidate();
    }
    void setPalette(boolean legacyBlue) {
        String theme=getContext().getSharedPreferences("appearance",Context.MODE_PRIVATE).getString("boardTheme",legacyBlue?"blue":"onyx");
        int[][] palettes={{0xffeeeef0,0xff25262a},{0xffa3ada5,0xff66766b},{0xff91a4a1,0xff486064},{0xffd1ccc4,0xffa86743},{0xffd9e4e6,0xff32537b},{0xffd9bd7f,0xff204369}};
        int index=java.util.Arrays.asList("onyx","limestone","basalt","terracotta","blue","historic").indexOf(theme);if(index<0)index=0;
        pale=palettes[index][0];dark=palettes[index][1];invalidate();
    }

    void setPosition(String fen, String color, JSONArray moves, JSONObject last, boolean interactive) {
        pieces.clear();
        String[] fields = fen.split(" ");
        String[] ranks = fields[0].split("/");
        for (int rank = 0; rank < Math.min(8, ranks.length); rank++) {
            int file = 0;
            for (char symbol : ranks[rank].toCharArray()) {
                if (symbol >= '1' && symbol <= '8') file += symbol - '0';
                else {
                    pieces.put("" + (char) ('a' + file) + (8 - rank), symbol);
                    file++;
                }
            }
        }
        turn = fields.length > 1 ? fields[1] : "w";
        castleRights=fields.length>2?fields[2]:"";
        actualPieces.clear(); actualPieces.putAll(pieces);
        ownColor = color == null ? "" : color;
        legal = moves == null ? new JSONArray() : moves;
        lastFrom = last == null ? "" : last.optString("from");
        lastTo = last == null ? "" : last.optString("to");
        enabledMoves = interactive;
        if (!selected.isEmpty() && !isOwn(selected)) selected = "";
        updateTargets();
        invalidate();
    }

    void setCancelPremoves(Runnable value){cancelPremoves=value;}
    Character plannedPiece(String square){return pieces.get(square);}
    void setPremoves(java.util.List<JSONObject> value) {
        premoves=new java.util.ArrayList<>(value);pieces.clear();pieces.putAll(actualPieces);
        for(JSONObject move:premoves){
            String from=move.optString("from"),to=move.optString("to");Character piece=pieces.remove(from);if(piece==null)break;
            String promotion=move.optString("promotion");pieces.put(to,promotion.isEmpty()?piece:Character.isUpperCase(piece)?Character.toUpperCase(promotion.charAt(0)):promotion.charAt(0));
            if(Character.toLowerCase(piece)=='k'&&Math.abs(from.charAt(0)-to.charAt(0))==2){String rookFrom=(to.charAt(0)=='g'?"h":"a")+from.charAt(1),rookTo=(to.charAt(0)=='g'?"f":"d")+from.charAt(1);Character rook=pieces.remove(rookFrom);if(rook!=null)pieces.put(rookTo,rook);}
        }
        updateTargets();invalidate();
    }
    boolean potentialMove(String from,String to){
        Character piece=pieces.get(from),target=pieces.get(to);if(piece==null||!isOwn(from)||from.equals(to)||target!=null&&isOwn(to)&&Character.toLowerCase(target)=='k')return false;
        int dx=to.charAt(0)-from.charAt(0),dy=to.charAt(1)-from.charAt(1),ax=Math.abs(dx),ay=Math.abs(dy);char type=Character.toLowerCase(piece);int forward=ownColor.equals("w")?1:-1;
        if(type=='p')return ax==1&&dy==forward||dx==0&&!isOwn(to)&&(dy==forward||dy==forward*2&&from.charAt(1)==(ownColor.equals("w")?'2':'7')&&!isOwn(""+from.charAt(0)+(char)(from.charAt(1)+forward)));
        if(type=='n')return ax*ay==2;
        if(type=='k'){
            if(Math.max(ax,ay)==1)return true;
            if(from.equals(ownColor.equals("w")?"e1":"e8")&&dy==0&&(to.charAt(0)=='g'||to.charAt(0)=='c')){
                char right=to.charAt(0)=='g'?'k':'q';if(ownColor.equals("w"))right=Character.toUpperCase(right);
                String rook=(to.charAt(0)=='g'?"h":"a")+from.charAt(1);Character r=pieces.get(rook);
                if(!castleRights.contains(""+right)||r==null||Character.toLowerCase(r)!='r'||!isOwn(rook))return false;
                for(char file:(to.charAt(0)=='g'?"fg":"bcd").toCharArray())if(isOwn(""+file+from.charAt(1)))return false;
                for(JSONObject m:premoves)if(m.optString("from").equals(from)||m.optString("from").equals(rook))return false;
                return true;
            }return false;
        }
        boolean ray=type=='b'&&ax==ay||type=='r'&&(dx==0||dy==0)||type=='q'&&(ax==ay||dx==0||dy==0);
        if(!ray)return false;
        for(int i=1;i<Math.max(ax,ay);i++)if(isOwn(""+(char)(from.charAt(0)+Integer.signum(dx)*i)+(char)(from.charAt(1)+Integer.signum(dy)*i)))return false;
        return true;
    }
    void clearSelection() { selected = ""; targets.clear(); invalidate(); }

    private boolean isOwn(String square) {
        Character symbol = pieces.get(square);
        return symbol != null && !ownColor.isEmpty() && Character.isUpperCase(symbol) == ownColor.equals("w");
    }

    private void updateTargets() {
        targets.clear();
        if (!ownColor.equals(turn)||!premoves.isEmpty()){for(char f='a';f<='h';f++)for(char r='1';r<='8';r++){String to=""+f+r;if(potentialMove(selected,to))targets.add(to);}return;}
        for (int i = 0; i < legal.length(); i++) {
            JSONObject move = legal.optJSONObject(i);
            if (move != null && selected.equals(move.optString("from"))) targets.add(move.optString("to"));
        }
    }

    private String square(int column, int row) {
        int file = flipped ? 7 - column : column, rank = flipped ? row + 1 : 8 - row;
        return "" + (char) ('a' + file) + rank;
    }

    private String squareAt(float x, float y) {
        if (x < 0 || y < 0 || x >= getWidth() || y >= getWidth()) return "";
        return square((int) (x * 8 / getWidth()), (int) (y * 8 / getWidth()));
    }

    @Override protected void onMeasure(int width, int height) {
        int size = MeasureSpec.getSize(width);
        if (MeasureSpec.getMode(height) == MeasureSpec.EXACTLY) size = Math.min(size, MeasureSpec.getSize(height));
        setMeasuredDimension(size, size);
    }

    @Override protected void onDraw(Canvas canvas) {
        float cell = getWidth() / 8f;
        for (int row = 0; row < 8; row++) {
            for (int column = 0; column < 8; column++) {
                String square = square(column, row);
                RectF box = new RectF(column * cell, row * cell, (column + 1) * cell, (row + 1) * cell);
                paint.setColor((row + column) % 2 == 0 ? pale : dark);
                canvas.drawRect(box, paint);
                if (square.equals(lastFrom) || square.equals(lastTo)) {
                    paint.setColor(0x70e7bb53);
                    canvas.drawRect(box, paint);
                }
                if (square.equals(selected) || premoves.stream().anyMatch(m->square.equals(m.optString("from"))||square.equals(m.optString("to")))) {
                    paint.setColor(square.equals(selected) ? 0x997fa558 : 0x995682cf);
                    canvas.drawRect(box, paint);
                }
                Character piece = pieces.get(square);
                if (piece != null) {
                    Bitmap bitmap = sprites.get(piece);
                    if (bitmap != null) {
                        float margin = cell * 0.055f;
                        RectF destination = new RectF(box.left + margin, box.top + margin, box.right - margin, box.bottom - margin);
                        paint.setColor(Color.WHITE);
                        canvas.drawBitmap(bitmap, null, destination, paint);
                    } else {
                        String glyph = "♔♕♖♗♘♙♚♛♜♝♞♟";
                        int index = "KQRBNPkqrbnp".indexOf(piece);
                        paint.setTextSize(cell * .78f);
                        paint.setTextAlign(Paint.Align.CENTER);
                        paint.setColor(Character.isUpperCase(piece) ? Color.WHITE : Color.BLACK);
                        canvas.drawText(glyph.substring(index, index + 1), box.centerX(), box.top + cell * .8f, paint);
                    }
                }
                if (targets.contains(square) && getContext().getSharedPreferences("appearance",Context.MODE_PRIVATE).getBoolean("hints",true)) {
                    paint.setColor(0x9991713b);
                    paint.setStyle(piece == null ? Paint.Style.FILL : Paint.Style.STROKE);
                    paint.setStrokeWidth(cell * .055f);
                    canvas.drawCircle(box.centerX(), box.centerY(), cell * (piece == null ? .12f : .43f), paint);
                    paint.setStyle(Paint.Style.FILL);
                }
                for(int i=0;i<premoves.size();i++)if(square.equals(premoves.get(i).optString("to"))){
                    float x=box.right-cell*.18f,y=box.top+cell*.18f;paint.setColor(0xff302647);canvas.drawCircle(x,y,cell*.15f,paint);
                    paint.setTextSize(cell*.22f);paint.setTextAlign(Paint.Align.CENTER);paint.setColor(Color.WHITE);canvas.drawText(String.valueOf(i+1),x,y+cell*.075f,paint);
                }
                paint.setTextSize(cell * .16f);
                paint.setColor((row + column) % 2 == 0 ? dark : pale);
                paint.setTextAlign(Paint.Align.LEFT);
                if (getContext().getSharedPreferences("appearance",Context.MODE_PRIVATE).getBoolean("coordinates",true) && column == 0) canvas.drawText(square.substring(1), box.left + 3, box.top + cell * .18f, paint);
                if (getContext().getSharedPreferences("appearance",Context.MODE_PRIVATE).getBoolean("coordinates",true) && row == 7) canvas.drawText(square.substring(0, 1), box.right - cell * .17f, box.bottom - 3, paint);
            }
        }
        paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(5 * getResources().getDisplayMetrics().density);paint.setColor(0xffd0a05a);
        canvas.drawRect(0,0,getWidth(),getHeight(),paint);paint.setStyle(Paint.Style.FILL);
    }

    private void tap(String square) {
        if (!enabledMoves || square.isEmpty()) return;
        if (!selected.isEmpty() && !square.equals(selected) && (!isOwn(square) || targets.contains(square) || !ownColor.equals(turn))) {
            if (targets.contains(square)) {
                String from = selected;
                clearSelection();
                if (listener != null) listener.move(from, square);
                return;
            }
        }
        if(!isOwn(square)&&cancelPremoves!=null)cancelPremoves.run();
        selected = isOwn(square) && !square.equals(selected) ? square : "";
        updateTargets();
        invalidate();
    }

    @Override public boolean onTouchEvent(MotionEvent event) {
        if (!enabledMoves && squareListener==null) return false;
        if (event.getAction() == MotionEvent.ACTION_DOWN) {
            startX = event.getX(); startY = event.getY();
            touchStart = squareAt(startX, startY);
            getParent().requestDisallowInterceptTouchEvent(true);
            return true;
        }
        if (event.getAction() == MotionEvent.ACTION_UP) {
            String target = squareAt(event.getX(), event.getY());
            boolean dragged = Math.hypot(event.getX() - startX, event.getY() - startY) > getWidth() / 24f;
            if (dragged && isOwn(touchStart)) { selected = touchStart; updateTargets(); }
            if(squareListener!=null)squareListener.select(target);else tap(target);
            performClick();
            getParent().requestDisallowInterceptTouchEvent(false);
            return true;
        }
        if (event.getAction() == MotionEvent.ACTION_CANCEL) getParent().requestDisallowInterceptTouchEvent(false);
        return true;
    }

    @Override public boolean performClick() { super.performClick(); return true; }
}
