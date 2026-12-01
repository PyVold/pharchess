package com.osamaaboelfath.pharaohchess;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.ArrayAdapter;
import android.widget.TextView;
import android.widget.Toast;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Android screens, drawing and networking. No WebView or browser is used for app content. */
public class MainActivity extends Activity {
    private static final int BACKGROUND = 0xff071c30, PANEL = 0xff0d2a3e, GOLD = 0xffdfb267;
    private static final int TEXT = 0xffe5ebe8, MUTED = 0xffb8c5c0;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private NativeApi api;
    private SharedPreferences preferences;
    private LinearLayout root, content, navigation;
    private ScrollView pageScroll;
    private android.widget.Chronometer searchCounter;
    private boolean flexible = true;
    private long searchGeneration;
    private AlertDialog offerDialog;
    private String offerId="";
    private TextView status, whiteClock, blackClock, whiteName, blackName, moveList;
    private ChessBoardView board;
    private JSONObject account, game;
    private Button roomEntry;
    private boolean roomLocked;
    private String section = "home", room = "", seat = "", seatToken = "", error = "";
    private final java.util.List<JSONObject> premoves = new java.util.ArrayList<>();
    private boolean searching, pollBusy, actionBusy, destroyed, resultShown;
    private int searchSeconds = 300, viewGeneration, round, sessionGeneration;
    private long searchStarted, receivedAt, heartbeatAt;
    private JSONObject replay;
    private int replayPly;

    protected NativeApi createApi() { return new NativeApi(this); }

    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        preferences = getSharedPreferences("appearance", MODE_PRIVATE);
        searchSeconds = preferences.getInt("searchSeconds", 300);
        api = createApi();
        getWindow().setStatusBarColor(BACKGROUND);
        getWindow().setNavigationBarColor(BACKGROUND);
        getWindow().getDecorView().setSystemUiVisibility(0);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackground(new SiteBackground(this));
        root.setFitsSystemWindows(true);
        setContentView(root);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            root.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::back);
        render("home");
        loadSession();
        handleIntent(getIntent());
        handler.removeCallbacks(tick); handler.post(tick);
    }

    @Override protected void onNewIntent(Intent intent) { super.onNewIntent(intent); setIntent(intent); handleIntent(intent); }
    @Override protected void onResume() {
        super.onResume();
        handler.removeCallbacks(tick); handler.post(tick);
        if (api != null && !room.isEmpty()) refreshGame();
    }
    @Override protected void onPause() { handler.removeCallbacks(tick); super.onPause(); }
    @Override protected void onDestroy() {
        destroyed = true;
        if(practiceEngine!=null)practiceEngine.close();
        handler.removeCallbacksAndMessages(null);
        if (api != null) {
            if (searching) api.post("/api/matchmaking", NativeApi.json("action", "cancel"), (data, failure) -> {});
            api.close();
        }
        super.onDestroy();
    }
    @Override public void onBackPressed() { back(); }

    private void back() {
        if (!section.equals("home")) { render("home"); return; }
        if (activeMatch()) {
            new AlertDialog.Builder(this).setTitle(tr("تخرج من التطبيق؟", "Leave the app?", "Quitter l’application ?"))
                .setMessage(tr("مغادرة المباراة ممكن تتحسب انسحاب بعد مهلة الاتصال.", "Leaving may forfeit your match after the connection grace period.", "Quitter peut entraîner un abandon après le délai de connexion."))
                .setNegativeButton(tr("كمّل اللعب", "Keep playing", "Continuer"), (dialog, which) -> renderMatch())
                .setPositiveButton(tr("خروج", "Exit", "Quitter"), (dialog, which) -> finish()).show();
        } else finish();
    }

    private void handleIntent(Intent intent) {
        Uri uri = intent == null ? null : intent.getData();
        if (uri == null) return;
        if ("pharaohchess".equals(uri.getScheme()) && "auth".equals(uri.getHost())) {
            String state = uri.getQueryParameter("state"), code = uri.getQueryParameter("code");
            String verifier = state == null ? "" : api.loginVerifier(state);
            if (verifier.isEmpty() || code == null || !code.matches("[a-f0-9]{64}")) {
                message(tr("افتح تسجيل الدخول من التطبيق تاني.", "Start sign-in from the app again.", "Relancez la connexion depuis l’application.")); return;
            }
            api.post("/api/native-session", NativeApi.json("code", code, "verifier", verifier), (data, failure) -> {
                if (failure != null) { message(failure); return; }
                try { api.saveSession(data.getString("token")); loadSession(); }
                catch (Exception exception) { message(tr("تعذر حفظ تسجيل الدخول", "Unable to save sign-in", "Connexion impossible à enregistrer")); }
            });
            return;
        }
        Uri canonical = Uri.parse(LaunchUrl.resolve(uri.toString()));
        String section = canonical.getQueryParameter("section");
        String classic = canonical.getQueryParameter("classic");
        String share = canonical.getQueryParameter("share");
        if ("classics".equals(section) && classic != null && classic.matches("historic-[0-9]{2}|[a-f0-9]{16}")) {
            openReplay("/api/native-replay?classic=" + classic);
            return;
        }
        if ("shared".equals(section) && share != null && share.matches("[a-f0-9]{32}")) {
            openReplay("/api/native-replay?share=" + share);
            return;
        }
        if (openTeamInvitation(canonical.getQueryParameter("team"))) return;
        String id = canonical.getQueryParameter("room");
        if (id != null && id.matches("[a-f0-9]{12}")) {
            if (activeMatch() && !room.equals(id)) message(tr("كمّل مباراتك الحالية الأول", "Finish your current match first", "Terminez votre partie en cours"));
            else openRoom(id);
        }
    }

    private void loadSession() {
        final int requested = ++sessionGeneration;
        api.get("/api/session", (data, failure) -> {
            if (requested != sessionGeneration) return;
            if (failure != null) { message(failure); return; }
            account = data.optJSONObject("user");
            api.get("/api/benefits",(benefits,issue)->{if(issue!=null||requested!=sessionGeneration)return;benefitView=benefits;JSONArray available=benefits.optJSONArray("available");String chosen=benefits.optString("activeSet",preferences.getString("pieceStyle","sculpted"));if(chosen.isEmpty())chosen=preferences.getString("pieceStyle","sculpted");boolean allowed=false;for(int i=0;available!=null&&i<available.length();i++)if(chosen.equals(available.optString(i)))allowed=true;if(!allowed&&available!=null&&available.length()>0)chosen=available.optString(0);preferences.edit().putString("pieceStyle",chosen).apply();if(board!=null)board.setPieceStyle(chosen);});
            String resumed = data.optString("room", preferences.getString("activeRoom", ""));
            if (room.isEmpty() && !resumed.isEmpty()) room = resumed;
            if (section.equals("home") || section.equals("profile")) render(section);
        });
    }

    private String lang() { return preferences.getString("language", "ar"); }
    private String tr(String ar, String en, String fr) { return lang().equals("en") ? en : lang().equals("fr") ? fr : ar; }
    private int dp(float value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private LinearLayout column() { LinearLayout view = new LinearLayout(this); view.setOrientation(LinearLayout.VERTICAL); return view; }
    private LinearLayout row() { LinearLayout view = new LinearLayout(this); view.setGravity(Gravity.CENTER_VERTICAL); return view; }
    private GradientDrawable background(int color, int radius) { GradientDrawable out = new GradientDrawable(); out.setColor(color); out.setCornerRadius(dp(radius)); return out; }
    private TextView text(String value, int size, int color) {
        TextView view = new TextView(this); view.setText(value); view.setTextAlignment(View.TEXT_ALIGNMENT_VIEW_START); view.setTextColor(color); view.setTextSize(size); view.setFontFeatureSettings("tnum"); view.setPadding(0, dp(4), 0, dp(4)); return view;
    }
    private TextView label(LinearLayout parent, String value, int size, int color) { TextView view = text(value, size, color); parent.addView(view); return view; }
    private Button button(String value, boolean primary, Runnable action) {
        Button button = new Button(this); button.setText(value); button.setAllCaps(false); button.setTextSize(15);
        button.setTextColor(primary ? BACKGROUND : TEXT); button.setBackground(outline(primary ? GOLD : PANEL, primary ? GOLD : 0xff466074, 5));
        LinearLayout.LayoutParams layout = new LinearLayout.LayoutParams(-1, dp(50)); layout.setMargins(0, dp(6), 0, dp(6)); button.setLayoutParams(layout);
        button.setMinHeight(0); button.setMinimumHeight(0); button.setPadding(dp(12), 0, dp(12), 0);
        button.setOnClickListener(view -> action.run()); return button;
    }
    private void addButton(LinearLayout parent, String value, boolean primary, Runnable action) { parent.addView(button(value, primary, action)); }
    private LinearLayout card(LinearLayout parent) {
        LinearLayout card = column(); card.setBackground(outline(PANEL, 0xff395567, 7)); card.setPadding(dp(18), dp(14), dp(18), dp(14));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2); params.setMargins(0, dp(9), 0, dp(9)); parent.addView(card, params); return card;
    }
    private void message(String value) { if (!destroyed) Toast.makeText(this, value, Toast.LENGTH_LONG).show(); }
    private void showFailure(LinearLayout container, String failure, Runnable retry) {
        label(container, failure, 15, 0xfff1ac99);
        addButton(container, tr("إعادة المحاولة", "Try again", "Réessayer"), false, retry);
    }

    private GradientDrawable outline(int color, int border, int radius) {
        GradientDrawable drawable = background(color, radius); drawable.setStroke(dp(1), border); return drawable;
    }
    private ImageView icon(String name, int size) {
        ImageView image = new ImageView(this);
        int id = getResources().getIdentifier("ic_" + name, "drawable", getPackageName());
        if (id != 0) image.setImageResource(id);
        image.setLayoutParams(new LinearLayout.LayoutParams(dp(size), dp(size))); return image;
    }
    private void heading(String ar, String en, String fr) {
        label(content, "PharChess  —", 12, MUTED);
        TextView title = label(content, tr(ar,en,fr), 28, TEXT); title.setPadding(0,dp(10),0,dp(12));
    }
    private void render(String destination) {
        if(section.equals("match")&&!destination.equals("match"))premoves.clear();
        if(practiceEngine!=null&&!destination.equals(section)) {practiceEngine.close();practiceEngine=null;practiceState=null;practiceBoard=null;practiceMoves=null;}
        section = destination; viewGeneration++; if(searchCounter!=null)searchCounter.stop(); root.removeAllViews(); searchCounter = null;
        status = null; whiteClock = blackClock = whiteName = blackName = moveList = null; board = null;
        root.setLayoutDirection(lang().equals("ar") ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);
        LinearLayout top = row(); top.setPadding(dp(14), dp(9), dp(14), dp(9));
        ImageView logo = new ImageView(this); logo.setImageResource(R.drawable.brand_tut);
        top.addView(logo, new LinearLayout.LayoutParams(dp(36),dp(36)));
        LinearLayout branding=column(); branding.setPadding(dp(7),0,dp(7),0);
        label(branding,tr("شطرنج الفراعنة","PharChess","PharChess"),13,GOLD);
        label(branding,"PHARAOH CHESS",8,MUTED);
        top.addView(branding,new LinearLayout.LayoutParams(0,-2,1));
        LinearLayout languages=row(); languages.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        languages.setBackground(outline(0xff102c3c,0xff466074,5));
        String[] codes={"en","fr","ar"},labels={"EN","FR","ع"};
        for(int i=0;i<3;i++) { final String code=codes[i]; TextView item=text(labels[i],12,lang().equals(code)?BACKGROUND:TEXT);
            item.setGravity(Gravity.CENTER); item.setBackground(background(lang().equals(code)?GOLD:Color.TRANSPARENT,4));
            languages.addView(item,new LinearLayout.LayoutParams(dp(30),dp(36)));
            item.setOnClickListener(v->{preferences.edit().putString("language",code).apply();if(section.equals("match"))renderMatch();else if(section.equals("replay"))renderReplay();else render(section);});
        }
        top.addView(languages);
        TextView user=text(account==null?tr("دخول","Sign in","Connexion"):"◎",11,TEXT); user.setGravity(Gravity.CENTER);
        user.setPadding(dp(8),dp(9),dp(8),dp(9)); user.setBackground(outline(0xff213730,0xff53675f,5));
        LinearLayout.LayoutParams userLayout=new LinearLayout.LayoutParams(-2,dp(36));userLayout.setMargins(dp(6),0,0,0);top.addView(user,userLayout);
        user.setOnClickListener(v->{if(account==null)login();else render("profile");}); root.addView(top);
        View divider=new View(this);divider.setBackgroundColor(0xff395567);root.addView(divider,new LinearLayout.LayoutParams(-1,dp(1)));
        content = column(); content.setPadding(dp(14), dp(16), dp(14), dp(16));
        pageScroll = new ScrollView(this); pageScroll.setFillViewport(true); pageScroll.setClipToPadding(false); pageScroll.addView(content);
        root.addView(pageScroll, new LinearLayout.LayoutParams(-1, 0, 1));
        navigation = row(); navigation.setBackgroundColor(0xff08243d); navigation.setPadding(dp(2),dp(3),dp(2),dp(3));
        String[] names={tr("الرئيسية","Home","Accueil"),tr("العب","Play","Jouer"),tr("تدريب","Training","Entraîner"),tr("الأصدقاء","Friends","Amis"),tr("المزيد","More","Plus")};
        String[] routes={"home","play","training","friends","more"},icons={"home","grid","training","users","menu"};
        for(int i=0;i<names.length;i++) {final String route=routes[i]; LinearLayout item=column();item.setGravity(Gravity.CENTER);item.setPadding(0,dp(5),0,dp(3));
            boolean selected=section.equals(route)||(route.equals("play")&&section.equals("matchmaking"));
            if(selected)item.setBackground(outline(0xff183a4b,0xff92784b,5));
            item.addView(icon(icons[i],20));TextView name=text(names[i],10,selected?GOLD:MUTED);name.setGravity(Gravity.CENTER);name.setTextAlignment(View.TEXT_ALIGNMENT_CENTER);item.addView(name);
            item.setContentDescription(names[i]);item.setOnClickListener(v->{if(route.equals("more"))more();else if(route.equals("play")&&activeMatch())renderMatch();else render(route);});
            navigation.addView(item,new LinearLayout.LayoutParams(0,dp(58),1));
        }
        root.addView(navigation);
        switch(destination) {
            case "home":home();break; case "play":playOptions();break; case "matchmaking":play();break;
            case "profile":profile();break;case "live":live();break;case "classics":classics("");break;
            case "tournaments":tournaments();break;case "friends":friends("");break;case "history":history();break;
            case "settings":settings();break;case "lobby":lobby();break;case "ratings":ratings("rapid");break;case "training":practice(false);break;case "custom":practice(true);break;
        }
    }
    private void more() {
        String[] names={tr("مباريات تاريخية","Historical games","Parties historiques"),tr("تشكيلة خاصة","Custom position","Position personnalisée"),tr("شاهد مباشر","Watch live","Direct"),tr("البطولات","Tournaments","Tournois"),tr("مبارياتك","Your matches","Vos parties"),tr("بروفايلي","My profile","Mon profil"),tr("إعدادات اللعب","Game settings","Réglages"),tr("ساحة التحديات","Challenge lobby","Défis"),tr("التصنيف","Leaderboard","Classement")};
        String[] routes={"classics","custom","live","tournaments","history","profile","settings","lobby","ratings"};
        new AlertDialog.Builder(this).setTitle(tr("القائمة","Menu","Menu")).setItems(names,(d,i)->render(routes[i])).show();
    }
    private void feature(LinearLayout parent,String title,String detail,String image,Runnable action) {
        LinearLayout tile=card(parent);tile.setOrientation(LinearLayout.HORIZONTAL);tile.setGravity(Gravity.CENTER_VERTICAL);tile.addView(icon(image,26));
        LinearLayout words=column();words.setPadding(dp(12),dp(3),dp(12),dp(3));
        label(words,title,18,TEXT).setTypeface(null,Typeface.BOLD);label(words,detail,12,MUTED);
        tile.addView(words,new LinearLayout.LayoutParams(0,-2,1));label(tile,"↗",22,GOLD);tile.setOnClickListener(v->action.run());tile.setContentDescription(title);
    }
    private void home() {
        heading("الصفحة الرئيسية","Home","Accueil");
        if (!room.isEmpty()) addButton(content,tr("ارجع لمباراتك","Return to your match","Reprendre votre partie"),true,()->openRoom(room));
        LinearLayout summary=card(content); label(summary,tr("إحصائياتك","Your statistics","Vos statistiques"),18,TEXT).setTypeface(null,Typeface.BOLD);
        if(account==null) {
            label(summary,tr("سجّل دخولك عشان تشوف إحصائياتك وأصدقاءك الأونلاين","Sign in to see your statistics and online friends","Connectez-vous pour voir vos statistiques et amis en ligne"),14,MUTED);
            addButton(summary,tr("سجّل الدخول","Sign in","Se connecter"),true,this::login);
        } else {
            label(summary,account.optString("displayName"),16,GOLD);int generation=viewGeneration;
            api.get("/api/account?dashboard=1",(data,failure)->{if(generation!=viewGeneration||failure!=null)return;
                JSONArray ratings=data.optJSONArray("ratings");LinearLayout ratingsRow=row();summary.addView(ratingsRow);
                for(String category:new String[]{"rapid","blitz","bullet"}) {int rating=0;
                    for(int i=0;ratings!=null&&i<ratings.length();i++)if(category.equals(ratings.optJSONObject(i).optString("category")))rating=ratings.optJSONObject(i).optInt("rating");
                    TextView item=text(category.toUpperCase(Locale.ROOT)+"\n"+(rating==0?"—":rating),16,TEXT);item.setGravity(Gravity.CENTER);ratingsRow.addView(item,new LinearLayout.LayoutParams(0,dp(70),1));}
                JSONObject counts=data.optJSONObject("stats");if(counts!=null)label(summary,tr("فوز / تعادل / خسارة","Wins / draws / losses","Victoires / nulles / défaites")+"  "+counts.optInt("wins")+" / "+counts.optInt("draws")+" / "+counts.optInt("losses"),14,MUTED);
            });
            addButton(summary,tr("الأصدقاء","Friends","Amis"),false,()->render("friends"));
        }
        quickPlay(content);
        feature(content,tr("Custom · تشكيلة خاصة","Custom position","Position personnalisée"),tr("رتّب القطع واختار مين يبدأ","Arrange pieces and choose who starts","Placez les pièces et choisissez qui commence"),"training",()->render("custom"));
        feature(content,tr("تدريب مع الكمبيوتر","Train with the computer","Entraînement avec l’ordinateur"),tr("طوّر لعبك نقلة بنقلة","Improve your game move by move","Progressez coup par coup"),"training",()->render("training"));
        LinearLayout news=card(content);label(news,tr("أخبار PharChess","PharChess news","Actualités PharChess"),18,TEXT);loadNews(news);
        feature(content,tr("البطولات","Tournaments","Tournois"),tr("كل البطولات","All tournaments","Tous les tournois"),"trophy",()->render("tournaments"));
    }
    private void loadNews(LinearLayout parent) {
        final int generation=viewGeneration;
        api.get("/api/platform",(data,failure)->{if(generation!=viewGeneration)return;
            String news=failure==null?data.optString("newsText"):"";
            label(parent,news.isEmpty()?tr("مفيش أخبار جديدة دلوقتي","No news right now","Aucune actualité pour le moment"):news,14,MUTED);
        });
    }
    private void playOptions() {
        heading("اختار طريقة اللعب","Choose how to play","Choisissez votre mode de jeu");
        label(content,tr("دور على منافس بوقتك المفضل، أو العب مع صاحبك","Find an opponent at your preferred time, or play a friend","Trouvez un adversaire ou jouez avec un ami"),14,MUTED);
        feature(content,tr("ابحث عن ماتش","Find a match","Trouver une partie"),tr("اختار الوقت، ونلاقي لك منافس","Choose your time and find an opponent","Choisissez une cadence et un adversaire"),"search",()->render("matchmaking"));
        feature(content,tr("العب مع صديق","Play a friend","Jouer avec un ami"),tr("اختار صديق وابعت له تحدّي","Choose a friend and send a challenge","Choisissez un ami et lancez un défi"),"users",()->render("friends"));
        feature(content,tr("افتح غرفة","Create a room","Créer un salon"),tr("اختار اللون والوقت وشارك رابط الغرفة","Choose color, time and share the room","Choisissez la couleur, la cadence et partagez"),"door",this::createRoom);
        feature(content,tr("البطولات","Tournaments","Tournois"),tr("شوف البطولات المفتوحة وانضمّ","Browse and join open tournaments","Rejoignez un tournoi ouvert"),"trophy",()->render("tournaments"));
        addButton(content,tr("ادخل بكود غرفة","Join a room","Rejoindre un salon"),false,this::joinRoomDialog);
    }
    private void play() {heading("ابحث عن ماتش","Find a match","Trouver une partie");quickPlay(content);}
    private void quickPlay(LinearLayout parent) {
        LinearLayout quick=card(parent);quick.setBackground(outline(0xff112f3e,0xffb9995d,6));
        label(quick,"QUICK PLAY  —",11,MUTED);label(quick,tr("العب دلوقتي","Play now","Jouer maintenant"),22,TEXT).setTypeface(null,Typeface.BOLD);
        label(quick,account==null?tr("العب كزائر في مباراة ودية.","Play a casual game as a guest.","Jouez une partie amicale en tant qu’invité."):tr("اختار وقتك ونلاقي لك منافس","Choose your time and find an opponent","Choisissez une cadence et un adversaire"),14,MUTED);
        LinearLayout controls=row();quick.addView(controls);int[] times={60,120,180,300,600,900,1800};
        Spinner selector=new Spinner(this);String[] options=new String[times.length];int selected=0;
        for(int i=0;i<times.length;i++){options[i]=times[i]/60+" min";if(times[i]==searchSeconds)selected=i;}
        ArrayAdapter<String> adapter=new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,options);selector.setAdapter(adapter);selector.setSelection(selected);selector.setEnabled(!searching);selector.setBackground(outline(PANEL,0xff64766f,5));
        controls.addView(selector,new LinearLayout.LayoutParams(dp(106),dp(50)));
        selector.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener(){public void onNothingSelected(android.widget.AdapterView<?> p){}public void onItemSelected(android.widget.AdapterView<?> p,View v,int index,long id){if(!searching){searchSeconds=times[index];preferences.edit().putInt("searchSeconds",searchSeconds).apply();}}});
        Button search=button(searching?tr("إلغاء البحث","Cancel search","Annuler la recherche"):tr("ابحث عن لاعب","Find an opponent","Trouver un adversaire"),!searching,()->{if(searching)cancelSearch();else startSearch();});
        LinearLayout.LayoutParams layout=new LinearLayout.LayoutParams(0,dp(50),1);layout.setMargins(dp(9),dp(8),0,dp(8));controls.addView(search,layout);
        android.widget.CheckBox offer=new android.widget.CheckBox(this);offer.setText(tr("اقبل اقتراحات بأوقات مختلفة","Accept other time suggestions","Accepter d’autres cadences"));offer.setTextColor(MUTED);offer.setTextSize(12);offer.setChecked(flexible);offer.setEnabled(!searching);offer.setButtonTintList(android.content.res.ColorStateList.valueOf(GOLD));offer.setOnCheckedChangeListener((v,checked)->flexible=checked);quick.addView(offer);
        if(searching){searchCounter=new android.widget.Chronometer(this);searchCounter.setTextColor(GOLD);searchCounter.setTextSize(20);searchCounter.setPadding(0,dp(6),0,dp(6));quick.addView(searchCounter);searchCounter.setTypeface(Typeface.MONOSPACE);searchCounter.setTextAlignment(View.TEXT_ALIGNMENT_VIEW_START);searchCounter.setBase(searchStarted);searchCounter.setOnChronometerTickListener(v->updateSearchStatus());searchCounter.start();updateSearchStatus();}
        label(quick,tr("لو مفيش خصم بشري مناسب، هتلعب مع بوت متاح من PharChess بعد ١٥ ثانية.","If no human opponent is available, a PharChess bot can join after 15 seconds.","Sans adversaire humain, un bot PharChess peut rejoindre après 15 secondes."),12,MUTED);
    }

    private void startSearch() {
        if (searching) return;
        if (activeMatch()) { renderMatch(); return; }
        searching = true; searchGeneration++; searchStarted = SystemClock.elapsedRealtime(); render(section.equals("home") ? "home" : "matchmaking");
        final long generation=searchGeneration;
        api.post("/api/matchmaking", NativeApi.json("action", "start", "seconds", searchSeconds, "increment", 0, "flexible", flexible), (data,failure)->{if(searching&&generation==searchGeneration)searchReply(data,failure);});
    }

    private void searchReply(JSONObject data, String failure) {
        if (failure != null) { searching = false; message(failure); if (section.equals("matchmaking") || section.equals("home")) render(section); return; }
        JSONObject offer=data.optJSONObject("offer");
        if(offer==null){if(offerDialog!=null)offerDialog.dismiss();offerId="";}
        else if(!offer.optString("id").equals(offerId)){
            offerId=offer.optString("id");final String id=offerId;
            offerDialog=new AlertDialog.Builder(this).setTitle(tr("منافس متاح بوقت مختلف","Opponent available at a different time","Adversaire disponible à une autre cadence"))
                .setMessage(offer.optInt("seconds")/60+" min\n"+tr("تبدأ المباراة لما توافقوا أنتم الاتنين.","The match starts when you both accept.","La partie commence après votre accord à tous les deux."))
                .setPositiveButton(tr("موافق","Accept","Accepter"),(d,i)->answerOffer(id,true))
                .setNegativeButton(tr("رفض الاقتراح","Decline","Refuser"),(d,i)->answerOffer(id,false)).create();
            offerDialog.setOnCancelListener(d->answerOffer(id,false));offerDialog.show();
        }
        String matched = NativeApi.matchedRoom(data);
        if (!matched.isEmpty()) {
            searching = false;
            api.post("/api/matchmaking", NativeApi.json("action", "ack", "room", matched), (reply, issue) -> {});
            openRoom(matched); return;
        }
        if (data.optBoolean("expired")) { searching = false; searchGeneration++; if (section.equals("matchmaking") || section.equals("home")) render(section); return; }
        final long requestGeneration = searchGeneration;
        if (searching) handler.postDelayed(() -> {
            if (searching && requestGeneration == searchGeneration) api.post("/api/matchmaking", NativeApi.json("action", "poll"), (reply,issue)->{if(searching&&requestGeneration==searchGeneration)searchReply(reply,issue);});
        }, 2500);
    }

    private void answerOffer(String id,boolean accept) {
        if(!searching)return;long generation=++searchGeneration;
        api.post("/api/matchmaking",NativeApi.json("action","offer-answer","offer",id,"accept",accept),(data,failure)->{if(searching&&generation==searchGeneration)searchReply(data,failure);});
    }
    private void cancelSearch() {
        api.post("/api/matchmaking", NativeApi.json("action", "cancel"), (data, failure) -> {
            if (failure != null) { message(failure); return; }
            if (!NativeApi.matchedRoom(data).isEmpty()) { searchReply(data, null); return; }
            searching = false; searchGeneration++; if (section.equals("matchmaking") || section.equals("home")) render(section);
        });
    }
    private void updateSearchStatus() {
        if (searchCounter != null && searching) {
            long seconds = Math.max(0, (SystemClock.elapsedRealtime() - searchStarted) / 1000);
            searchCounter.setText(tr("بندور على منافس… ", "Finding an opponent… ", "Recherche d’un adversaire… ") + String.format(Locale.ROOT, "%02d:%02d", seconds / 60, seconds % 60));
        }
    }

    private void login() {
        if (activeMatch()) { message(tr("كمّل مباراتك الحالية الأول", "Finish your match first", "Terminez votre partie")); return; }
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(api.beginLogin()))); }
        catch (ActivityNotFoundException exception) { message(tr("ثبّت متصفح عشان تكمل تسجيل Google أو ChatGPT.", "Install a browser to complete Google or ChatGPT sign-in.", "Installez un navigateur pour vous connecter avec Google ou ChatGPT.")); }
        catch (Exception exception) { message(tr("تعذر بدء تسجيل الدخول", "Unable to start sign-in", "Impossible de démarrer la connexion")); }
    }

    private void profile() {
        label(content, tr("حساب اللاعب", "Your profile", "Votre profil"), 26, TEXT);
        if (account == null) { label(content, tr("سجّل لحفظ تقييمك ومبارياتك ودخول البطولات.", "Sign in to save your rating and play tournaments.", "Connectez-vous pour enregistrer votre classement et jouer des tournois."), 16, MUTED); addButton(content, tr("سجّل الدخول", "Sign in", "Se connecter"), true, this::login); return; }
        label(content, account.optString("displayName"), 23, GOLD);
        int generation = viewGeneration;
        LinearLayout stats = card(content); label(stats, tr("جاري التحميل…", "Loading…", "Chargement…"), 15, MUTED);
        api.get("/api/account?dashboard=1", (data, failure) -> {
            if (generation != viewGeneration) return;
            stats.removeAllViews();
            if (failure != null) { showFailure(stats, failure, () -> render("profile")); return; }
            JSONObject counts = data.optJSONObject("stats");
            if (counts != null) label(stats, tr("فوز / تعادل / خسارة", "Wins / draws / losses", "Victoires / nulles / défaites") + "\n" + counts.optInt("wins") + " / " + counts.optInt("draws") + " / " + counts.optInt("losses"), 19, TEXT);
            JSONArray ratings = data.optJSONArray("ratings");
            if (ratings != null) for (int i = 0; i < ratings.length(); i++) {
                JSONObject rating = ratings.optJSONObject(i);
                label(stats, rating.optString("category").toUpperCase(Locale.ROOT) + "   " + rating.optInt("rating") + (rating.optBoolean("provisional") ? " ?" : ""), 20, GOLD);
            }
        });
        addButton(content, tr("تعديل الاسم", "Edit name", "Modifier le nom"), false, () -> inputDialog(tr("اسمك على الرقعة", "Your player name", "Votre nom"), account.optString("displayName"), value -> api.post("/api/account", NativeApi.json("displayName", value), (data, failure) -> { if (failure != null) message(failure); else { account = data.optJSONObject("user"); render("profile"); } })));
        addButton(content, tr("مبارياتي", "My matches", "Mes parties"), false, () -> render("history"));
        addButton(content, tr("تسجيل الخروج", "Sign out", "Déconnexion"), false, () -> {
            if (activeMatch()) { message(tr("كمّل مباراتك الحالية الأول", "Finish your match first", "Terminez votre partie")); return; }
            api.post("/api/native-session", NativeApi.json("action", "logout"), (data, failure) -> {
                if (failure != null) { message(failure); return; }
                try { api.clearSession(); account = null; render("home"); } catch (Exception exception) { message("Unable to save session"); }
            });
        });
    }

    interface InputAction { void submit(String value); }
    private void inputDialog(String title, String initial, InputAction action) {
        EditText field = new EditText(this); field.setText(initial); field.setSingleLine(); field.setPadding(dp(20), dp(12), dp(20), dp(12));
        new AlertDialog.Builder(this).setTitle(title).setView(field).setNegativeButton(tr("إلغاء", "Cancel", "Annuler"), null)
            .setPositiveButton(tr("متابعة", "Continue", "Continuer"), (dialog, which) -> action.submit(field.getText().toString().trim())).show();
    }

    private void createRoom() {
        if (account == null) { login(); return; }
        if (activeMatch()) { renderMatch(); return; }
        new AlertDialog.Builder(this).setTitle(tr("اختار اللون", "Choose a color", "Choisissez une couleur"))
            .setItems(new String[]{tr("عشوائي", "Random", "Aléatoire"), tr("أبيض", "White", "Blancs"), tr("أسود", "Black", "Noirs")}, (dialog, which) ->
                api.post("/api/game", NativeApi.json("action", "create", "name", account.optString("displayName"), "seconds", searchSeconds, "increment", 0, "color", new String[]{"random", "w", "b"}[which], "visibility", "private", "presence", true), (data, failure) -> {
                    if (failure != null) { message(failure); return; }
                    seat = data.optString("color"); seatToken = data.optString("token"); room = data.optJSONObject("state").optString("id");
                    applyGame(data.optJSONObject("state")); renderMatch(); shareRoom();
                })).show();
    }
    private void joinRoomDialog() { inputDialog(tr("كود الغرفة أو رابطها", "Room code or link", "Code ou lien du salon"), "", value -> {
        if (openTeamInvitation(value)) return;
        Uri link = Uri.parse(LaunchUrl.resolve(value));
        if (openTeamInvitation(link.getQueryParameter("team"))) return;
        String id = link.getQueryParameter("room");
        if ("/team-room".equals(link.getPath()) && openTeamInvitation(id)) return;
        if (id == null) id = value;
        if (id == null || !id.matches("[a-f0-9]{12}")) { message(tr("كود الغرفة غير صحيح", "Invalid room code", "Code du salon invalide")); return; }
        openRoom(id);
    }); }

    private boolean openTeamInvitation(String id) {
        if (id == null || !id.matches("[a-f0-9]{32}")) return false;
        if (activeMatch() && !room.equals(id)) {
            message(tr("كمّل مباراتك الحالية الأول", "Finish your current match first", "Terminez votre partie en cours"));
        } else {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(NativeApi.ORIGIN + "/team-room?room=" + id)));
        }
        return true;
    }

    private void live() {
        label(content, tr("مباريات مباشرة", "Live matches", "Parties en direct"), 26, TEXT);
        int generation = viewGeneration;
        api.get("/api/live", (data, failure) -> {
            if (generation != viewGeneration) return;
            if (failure != null) { showFailure(content, failure, () -> render("live")); return; }
            JSONArray matches = data.optJSONArray("matches");
            if (matches == null || matches.length() == 0) label(content, tr("مفيش مباريات مباشرة حاليا", "No live matches right now", "Aucune partie en direct"), 16, MUTED);
            if (matches != null) for (int i = 0; i < matches.length(); i++) {
                JSONObject match = matches.optJSONObject(i), names = match.optJSONObject("names");
                LinearLayout item = card(content);
                label(item, names.optString("w") + "\n" + names.optString("b"), 18, TEXT);
                label(item, match.optInt("seconds") / 60 + " min · " + (match.optBoolean("rated") ? "Rated" : "Casual"), 13, MUTED);
                addButton(item, tr("شاهد المباراة", "Watch game", "Regarder"), false, () -> openRoom(match.optString("id")));
            }
        });
    }

    private void lobby() {
        heading("ساحة التحديات","Challenge lobby","Défis");final int generation=viewGeneration;
        api.get("/api/lobby",(data,failure)->{if(generation!=viewGeneration)return;if(failure!=null){showFailure(content,failure,()->render("lobby"));return;}
            JSONArray list=data.optJSONArray("challenges");if(list==null||list.length()==0)label(content,tr("مفيش تحديات متاحة دلوقتي","No open challenges right now","Aucun défi pour le moment"),15,MUTED);
            for(int i=0;list!=null&&i<list.length();i++){JSONObject challenge=list.optJSONObject(i);LinearLayout tile=card(content);label(tile,challenge.optString("name"),18,TEXT);label(tile,challenge.optInt("seconds")/60+" min",14,GOLD);addButton(tile,tr("انضم للمباراة","Join game","Rejoindre"),true,()->openRoom(challenge.optString("id")));}
        });
    }
    private void ratings(String category) {
        heading("ترتيب اللاعبين","Leaderboard","Classement");LinearLayout tabs=row();content.addView(tabs);
        for(String key:new String[]{"rapid","blitz","bullet"}){Button option=button(key.toUpperCase(Locale.ROOT),key.equals(category),()->{render("ratings-category");ratings(key);});tabs.addView(option,new LinearLayout.LayoutParams(0,dp(46),1));}
        final int generation=viewGeneration;api.get("/api/ratings?category="+category,(data,failure)->{if(generation!=viewGeneration)return;if(failure!=null){showFailure(content,failure,()->render("ratings"));return;}
            JSONArray list=data.optJSONArray("players");if(list==null||list.length()==0)label(content,tr("مفيش تقييمات لسه","No ratings yet","Aucun classement"),15,MUTED);
            for(int i=0;list!=null&&i<list.length();i++){JSONObject player=list.optJSONObject(i);LinearLayout tile=card(content);label(tile,player.optInt("rank")+". "+player.optString("name"),17,TEXT);label(tile,"Elo  "+player.optInt("rating")+(player.optInt("games")<10?" ?":""),19,GOLD);label(tile,tr("المباريات","Games","Parties")+": "+player.optInt("games"),12,MUTED);}
        });
    }
    private void history() {
        label(content, tr("مبارياتي", "My matches", "Mes parties"), 26, TEXT);
        if (account == null) { addButton(content, tr("سجّل الدخول", "Sign in", "Se connecter"), true, this::login); return; }
        int generation = viewGeneration;
        api.get("/api/account", (data, failure) -> {
            if (generation != viewGeneration) return;
            if (failure != null) { showFailure(content, failure, () -> render("history")); return; }
            JSONArray matches = data.optJSONArray("matches");
            if (matches == null || matches.length() == 0) label(content, tr("لسه مفيش مباريات", "No matches yet", "Aucune partie"), 16, MUTED);
            if (matches != null) for (int i = 0; i < matches.length(); i++) {
                JSONObject match = matches.optJSONObject(i); LinearLayout item = card(content);
                label(item, match.optString("white") + "\n" + match.optString("black"), 18, TEXT);
                boolean finished = !match.isNull("result") && !match.optString("result").isEmpty();
                String change = match.isNull("ratingChange") ? "" : "  " + (match.optInt("ratingChange") >= 0 ? "+" : "") + match.optInt("ratingChange");
                label(item, finished ? resultText(match.optString("result")) + change : tr("المباراة شغالة", "In progress", "En cours"), 14, GOLD);
                addButton(item, finished ? tr("راجع المباراة", "Review game", "Revoir") : tr("ارجع للمباراة", "Resume", "Reprendre"), false,
                    () -> { if (finished) openReplay("/api/native-replay?room=" + match.optString("id") + "&round=" + match.optInt("round", 1)); else openRoom(match.optString("id")); });
            }
        });
    }

    private void classics(String query) {
        label(content, tr("المباريات التاريخية", "Historical games", "Parties historiques"), 26, TEXT);
        addButton(content, tr("ابحث باسم لاعب", "Search for a player", "Rechercher un joueur"), false, () -> inputDialog(tr("اسم اللاعب", "Player name", "Nom du joueur"), query, value -> { render("classics"); classicsFilter = value.toLowerCase(Locale.ROOT); }));
        int generation = viewGeneration;
        api.get("/api/historic-games", (data, failure) -> {
            if (generation != viewGeneration) return;
            if (failure != null) { showFailure(content, failure, () -> render("classics")); return; }
            JSONArray games = data.optJSONArray("games");
            int shown = 0;
            if (games != null) for (int i = games.length() - 1; i >= 0 && shown < 40; i--) {
                JSONObject classic = games.optJSONObject(i);
                if (!classic.toString().toLowerCase(Locale.ROOT).contains(classicsFilter)) continue;
                JSONObject titles = classic.optJSONObject("title"), descriptions = classic.optJSONObject("description");
                LinearLayout item = card(content);
                label(item, titles.optString(lang(), titles.optString("en")), 20, GOLD);
                label(item, descriptions.optString(lang(), descriptions.optString("en")), 14, MUTED);
                addButton(item, tr("شاهد نقلة بنقلة", "Replay move by move", "Rejouer coup par coup"), false, () -> openReplay("/api/native-replay?classic=" + classic.optString("id")));
                shown++;
            }
        });
    }
    private String classicsFilter = "";

    private void openReplay(String endpoint) {
        if (activeMatch()) { message(tr("كمّل مباراتك الحالية الأول", "Finish your match first", "Terminez votre partie")); return; }
        api.get(endpoint, (data, failure) -> { if (failure != null) message(failure); else { replay = data; replayPly = 0; renderReplay(); } });
    }
    private void renderReplay() {
        render("replay");
        label(content, replay.optString("title"), 21, GOLD);
        ChessBoardView replayBoard = new ChessBoardView(this); content.addView(replayBoard, new LinearLayout.LayoutParams(-1, -2));
        JSONArray positions = replay.optJSONArray("positions"), moves = replay.optJSONArray("moves");
        replayBoard.setPosition(positions.optString(replayPly), "", null, null, false);
        label(content, replayPly == 0 ? tr("وضع البداية", "Starting position", "Position initiale") : ((replayPly + 1) / 2) + ". " + moves.optString(replayPly - 1), 20, TEXT);
        LinearLayout controls = row(); content.addView(controls);
        String[] symbols = {"|‹", "‹", "›", "›|"}; int[] next = {0, Math.max(0, replayPly - 1), Math.min(positions.length() - 1, replayPly + 1), positions.length() - 1};
        for (int i = 0; i < 4; i++) { final int ply = next[i]; Button button = button(symbols[i], false, () -> { replayPly = ply; renderReplay(); }); controls.addView(button, new LinearLayout.LayoutParams(0, dp(50), 1)); }
        addButton(content, tr("مشاركة PGN", "Share PGN", "Partager le PGN"), false, () -> shareText(replay.optString("pgn")));
    }

    private void tournaments() {
        label(content, tr("البطولات", "Tournaments", "Tournois"), 26, TEXT);
        int generation = viewGeneration;
        api.get("/api/tournaments", (data, failure) -> {
            if (generation != viewGeneration) return;
            if (failure != null) { showFailure(content, failure, () -> render("tournaments")); return; }
            JSONArray events = data.optJSONArray("tournaments");
            if (events == null || events.length() == 0) label(content, tr("مفيش بطولات متاحة حاليا", "No tournaments available", "Aucun tournoi disponible"), 16, MUTED);
            if (events != null) for (int i = 0; i < events.length(); i++) {
                JSONObject event = events.optJSONObject(i); LinearLayout item = card(content);
                label(item, event.optString("title"), 21, GOLD);
                label(item, event.optString("description"), 14, MUTED);
                label(item, event.optString("status") + " · " + event.optInt("count") + tr(" لاعب", " players", " joueurs"), 14, TEXT);
                if (!event.optString("myRoom").isEmpty() && !event.isNull("myRoom")) addButton(item, tr("افتح مباراة البطولة", "Open your tournament match", "Ouvrir votre partie"), true, () -> openRoom(event.optString("myRoom")));
                else if (event.optString("status").equals("open")) addButton(item, event.optBoolean("mine") ? tr("تأكيد الحضور", "Check in", "Confirmer la présence") : tr("انضم للبطولة", "Join tournament", "Rejoindre le tournoi"), false, () -> {
                    if (account == null) { login(); return; }
                    api.post("/api/tournaments", NativeApi.json("action", event.optBoolean("mine") ? "checkin" : "join", "id", event.optString("id")), (reply, issue) -> { if (issue != null) message(issue); else render("tournaments"); });
                });
            }
        });
    }

    private void friends(String query) {
        label(content, tr("الأصدقاء", "Friends", "Amis"), 26, TEXT);
        if (account == null) { addButton(content, tr("سجّل الدخول", "Sign in", "Se connecter"), true, this::login); return; }
        addButton(content, tr("ابحث باسم أو كود لاعب", "Search by name or friend code", "Rechercher par nom ou code"), false, () -> inputDialog(tr("ابحث عن لاعب", "Find a player", "Trouver un joueur"), query, value -> { render("friends-search"); friends(value); }));
        int generation = viewGeneration;
        api.get("/api/social" + (query.isEmpty() ? "" : "?q=" + Uri.encode(query)), (data, failure) -> {
            if (generation != viewGeneration) return;
            if (failure != null) { showFailure(content, failure, () -> render("friends")); return; }
            JSONObject self = data.optJSONObject("user");
            if (self != null) label(content, tr("كود الصداقة · ", "Friend code · ", "Code ami · ") + self.optString("friend_code"), 18, GOLD);
            JSONArray invites = data.optJSONArray("invites");
            if (invites != null) for (int i = 0; i < invites.length(); i++) {
                JSONObject invite = invites.optJSONObject(i); addButton(content, invite.optString("name") + " · " + tr("قبول التحدي", "Accept challenge", "Accepter le défi"), true, () -> joinRoom(invite.optString("room_id")));
            }
            JSONArray players = data.optJSONArray(query.isEmpty() ? "friends" : "players");
            if (players != null) for (int i = 0; i < players.length(); i++) {
                JSONObject player = players.optJSONObject(i); LinearLayout item = card(content);
                label(item, player.optString("name"), 20, TEXT);
                label(item, player.optBoolean("online") ? tr("متصل الآن", "Online", "En ligne") : player.optString("friend_code", ""), 13, MUTED);
                String relationship = player.optString("status");
                if (relationship.equals("accepted")) addButton(item, tr("تحدّي", "Challenge", "Défier"), false, () -> challengeFriend(player.optString("public_id")));
                else if (!relationship.equals("pending") || !player.optBoolean("outgoing")) addButton(item, relationship.equals("pending") ? tr("قبول الصداقة", "Accept request", "Accepter") : tr("إضافة صديق", "Add friend", "Ajouter"), false, () ->
                    api.post("/api/social", NativeApi.json("action", relationship.equals("pending") ? "accept" : "request", "target", player.optString("public_id")), (reply, issue) -> { if (issue != null) message(issue); else render("friends"); }));
            }
        });
    }
    private void challengeFriend(String target) {
        if (activeMatch()) { renderMatch(); return; }
        api.post("/api/game", NativeApi.json("action", "create", "name", account.optString("displayName"), "seconds", searchSeconds, "increment", 0, "color", "random", "visibility", "private", "presence", true), (data, failure) -> {
            if (failure != null) { message(failure); return; }
            JSONObject created = data.optJSONObject("state"); seat = data.optString("color"); seatToken = data.optString("token"); room = created.optString("id");
            api.post("/api/social", NativeApi.json("action", "invite", "room", room, "target", target), (reply, issue) -> { if (issue != null) message(issue); });
            applyGame(created); renderMatch();
        });
    }

    private NativePractice practiceEngine;
    private JSONObject practiceState;
    private ChessBoardView practiceBoard;
    private TextView practiceStatus, practiceMoves;
    private boolean editing, customComputer, practiceBusy;
    private String human="w", brush="P", editorTurn="w";
    private int practiceLevel=2;
    private final java.util.Map<String,Character> editorPieces=new java.util.HashMap<>();
    private static final String START_FEN="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

    private void practice(boolean custom) {
        heading(custom?"Custom · تشكيلة خاصة":"تدريب مع الكمبيوتر",custom?"Custom position":"Computer training",custom?"Position personnalisée":"Entraînement avec l’ordinateur");
        if(practiceEngine==null){practiceEngine=new NativePractice(this);practiceState=null;editing=custom;practiceBusy=false;if(custom)editorStart();}
        label(content,custom?tr("جلسة مؤقتة بدون ريتنج أو سجل مباريات.","Temporary session without rating or match history.","Session temporaire sans classement ni historique."):tr("طوّر لعبك نقلة بنقلة","Improve your game move by move","Progressez coup par coup"),13,MUTED);
        practiceStatus=label(content,"",15,GOLD);
        practiceBoard=new ChessBoardView(this);practiceBoard.setFlipped(human.equals("b"));practiceBoard.setPalette(preferences.getBoolean("blueBoard",false));content.addView(practiceBoard,new LinearLayout.LayoutParams(-1,-2));
        practiceBoard.setMoveListener((from,to)->{
            if(practiceBusy||editing||practiceState==null)return;
            JSONArray legal=practiceState.optJSONArray("legal");boolean promotion=false;
            for(int i=0;legal!=null&&i<legal.length();i++){JSONObject m=legal.optJSONObject(i);if(from.equals(m.optString("from"))&&to.equals(m.optString("to"))&&!m.optString("promotion").isEmpty())promotion=true;}
            if(promotion)new AlertDialog.Builder(this).setTitle(tr("ترقية البيدق","Promotion","Promotion")).setItems(new String[]{"♕","♖","♗","♘"},(d,i)->practiceMove(from,to,new String[]{"q","r","b","n"}[i])).show();else practiceMove(from,to,"q");
        });
        if(custom&&editing){
            practiceBoard.setSquareListener(square->{if(brush.isEmpty())editorPieces.remove(square);else {char piece=brush.charAt(0);if(Character.toLowerCase(piece)=='k')editorPieces.values().removeIf(p->p==piece);editorPieces.put(square,piece);}updatePractice();});
            for(String color:new String[]{"w","b"}){LinearLayout palette=row();palette.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);content.addView(palette);
                for(char type:"kqrbnp".toCharArray()){final char piece=color.equals("w")?Character.toUpperCase(type):type;
                    ImageView image=new ImageView(this);image.setImageResource(getResources().getIdentifier("piece_"+color+"_"+type,"drawable",getPackageName()));image.setBackground(outline(PANEL,0xff395567,4));palette.addView(image,new LinearLayout.LayoutParams(0,dp(48),1));image.setContentDescription(String.valueOf(piece));image.setOnClickListener(v->{brush=String.valueOf(piece);practiceStatus.setText(tr("اختار مربع لوضع القطعة","Tap a square to place the piece","Touchez une case pour placer la pièce"));});}
            }
            LinearLayout edit=row();content.addView(edit);
            Button erase=button(tr("مسح قطعة","Erase","Effacer"),false,()->brush="");edit.addView(erase,new LinearLayout.LayoutParams(0,dp(46),1));
            Button clear=button(tr("فضّي الرقعة","Clear board","Vider"),false,()->{editorPieces.clear();updatePractice();});edit.addView(clear,new LinearLayout.LayoutParams(0,dp(46),1));
            addButton(content,tr("وضع البداية","Starting position","Position initiale"),false,()->{editorStart();updatePractice();});
            addButton(content,tr("مين يبدأ؟","Who starts?","Qui commence ?")+"  "+editorTurn,false,()->{editorTurn=editorTurn.equals("w")?"b":"w";render("custom");});
            addButton(content,customComputer?tr("ضد الكمبيوتر","Against computer","Contre l’ordinateur"):tr("العب بالنحيتين","Play both sides","Jouer les deux côtés"),false,()->{customComputer=!customComputer;render("custom");});
            addButton(content,tr("ابدأ من التشكيلة","Start from position","Jouer cette position"),true,()->{
                long wk=editorPieces.values().stream().filter(c->c=='K').count(),bk=editorPieces.values().stream().filter(c->c=='k').count();
                if(wk!=1||bk!=1){message(tr("لازم يكون فيه ملك واحد لكل لون","Each side needs exactly one king","Chaque camp doit avoir exactement un roi"));return;}
                for(java.util.Map.Entry<String,Character> entry:editorPieces.entrySet())if(Character.toLowerCase(entry.getValue())=='p'&&(entry.getKey().endsWith("1")||entry.getKey().endsWith("8"))){message(tr("البيدق مينفعش يكون في أول أو آخر صف","Pawns cannot be on the first or last rank","Les pions ne peuvent pas être sur la première ou dernière rangée"));return;}
                String w="",b="";for(java.util.Map.Entry<String,Character> e:editorPieces.entrySet()){if(e.getValue()=='K')w=e.getKey();if(e.getValue()=='k')b=e.getKey();}
                if(Math.abs(w.charAt(0)-b.charAt(0))<=1&&Math.abs(w.charAt(1)-b.charAt(1))<=1){message(tr("الملكين مينفعش يكونوا جنب بعض","Kings cannot be adjacent","Les rois ne peuvent pas être adjacents"));return;}
                String fen=editorFen();practiceCommand("reset("+JSONObject.quote(fen)+")",true,()->{editing=false;render("custom");computerPractice();});
            });
            updatePractice();
        }else{
            LinearLayout levels=row();content.addView(levels);
            for(int level=1;level<=3;level++){final int chosen=level;Button choice=button(new String[]{tr("مبتدئ","Beginner","Débutant"),tr("متوسط","Medium","Moyen"),tr("أصعب","Harder","Difficile")}[level-1],practiceLevel==level,()->{practiceLevel=chosen;render(section);});levels.addView(choice,new LinearLayout.LayoutParams(0,dp(46),1));}
            addButton(content,tr("تراجع عن النقلة","Undo move","Annuler le coup"),false,()->practiceCommand("undo("+(!custom||customComputer)+","+JSONObject.quote(human)+")",false,null));
            addButton(content,tr("مباراة جديدة","New game","Nouvelle partie"),true,()->new AlertDialog.Builder(this).setTitle(tr("تبدأ من جديد؟","Start again?","Recommencer ?")).setNegativeButton(tr("رجوع","Back","Retour"),null).setPositiveButton(tr("ابدأ","Start","Commencer"),(d,i)->practiceCommand("reset()",true,null)).show());
            addButton(content,tr("بدّل اللون وابدأ من جديد","Switch sides and restart","Changer de côté et recommencer"),false,()->{if(practiceBusy)return;human=human.equals("w")?"b":"w";practiceBoard.setFlipped(human.equals("b"));practiceCommand("reset()",true,null);});
            if(custom)addButton(content,tr("عدّل التشكيلة","Edit position","Modifier la position"),false,()->{if(practiceBusy)return;editorLoad(practiceState.optString("fen"));editing=true;render("custom");});
            practiceMoves=label(content,"",13,MUTED);practiceMoves.setTextDirection(View.TEXT_DIRECTION_LTR);
            if(practiceState==null)practiceCommand("reset()",true,null);else updatePractice();
        }
        addButton(content,tr("اقلب الرقعة","Flip board","Tourner l’échiquier"),false,()->practiceBoard.setFlipped(!practiceBoard.isFlipped()));
    }
    private void editorStart(){editorLoad(START_FEN);editorTurn="w";}
    private void editorLoad(String fen){editorPieces.clear();String[] ranks=fen.split(" ")[0].split("/");for(int r=0;r<8;r++){int file=0;for(char c:ranks[r].toCharArray()){if(Character.isDigit(c))file+=c-'0';else editorPieces.put(""+(char)('a'+file++)+(8-r),c);}}}
    private String editorFen(){StringBuilder fen=new StringBuilder();for(int r=8;r>=1;r--){int empty=0;for(int f=0;f<8;f++){Character p=editorPieces.get(""+(char)('a'+f)+r);if(p==null)empty++;else{if(empty>0)fen.append(empty);empty=0;fen.append(p);}}if(empty>0)fen.append(empty);if(r>1)fen.append('/');}return fen+" "+editorTurn+" - - 0 1";}
    private void practiceMove(String from,String to,String promotion){practiceCommand("play("+JSONObject.quote(from)+","+JSONObject.quote(to)+","+JSONObject.quote(promotion)+")",true,null);}
    private void practiceCommand(String command,boolean reply,Runnable after){
        if(practiceEngine==null||practiceBusy)return;practiceBusy=true;updatePractice();final NativePractice current=practiceEngine;
        current.run(command,(position,failure)->{if(current!=practiceEngine)return;practiceBusy=false;
            if(failure!=null){message(failure);updatePractice();return;}practiceState=position;updatePractice();
            if(after!=null)after.run();else if(reply)computerPractice();
        });
    }
    private void computerPractice(){if(practiceState!=null&&!editing&&practiceState.isNull("result")&&(!section.equals("custom")||customComputer)&&!human.equals(practiceState.optString("turn")))practiceCommand("computer("+practiceLevel+")",false,null);}
    private void updatePractice(){
        if(practiceBoard==null||(!section.equals("training")&&!section.equals("custom")))return;
        if(editing){practiceBoard.setPosition(editorFen(),"",null,null,false);practiceStatus.setText(tr("اختار قطعة واضغط على المربع لوضعها","Choose a piece, then tap a square","Choisissez une pièce puis une case"));return;}
        if(practiceState==null){practiceStatus.setText(tr("جاري التحميل…","Loading…","Chargement…"));return;}
        boolean local=section.equals("custom")&&!customComputer;
        practiceBoard.setPosition(practiceState.optString("fen"),local?practiceState.optString("turn"):human,practiceState.optJSONArray("legal"),practiceState.optJSONObject("last"),!practiceBusy&&practiceState.isNull("result"));
        practiceStatus.setText(!practiceState.isNull("result")?resultText(practiceState.optString("result")):practiceBusy?tr("الكمبيوتر بيفكر…","Computer is thinking…","L’ordinateur réfléchit…"):local?(practiceState.optString("turn").equals("w")?tr("دور الأبيض","White to move","Trait aux blancs"):tr("دور الأسود","Black to move","Trait aux noirs")):tr("دورك تلعب","Your turn","À vous de jouer"));
        if(practiceMoves!=null)practiceMoves.setText(practiceState.optString("pgn"));
    }

    private JSONObject benefitView;
    private void settings() {
        heading("إعدادات اللعب","Game settings","Réglages de jeu");
        label(content,tr("ألوان الرقعة","Board colors","Couleurs de l’échiquier"),18,TEXT);
        String[] keys={"onyx","limestone","basalt","terracotta","blue"};
        String[] names={tr("أبيض وأسود","Black and white","Noir et blanc"),tr("حجر جيري","Limestone","Calcaire"),tr("بازلت","Basalt","Basalte"),tr("فخار","Terracotta","Terre cuite"),tr("أزرق","Blue","Bleu")};
        for(int i=0;i<keys.length;i++){final String key=keys[i];addButton(content,names[i],preferences.getString("boardTheme","onyx").equals(key),()->{preferences.edit().putString("boardTheme",key).apply();render("settings");});}
        label(content,tr("أطقم القطع","Piece sets","Jeux de pièces"),18,TEXT);
        int generation=viewGeneration;LinearLayout sets=card(content);label(sets,tr("جاري التحميل…","Loading…","Chargement…"),14,MUTED);
        api.get("/api/benefits",(data,failure)->{if(generation!=viewGeneration)return;sets.removeAllViews();
            if(failure!=null){showFailure(sets,failure,()->render("settings"));return;}benefitView=data;
            JSONArray available=data.optJSONArray("available");
            String[] styles={"classic","sculpted","engraved","egyptian","ramesside","amarna","theban"};
            String[] labels={tr("قطع كلاسيكية","Classic pieces","Pièces classiques"),tr("مجسّمات فرعونية 3D","3D pharaonic sculptures","Sculptures pharaoniques 3D"),tr("نقوش كلاسيكية","Classic engravings","Gravures classiques"),tr("ملوك مصر","Egyptian royalty","Rois d’Égypte"),tr("رمسيس ونفرتاري","Ramesses and Nefertari","Ramsès et Néfertari"),tr("عصر إخناتون","Amarna court","Cour d’Amarna"),tr("ملوك طيبة","Theban kings","Rois de Thèbes")};
            for(int i=0;i<styles.length;i++){final String style=styles[i];boolean allowed=false;for(int j=0;available!=null&&j<available.length();j++)if(style.equals(available.optString(j)))allowed=true;
                Button choice=button(labels[i]+(allowed?"":"  ·  "+tr("مقفل","Locked","Verrouillé")),preferences.getString("pieceStyle","sculpted").equals(style),()->{
                    if(account==null){preferences.edit().putString("pieceStyle",style).apply();render("settings");return;}
                    api.post("/api/benefits",NativeApi.json("set",style),(reply,issue)->{if(issue!=null)message(issue);else{preferences.edit().putString("pieceStyle",style).apply();render("settings");}});
                });choice.setEnabled(allowed);sets.addView(choice);
            }
        });
        for(String key:new String[]{"coordinates","hints","haptics"}){
            String title=key.equals("coordinates")?tr("إحداثيات الرقعة","Board coordinates","Coordonnées"):key.equals("hints")?tr("النقلات المتاحة","Legal move hints","Coups possibles"):tr("اهتزاز النقلات","Move haptics","Vibrations des coups");
            android.widget.Switch toggle=new android.widget.Switch(this);toggle.setText(title);toggle.setTextColor(TEXT);toggle.setTextSize(15);toggle.setChecked(preferences.getBoolean(key,true));toggle.setPadding(dp(4),dp(12),dp(4),dp(12));toggle.setOnCheckedChangeListener((v,value)->preferences.edit().putBoolean(key,value).apply());content.addView(toggle);
        }
        label(content,"PharChess 2.0.1",12,MUTED);
    }

    private boolean activeMatch() { return game != null && game.optBoolean("joined") && game.isNull("result") && !seat.isEmpty(); }
    private String resultText(String result) {
        if (result.startsWith("white-win")) return tr("فوز الأبيض", "White wins", "Victoire des blancs");
        if (result.startsWith("black-win")) return tr("فوز الأسود", "Black wins", "Victoire des noirs");
        if (result.equals("cancelled")) return tr("المباراة اتلغت", "Game aborted", "Partie annulée");
        return tr("تعادل", "Draw", "Nulle");
    }

    private void openRoom(String id) {
        if (!id.matches("[a-f0-9]{12}")) return;
        if (activeMatch() && !room.equals(id)) { message(tr("كمّل مباراتك الحالية الأول", "Finish your match first", "Terminez votre partie")); return; }
        boolean same = room.equals(id); room = id;
        if (!same) { game = null; seat = ""; seatToken = ""; resultShown = false; round = 0; roomLocked = false; }
        renderMatch();
        api.post("/api/game", NativeApi.json("action", "identify", "room", id), (data, failure) -> {
            if (!id.equals(room)) return;
            if (failure == null) { roomLocked = false; seat = data.optString("color"); applyGame(data.optJSONObject("state")); renderMatch(); }
            else refreshGame();
        });
    }

    private void refreshGame() {
        if (room.isEmpty() || pollBusy) return;
        pollBusy = true; String expected = room;
        api.get("/api/game?room=" + room, (data, failure) -> {
            pollBusy = false;
            if (!room.equals(expected)) return;
            if (failure != null) {
                roomLocked = data != null && data.optBoolean("locked");
                error = failure;
                if (section.equals("match") && status != null) { status.setText(failure); updateRoomEntry(); }
                return;
            }
            roomLocked = false; error = ""; applyGame(data);
        });
    }

    private void applyGame(JSONObject next) {
        if (next == null || !next.optString("id").equals(room)) return;
        if (game != null && next.optInt("version") < game.optInt("version")) return;
        int nextRound = next.optInt("round", 1);
        if (round > 0 && nextRound != round && !seat.isEmpty()) { if ((nextRound - round) % 2 != 0) seat = seat.equals("w") ? "b" : "w"; resultShown = false; premoves.clear(); }
        int previousMoves = game == null || game.optJSONArray("history") == null ? -1 : game.optJSONArray("history").length();
        round = nextRound; game = next; receivedAt = SystemClock.elapsedRealtime();
        if (activeMatch()) preferences.edit().putString("activeRoom", room).apply();
        else if (!game.isNull("result")) preferences.edit().remove("activeRoom").apply();
        if (previousMoves >= 0 && game.optJSONArray("history") != null && game.optJSONArray("history").length() > previousMoves && preferences.getBoolean("haptics", true) && section.equals("match") && board != null) board.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);
        if (!game.isNull("result")) premoves.clear();
        updateMatchViews();
        runPremove();
        if (!game.isNull("result") && !resultShown && !seat.isEmpty() && section.equals("match")) {
            resultShown = true;
            new AlertDialog.Builder(this).setTitle(resultText(game.optString("result")))
                .setMessage(tr("تحب تلعب جولة تانية؟", "Play another round?", "Rejouer une partie ?"))
                .setPositiveButton(tr("ريماتش", "Rematch", "Revanche"), (dialog, which) -> gameAction("rematch", new JSONObject()))
                .setNeutralButton(tr("بحث جديد", "New opponent", "Nouvel adversaire"), (dialog, which) -> { searchSeconds = game.optJSONObject("clock").optInt("initialMs", 300000) / 1000; render("matchmaking"); })
                .setNegativeButton(tr("رجوع للرقعة", "Back to board", "Retour à l’échiquier"), null).show();
        }
    }

    private void renderMatch() {
        render("match"); navigation.setVisibility(View.GONE); content.setBackground(outline(0xff092b48,0xff49677d,4)); content.setPadding(dp(5), dp(6), dp(5), dp(8));
        pageScroll.setFillViewport(true);content.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout opponent = row(); opponent.setPadding(dp(12), 0, dp(12), 0);
        blackName = text("", 16, TEXT);blackName.setSingleLine(true);blackName.setEllipsize(android.text.TextUtils.TruncateAt.END); blackClock = text("", 24, GOLD); blackClock.setTypeface(Typeface.MONOSPACE);
        blackName.setGravity(Gravity.CENTER_VERTICAL);blackClock.setGravity(Gravity.CENTER);blackClock.setPadding(dp(10),dp(5),dp(10),dp(5));blackClock.setBackground(outline(0xff132f43,0xff506174,4));
        opponent.addView(blackName, new LinearLayout.LayoutParams(0, dp(48), 1)); opponent.addView(blackClock); content.addView(opponent);
        board = new ChessBoardView(this); board.setPalette(preferences.getBoolean("blueBoard", false)); board.setFlipped(seat.equals("b"));
        board.setMoveListener((from, to) -> {
            if (game == null || seat.isEmpty() || !game.isNull("result") || actionBusy) return;
            if (!game.optBoolean("joined") || !game.optString("turn").equals(seat)) { queuePremove(from, to); return; }
            sendMove(from, to);
        });
        LinearLayout.LayoutParams boardLayout = new LinearLayout.LayoutParams(-1, -2);
        boardLayout.gravity = Gravity.CENTER_HORIZONTAL;
        content.addView(board, boardLayout);
        pageScroll.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->{
            int size=Math.min(pageScroll.getWidth()-content.getPaddingLeft()-content.getPaddingRight(),Math.max(dp(180),pageScroll.getHeight()-dp(212)));
            if(board!=null&&section.equals("match")&&size>0&&board.getLayoutParams().width!=size){LinearLayout.LayoutParams fit=new LinearLayout.LayoutParams(size,size);fit.gravity=Gravity.CENTER_HORIZONTAL;board.setLayoutParams(fit);}
        });
        LinearLayout own = row(); own.setPadding(dp(12), 0, dp(12), 0);
        whiteName = text("", 16, TEXT);whiteName.setSingleLine(true);whiteName.setEllipsize(android.text.TextUtils.TruncateAt.END); whiteClock = text("", 24, GOLD); whiteClock.setTypeface(Typeface.MONOSPACE);
        whiteName.setGravity(Gravity.CENTER_VERTICAL);whiteClock.setGravity(Gravity.CENTER);whiteClock.setPadding(dp(10),dp(5),dp(10),dp(5));whiteClock.setBackground(outline(0xff132f43,0xff506174,4));
        own.addView(whiteName, new LinearLayout.LayoutParams(0, dp(48), 1)); own.addView(whiteClock); content.addView(own);
        status = label(content, tr("جاري تحميل المباراة…", "Loading match…", "Chargement de la partie…"), 14, MUTED);
        roomEntry = button("", true, () -> { if (roomLocked) unlockRoom(); else joinRoom(room); });
        content.addView(roomEntry);
        updateRoomEntry();
        LinearLayout actions = row(); content.addView(actions);
        Button back = button(tr("الرئيسية", "Home", "Accueil"), false, () -> render("home")); actions.addView(back, new LinearLayout.LayoutParams(0, dp(48), 1));
        Button tools = button(tr("الأدوات", "Tools", "Outils"), false, this::matchTools); actions.addView(tools, new LinearLayout.LayoutParams(0, dp(48), 1));
        Button flip = button(tr("اقلب", "Flip", "Tourner"), false, () -> { board.setFlipped(!board.isFlipped()); updateMatchViews(); }); actions.addView(flip, new LinearLayout.LayoutParams(0, dp(48), 1));
        moveList = label(content, "", 14, MUTED); moveList.setTextDirection(View.TEXT_DIRECTION_LTR);moveList.setSingleLine(true);moveList.setEllipsize(android.text.TextUtils.TruncateAt.END);
        updateMatchViews();
    }

    private void updateRoomEntry() {
        if (roomEntry == null) return;
        boolean joining = game != null && seat.isEmpty() && !game.optBoolean("joined") && game.isNull("result");
        roomEntry.setVisibility(roomLocked || joining ? View.VISIBLE : View.GONE);
        roomEntry.setText(roomLocked ? tr("اكتب كلمة سر الغرفة", "Enter room password", "Saisissez le mot de passe")
            : tr("انضم للمباراة", "Join game", "Rejoindre"));
    }

    private void updateMatchViews() {
        updateRoomEntry();
        if (!section.equals("match") || game == null || board == null) return;
        JSONObject names = game.optJSONObject("names"); if (names == null) return;
        String bottom = board.isFlipped() ? "b" : "w", top = bottom.equals("w") ? "b" : "w";
        whiteName.setText(names.optString(bottom)); blackName.setText(names.optString(top));
        board.setPosition(game.optString("fen"), seat, game.optJSONArray("legal"), game.optJSONObject("last"), !seat.isEmpty() && game.isNull("result") && !actionBusy);
        board.setPremoves(premoves);
        board.setCancelPremoves(() -> { premoves.clear(); updateMatchViews(); });
        String text = game.isNull("result") ? !game.optBoolean("joined") ? tr("مستني الخصم", "Waiting for opponent", "En attente de l’adversaire") : game.optString("turn").equals(seat) ? tr("دورك", "Your turn", "À vous") : seat.isEmpty() ? tr("مشاهدة مباشرة", "Spectating", "Spectateur") : tr("دور الخصم", "Opponent’s turn", "Tour adverse") : resultText(game.optString("result"));
        status.setText(text + " · " + (game.optBoolean("rated") ? tr("مصنفة", "Rated", "Classée") : tr("ودية", "Casual", "Amicale")) + (error.isEmpty() ? "" : "\n" + error));
        JSONArray history = game.optJSONArray("history"); StringBuilder moves = new StringBuilder();
        if (history != null) for (int i = 0; i < history.length(); i++) { if (i % 2 == 0) moves.append(i / 2 + 1).append(". "); moves.append(history.optString(i)).append("  "); }
        moveList.setText(moves.toString()); updateClocks();
    }

    private void updateClocks() {
        if (!section.equals("match") || game == null || whiteClock == null) return;
        JSONObject clock = game.optJSONObject("clock");
        if (clock == null) { whiteClock.setText("∞"); blackClock.setText("∞"); return; }
        JSONObject remaining = clock.optJSONObject("remaining"); if (remaining == null) return;
        String bottom = board.isFlipped() ? "b" : "w", top = bottom.equals("w") ? "b" : "w";
        long elapsed = clock.optBoolean("running") ? Math.max(0, SystemClock.elapsedRealtime() - receivedAt) : 0;
        long bottomMs = remaining.optLong(bottom) - (bottom.equals(clock.optString("active")) ? elapsed : 0);
        long topMs = remaining.optLong(top) - (top.equals(clock.optString("active")) ? elapsed : 0);
        whiteClock.setText(clockText(bottomMs)); blackClock.setText(clockText(topMs));
    }
    private String clockText(long ms) {
        long seconds = Math.max(0, (ms + 999) / 1000);
        if (seconds >= 86400) return seconds / 86400 + "d " + seconds % 86400 / 3600 + "h";
        return String.format(Locale.ROOT, "%d:%02d", seconds / 60, seconds % 60);
    }

    private void queuePremove(String from, String to) {
        Character piece = board.plannedPiece(from);
        if(piece == null || !board.potentialMove(from,to))return;
        final String expectedRoom=room;final int expectedRound=round;
        Runnable append = () -> appendPremove(from,to,"",piece,expectedRoom,expectedRound);
        if(Character.toLowerCase(piece)=='p'&&(to.endsWith("1")||to.endsWith("8")))
            new AlertDialog.Builder(this).setTitle(tr("ترقية البيدق","Promotion","Promotion"))
                .setItems(new String[]{"♕","♖","♗","♘"},(dialog,which)->appendPremove(from,to,new String[]{"q","r","b","n"}[which],piece,expectedRoom,expectedRound)).show();
        else append.run();
    }
    private void appendPremove(String from,String to,String promotion,char piece,String expectedRoom,int expectedRound){
        if(!room.equals(expectedRoom)||round!=expectedRound||game==null||!game.isNull("result")||actionBusy||game.optString("turn").equals(seat)&&game.optBoolean("joined"))return;
        int ply=game.optJSONArray("history").length()+(game.optString("turn").equals(seat)?0:1)+premoves.size()*2;
        premoves.add(NativeApi.json("from",from,"to",to,"promotion",promotion,"piece",String.valueOf(piece),"room",room,"round",round,"color",seat,"ply",ply));
        updateMatchViews();
    }
    private void runPremove(){
        if(premoves.isEmpty()||actionBusy||game==null)return;
        JSONObject move=premoves.get(0);int ply=game.optJSONArray("history").length();
        if(!move.optString("room").equals(room)||move.optInt("round")!=round||!move.optString("color").equals(seat)||!game.isNull("result")){premoves.clear();updateMatchViews();return;}
        if(ply<move.optInt("ply"))return;
        if(ply>move.optInt("ply")){premoves.clear();updateMatchViews();return;}
        if(!game.optBoolean("joined")||!game.optString("turn").equals(seat)||game.optLong("sceneUntil")>game.optLong("serverNow"))return;
        boolean legal=false;JSONArray moves=game.optJSONArray("legal");
        for(int i=0;moves!=null&&i<moves.length();i++){
            JSONObject m=moves.optJSONObject(i);String promotion=m.isNull("promotion")?"":m.optString("promotion");
            if(m.optString("from").equals(move.optString("from"))&&m.optString("to").equals(move.optString("to"))&&promotion.equals(move.optString("promotion"))){legal=true;break;}
        }
        if(!legal){premoves.clear();updateMatchViews();return;}
        premoves.remove(0);
        JSONObject payload=NativeApi.json("from",move.optString("from"),"to",move.optString("to"));
        if(!move.optString("promotion").isEmpty())try{payload.put("promotion",move.optString("promotion"));}catch(Exception ignored){}
        gameAction("move",payload,true);
    }

    private void sendMove(String from, String to) {
        JSONArray moves = game.optJSONArray("legal"); boolean promotion = false;
        for (int i = 0; moves != null && i < moves.length(); i++) { JSONObject move = moves.optJSONObject(i); if (from.equals(move.optString("from")) && to.equals(move.optString("to")) && !move.isNull("promotion") && !move.optString("promotion").isEmpty()) promotion = true; }
        if (promotion) new AlertDialog.Builder(this).setTitle(tr("ترقية البيدق", "Promotion", "Promotion"))
            .setItems(new String[]{"♕", "♖", "♗", "♘"}, (dialog, which) -> gameAction("move", NativeApi.json("from", from, "to", to, "promotion", new String[]{"q", "r", "b", "n"}[which]))).show();
        else gameAction("move", NativeApi.json("from", from, "to", to));
    }

    private void gameAction(String action, JSONObject extra) { gameAction(action, extra, false); }
    private void gameAction(String action, JSONObject extra, boolean fromPremove) {
        if (actionBusy || game == null) return;
        if(!fromPremove && java.util.Arrays.asList("move","resign","abort","cancel","rematch").contains(action))premoves.clear();
        JSONObject body = NativeApi.json("action", action, "room", room, "version", game.optInt("version"), "token", seatToken, "presence", true);
        java.util.Iterator<String> keys = extra.keys();
        try { while (keys.hasNext()) { String key = keys.next(); body.put(key, extra.get(key)); } } catch (Exception ignored) {}
        actionBusy = true; updateMatchViews(); String expected = room;
        api.post("/api/game", body, (data, failure) -> {
            actionBusy = false; if (!room.equals(expected)) return;
            if (failure != null) { premoves.clear(); message(failure); refreshGame(); updateMatchViews(); return; }
            applyGame(data.optJSONObject("state"));
        });
    }

    private void unlockRoom() {
        String id = room;
        EditText field = new EditText(this);
        field.setSingleLine();
        field.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        new AlertDialog.Builder(this).setTitle(tr("كلمة سر الغرفة", "Room password", "Mot de passe du salon"))
            .setView(field).setNegativeButton(tr("إلغاء", "Cancel", "Annuler"), null)
            .setPositiveButton(tr("افتح الغرفة", "Unlock room", "Déverrouiller"), (dialog, which) -> {
                if (!id.equals(room)) return;
                api.post("/api/game", NativeApi.json("action", "unlock", "room", id, "password", field.getText().toString()), (data, failure) -> {
                    if (!id.equals(room)) return;
                    if (failure != null) { message(failure); return; }
                    refreshGame();
                });
            }).show();
    }

    private void joinRoom(String id) {
        if (account != null) { submitRoomJoin(id, account.optString("displayName")); return; }
        if (game == null || !id.equals(room) || !game.optBoolean("guestJoin")) { login(); return; }
        inputDialog(tr("اسمك على الرقعة", "Your player name", "Votre nom"), "", name -> {
            if (name.length() < 2 || name.length() > 24) {
                message(tr("الاسم من حرفين لـ٢٤ حرف", "Use a name with 2–24 characters", "Saisissez un nom de 2 à 24 caractères"));
                return;
            }
            if (id.equals(room)) submitRoomJoin(id, name);
        });
    }

    private void submitRoomJoin(String id, String name) {
        api.post("/api/game", NativeApi.json("action", "join", "room", id, "name", name, "presence", true), (data, failure) -> {
            if (failure != null) { message(failure); return; }
            room = id; seat = data.optString("color"); seatToken = data.optString("token"); game = null; resultShown = false; round = 0;
            applyGame(data.optJSONObject("state")); renderMatch();
        });
    }

    private void matchTools() {
        if (game == null) return;
        java.util.List<String> labels = new java.util.ArrayList<>(); java.util.List<Runnable> actions = new java.util.ArrayList<>();
        labels.add(tr("شارك المباراة", "Share game", "Partager")); actions.add(this::shareRoom);
        if (!seat.isEmpty() && game.isNull("result")) {
            if (!game.optBoolean("joined")) { labels.add(tr("اقفل الغرفة", "Close room", "Fermer le salon")); actions.add(() -> gameAction("cancel", new JSONObject())); }
            else {
                JSONObject abort = game.optJSONObject("canAbort");
                labels.add(abort != null && abort.optBoolean(seat) ? tr("إلغاء المباراة", "Abort game", "Annuler") : tr("انسحاب", "Resign", "Abandonner"));
                String action = abort != null && abort.optBoolean(seat) ? "abort" : "resign";
                actions.add(() -> new AlertDialog.Builder(this).setTitle(tr("تأكيد", "Confirm", "Confirmer")).setMessage(labels.get(1)).setNegativeButton(tr("رجوع", "Back", "Retour"), null).setPositiveButton(tr("تأكيد", "Confirm", "Confirmer"), (dialog, which) -> gameAction(action, new JSONObject())).show());
                labels.add(tr("عرض / قبول التعادل", "Offer / accept draw", "Proposer / accepter la nulle")); actions.add(() -> gameAction("draw", new JSONObject()));
                labels.add(tr("إلغاء البري موف", "Cancel premove", "Annuler le précoup")); actions.add(() -> { premoves.clear(); updateMatchViews(); });
                if (account != null) { labels.add(tr("دردشة المباراة", "Game chat", "Discussion")); actions.add(this::chat); }
            }
        }
        if (game != null && !game.optBoolean("joined") && seat.isEmpty()) {
            labels.add(tr("انضم للمباراة", "Join game", "Rejoindre")); actions.add(() -> joinRoom(room));
        }
        if (game != null && !game.isNull("result")) {
            labels.add(tr("راجع المباراة", "Review game", "Revoir")); actions.add(() -> openReplay("/api/native-replay?room=" + room + "&round=" + round));
            if (!seat.isEmpty()) { labels.add(tr("ريماتش", "Rematch", "Revanche")); actions.add(() -> gameAction("rematch", new JSONObject())); }
        }
        new AlertDialog.Builder(this).setTitle(tr("أدوات المباراة", "Game tools", "Outils"))
            .setItems(labels.toArray(new String[0]), (dialog, which) -> actions.get(which).run()).show();
    }

    private void chat() {
        api.get("/api/chat?room=" + room, (data, failure) -> {
            if (failure != null) { message(failure); return; }
            JSONArray messages = data.optJSONArray("messages"); StringBuilder text = new StringBuilder();
            if (messages != null) for (int i = 0; i < messages.length(); i++) { JSONObject item = messages.optJSONObject(i); text.append(game.optJSONObject("names").optString(item.optString("color"))).append(": ").append(item.optString("body")).append('\n'); }
            new AlertDialog.Builder(this).setTitle(tr("الدردشة", "Chat", "Discussion")).setMessage(text.length() == 0 ? tr("لسه مفيش رسائل", "No messages", "Aucun message") : text.toString())
                .setNegativeButton(tr("رجوع", "Back", "Retour"), null).setPositiveButton(tr("اكتب رسالة", "Write message", "Écrire"), (dialog, which) ->
                    inputDialog(tr("رسالة", "Message", "Message"), "", value -> api.post("/api/chat", NativeApi.json("room", room, "body", value, "token", seatToken), (reply, issue) -> { if (issue != null) message(issue); else chat(); }))).show();
        });
    }
    private void shareRoom() { shareText(NativeApi.ORIGIN + "/?room=" + room + "&join=1"); }
    private void shareText(String value) { startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, value), "PharChess")); }

    private final Runnable tick = new Runnable() {
        long lastPoll;
        @Override public void run() {
            if (destroyed) return;
            if (searching) updateSearchStatus();
            updateClocks();
            long now = SystemClock.elapsedRealtime();
            if (!room.isEmpty() && (game == null || game.isNull("result") || (section.equals("match") && !seat.isEmpty())) && now - lastPoll >= 1500) { lastPoll = now; refreshGame(); }
            if (!room.isEmpty() && !seat.isEmpty() && game != null && game.isNull("result") && now - heartbeatAt >= 10000) {
                heartbeatAt = now;
                api.post("/api/game", NativeApi.json("action", "heartbeat", "room", room, "token", seatToken), (data, failure) -> {});
            }
            handler.postDelayed(this, 250);
        }
    };
}
