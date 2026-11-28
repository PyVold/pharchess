ALTER TABLE player_ratings ADD COLUMN rd real;
--> statement-breakpoint
ALTER TABLE player_ratings ADD COLUMN last_rated_at integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE match_results ADD COLUMN black_delta integer;
--> statement-breakpoint
ALTER TABLE match_results ADD COLUMN rating_system text NOT NULL DEFAULT 'elo';
--> statement-breakpoint
UPDATE match_results SET black_delta=-white_delta WHERE white_delta IS NOT NULL;
--> statement-breakpoint
UPDATE player_ratings SET last_rated_at=COALESCE((SELECT MAX(finished) FROM match_results m WHERE m.category=player_ratings.category AND m.rating_nonce IS NOT NULL AND (m.white_user_id=player_ratings.user_id OR m.black_user_id=player_ratings.user_id)),0);
