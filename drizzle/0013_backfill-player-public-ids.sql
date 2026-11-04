-- Existing profiles receive random public identifiers without inventing last-seen timestamps.
INSERT OR IGNORE INTO social_profiles(user_id,public_id,seen)
SELECT p.user_id,lower(hex(randomblob(4)))||'-'||lower(hex(randomblob(2)))||'-4'||substr(lower(hex(randomblob(2))),2)||'-8'||substr(lower(hex(randomblob(2))),2)||'-'||lower(hex(randomblob(6))),0
FROM player_profiles p WHERE NOT EXISTS(SELECT 1 FROM social_profiles s WHERE s.user_id=p.user_id);
