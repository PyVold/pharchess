package com.osamaaboelfath.pharaohchess;
import static org.junit.Assert.assertEquals;
import org.junit.Test;
public class LaunchUrlTest {
 @Test public void launcherUsesFullCanonicalSite() { assertEquals("https://pharchess.com/?source=android", LaunchUrl.resolve(null)); }
 @Test public void sameOriginNavigationPreservesInvitationsAndProfiles() {
  assertEquals("https://pharchess.com/?room=abcdef123456&join=1",LaunchUrl.resolve("https://pharchess.com/?room=abcdef123456&join=1"));
  assertEquals("https://pharchess.com/?section=profile",LaunchUrl.resolve("https://pharaoh-chess.osama-aboelfath.chatgpt.site/?section=profile"));
 }
 @Test public void customInvitationMapsToCanonicalApp() {assertEquals("https://pharchess.com/?room=abcdef123456&join=1&source=android",LaunchUrl.resolve("pharaohchess://room/abcdef123456"));}
 @Test public void foreignAndMalformedLaunchesNeverReceiveAppTrust() {
  for(String raw:new String[]{"http://pharchess.com/","https://pharchess.com.evil.test/","https://pharchess.com@evil.test/","https://evil.test/","javascript:alert(1)","https://pharchess.com:8443/","pharaohchess://room/invalid","%%%"})assertEquals(LaunchUrl.HOME,LaunchUrl.resolve(raw));
 }
}
