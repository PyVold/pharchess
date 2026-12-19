import { sqliteTable, text, integer, real, index, uniqueIndex, primaryKey } from 'drizzle-orm/sqlite-core';
export const rooms = sqliteTable('rooms', {
  id: text('id').primaryKey(),
  state: text('state').notNull(),
  version: integer('version').notNull().default(0),
});

export const challenges=sqliteTable('challenges',{
 roomId:text('room_id').primaryKey(),seconds:integer('seconds').notNull(),created:integer('created').notNull(),
},t=>[index('challenges_created_idx').on(t.created)]);
export const roomMessages=sqliteTable('room_messages',{
 id:text('id').primaryKey(),roomId:text('room_id').notNull(),color:text('color').notNull(),body:text('body').notNull(),created:integer('created').notNull(),
},t=>[index('messages_room_created_idx').on(t.roomId,t.created)]);

export const playerProfiles=sqliteTable('player_profiles',{
 userId:text('user_id').primaryKey(),displayName:text('display_name').notNull(),created:integer('created').notNull(),
});
export const playerRooms=sqliteTable('player_rooms',{
 id:text('id').primaryKey(),userId:text('user_id').notNull(),roomId:text('room_id').notNull(),color:text('color').notNull(),
},t=>[index('player_rooms_user_idx').on(t.userId)]);

// One durable entry per room/round. Independent of the bounded room archive.
export const matchResults=sqliteTable('match_results',{
 id:text('id').primaryKey(),roomId:text('room_id').notNull(),round:integer('round').notNull(),
 whiteUserId:text('white_user_id'),blackUserId:text('black_user_id'),
 result:text('result').notNull(),finished:integer('finished').notNull(),
 snapshot:text('snapshot').notNull(),
 category:text('category'),ratingNonce:text('rating_nonce'),whiteBefore:integer('white_before'),blackBefore:integer('black_before'),whiteDelta:integer('white_delta'),blackDelta:integer('black_delta'),ratingSystem:text('rating_system').notNull().default('elo'),
},t=>[index('results_white_idx').on(t.whiteUserId),index('results_black_idx').on(t.blackUserId),index('results_finished_idx').on(t.finished)]);

export const playerRatings=sqliteTable('player_ratings',{
 id:text('id').primaryKey(),userId:text('user_id').notNull(),category:text('category').notNull(),
 rating:integer('rating').notNull().default(1200),rd:real('rd'),lastRatedAt:integer('last_rated_at').notNull().default(0),games:integer('games').notNull().default(0),
 wins:integer('wins').notNull().default(0),draws:integer('draws').notNull().default(0),losses:integer('losses').notNull().default(0),
 version:integer('version').notNull().default(0),
},t=>[index('ratings_user_idx').on(t.userId),index('ratings_category_idx').on(t.category,t.rating)]);

export const socialProfiles=sqliteTable('social_profiles',{
 userId:text('user_id').primaryKey(),country:text('country').notNull().default(''),publicId:text('public_id').notNull().unique(),friendCode:text('friend_code').unique(),avatar:text('avatar').notNull().default('k'),bio:text('bio').notNull().default(''),seen:integer('seen').notNull().default(0),
});
export const friendships=sqliteTable('friendships',{
 id:text('id').primaryKey(),sender:text('sender').notNull(),recipient:text('recipient').notNull(),status:text('status').notNull().default('pending'),created:integer('created').notNull(),
},t=>[index('friends_recipient_idx').on(t.recipient),index('friends_sender_idx').on(t.sender)]);
export const blocks=sqliteTable('blocks',{
 id:text('id').primaryKey(),owner:text('owner').notNull(),target:text('target').notNull(),created:integer('created').notNull(),
},t=>[index('blocks_owner_target_idx').on(t.owner,t.target)]);
export const invitations=sqliteTable('invitations',{
 id:text('id').primaryKey(),sender:text('sender').notNull(),recipient:text('recipient').notNull(),roomId:text('room_id').notNull(),created:integer('created').notNull(),status:text('status').notNull().default('pending'),
},t=>[index('invitations_recipient_idx').on(t.recipient,t.created)]);
export const reports=sqliteTable('reports',{
 id:text('id').primaryKey(),reporter:text('reporter').notNull(),roomId:text('room_id').notNull(),round:integer('round'),reason:text('reason').notNull(),created:integer('created').notNull(),status:text('status').notNull().default('pending'),
},t=>[index('reports_created_idx').on(t.created)]);
export const matchOffers=sqliteTable('match_offers',{
 id:text('id').primaryKey(),a:text('a').notNull(),b:text('b').notNull(),aStarted:integer('a_started').notNull(),bStarted:integer('b_started').notNull(),seconds:integer('seconds').notNull(),increment:integer('increment').notNull(),expires:integer('expires').notNull(),status:text('status').notNull().default('pending'),aAccepted:integer('a_accepted').notNull().default(0),bAccepted:integer('b_accepted').notNull().default(0),
},t=>[index('match_offers_a_idx').on(t.a,t.aStarted),index('match_offers_b_idx').on(t.b,t.bStarted)]);
export const matchmaking=sqliteTable('matchmaking',{
 userId:text('user_id').primaryKey(),flexible:integer('flexible').notNull().default(0),displayName:text('display_name').notNull(),seconds:integer('seconds').notNull(),increment:integer('increment').notNull().default(0),rating:integer('rating').notNull(),created:integer('created').notNull(),seen:integer('seen').notNull(),roomId:text('room_id'),
},t=>[index('matchmaking_waiting_idx').on(t.seconds,t.seen)]);
export const requestLimits=sqliteTable('request_limits',{
 id:text('id').primaryKey(),window:integer('window').notNull(),count:integer('count').notNull(),
});

export const pushSubscriptions=sqliteTable('push_subscriptions',{
 endpoint:text('endpoint').primaryKey(),userId:text('user_id').notNull(),p256dh:text('p256dh').notNull().default(''),auth:text('auth').notNull().default(''),created:integer('created').notNull(),
},t=>[index('push_user_idx').on(t.userId)]);

export const roomSpectators=sqliteTable('room_spectators',{
 roomId:text('room_id').notNull(),viewer:text('viewer').notNull(),seen:integer('seen').notNull(),
},t=>[primaryKey({columns:[t.roomId,t.viewer]}),index('spectators_room_seen_idx').on(t.roomId,t.seen),index('spectators_seen_idx').on(t.seen)]);

export const roomPresence=sqliteTable('room_presence',{
 id:text('id').primaryKey(),roomId:text('room_id').notNull(),round:integer('round').notNull(),color:text('color').notNull(),seen:integer('seen').notNull(),
},t=>[index('presence_room_round_idx').on(t.roomId,t.round)]);

export const tournaments=sqliteTable('tournaments',{
 id:text('id').primaryKey(),state:text('state').notNull(),version:integer('version').notNull().default(0),created:integer('created').notNull(),
});
export const tournamentMessages=sqliteTable('tournament_messages',{
 id:text('id').primaryKey(),tournamentId:text('tournament_id').notNull(),userId:text('user_id').notNull(),body:text('body').notNull(),created:integer('created').notNull(),deleted:integer('deleted').notNull().default(0),
},t=>[index('tournament_messages_idx').on(t.tournamentId,t.created)]);

export const tournamentNotices=sqliteTable('tournament_notices',{
 id:text('id').primaryKey(),userId:text('user_id').notNull(),payload:text('payload').notNull(),created:integer('created').notNull(),readAt:integer('read_at').notNull().default(0),sent:integer('sent').notNull().default(0),attempts:integer('attempts').notNull().default(0),
},t=>[index('tournament_notices_pending_idx').on(t.sent,t.created)]);

export const maintenanceStatus=sqliteTable('maintenance_status',{id:text('id').primaryKey(),started:integer('started').notNull(),finished:integer('finished'),status:text('status').notNull()});

export const adminControls=sqliteTable('admin_controls',{userId:text('user_id').primaryKey(),playUntil:integer('play_until').notNull().default(0),chatUntil:integer('chat_until').notNull().default(0),reason:text('reason').notNull().default(''),note:text('note').notNull().default(''),updated:integer('updated').notNull()});
export const adminReviews=sqliteTable('admin_reviews',{matchId:text('match_id').primaryKey(),status:text('status').notNull().default('reviewing'),note:text('note').notNull(),reviewer:text('reviewer').notNull(),updated:integer('updated').notNull()});
export const adminAudit=sqliteTable('admin_audit',{id:text('id').primaryKey(),actor:text('actor').notNull(),action:text('action').notNull(),target:text('target').notNull(),detail:text('detail').notNull(),created:integer('created').notNull()},t=>[index('admin_audit_created_idx').on(t.created)]);
export const platformSettings=sqliteTable('platform_settings',{key:text('key').primaryKey(),value:text('value').notNull(),updated:integer('updated').notNull()});
export const playerDailyActivity=sqliteTable('player_daily_activity',{id:text('id').primaryKey(),userId:text('user_id').notNull(),day:text('day').notNull(),seen:integer('seen').notNull()},t=>[index('daily_activity_day_idx').on(t.day)]);

export const adminMembers=sqliteTable('admin_members',{userId:text('user_id').primaryKey(),role:text('role').notNull(),permissions:text('permissions').notNull(),updated:integer('updated').notNull(),updatedBy:text('updated_by').notNull()});

export const socialNotifications=sqliteTable('social_notifications',{id:text('id').primaryKey(),userId:text('user_id').notNull(),actor:text('actor').notNull(),type:text('type').notNull(),created:integer('created').notNull(),seen:integer('seen').notNull().default(0)},t=>[index('social_notifications_user_idx').on(t.userId,t.seen)]);

export const emailContacts=sqliteTable('email_contacts',{userId:text('user_id').primaryKey(),email:text('email').notNull(),name:text('name').notNull(),news:integer('news').notNull().default(0),tournaments:integer('tournaments').notNull().default(0),matches:integer('matches').notNull().default(0),token:text('token').notNull().unique(),updated:integer('updated').notNull()},t=>[index('email_contacts_email_idx').on(t.email)]);
export const emailSuppressions=sqliteTable('email_suppressions',{email:text('email').primaryKey(),reason:text('reason').notNull(),created:integer('created').notNull()});
export const emailCampaigns=sqliteTable('email_campaigns',{id:text('id').primaryKey(),subject:text('subject').notNull(),preheader:text('preheader').notNull(),document:text('document').notNull(),direction:text('direction').notNull(),category:text('category').notNull(),audience:text('audience').notNull(),status:text('status').notNull(),scheduled:integer('scheduled').notNull(),created:integer('created').notNull(),updated:integer('updated').notNull(),actor:text('actor').notNull()});
export const emailTemplates=sqliteTable('email_templates',{id:text('id').primaryKey(),name:text('name').notNull(),subject:text('subject').notNull(),preheader:text('preheader').notNull(),document:text('document').notNull(),direction:text('direction').notNull(),category:text('category').notNull(),updated:integer('updated').notNull()});
export const emailDeliveries=sqliteTable('email_deliveries',{id:text('id').primaryKey(),campaignId:text('campaign_id').notNull(),userId:text('user_id').notNull(),email:text('email').notNull(),name:text('name').notNull(),token:text('token').notNull(),status:text('status').notNull(),attempts:integer('attempts').notNull().default(0),next:integer('next').notNull().default(0),lease:integer('lease').notNull().default(0),started:integer('started').notNull().default(0),providerId:text('provider_id'),error:text('error').notNull().default(''),updated:integer('updated').notNull()},t=>[index('email_delivery_pending_idx').on(t.status,t.next),index('email_delivery_campaign_idx').on(t.campaignId)]);

export const playerRewards=sqliteTable('player_rewards',{userId:text('user_id').primaryKey(),title:text('title').notNull().default(''),skin:text('skin').notNull().default(''),badge:text('badge').notNull().default('auto')});

export const gameReviews=sqliteTable('game_reviews',{
 id:text('id').primaryKey(),userId:text('user_id').notNull(),gameKey:text('game_key').notNull(),day:text('day').notNull(),source:text('source').notNull().default('daily'),created:integer('created').notNull(),lease:text('lease').notNull(),result:text('result'),
},t=>[index('game_reviews_user_day_idx').on(t.userId,t.day),index('game_reviews_day_idx').on(t.day,t.userId)]);

export const sharedGames=sqliteTable('shared_games',{
 id:text('id').primaryKey(),owner:text('owner').notNull(),gameKey:text('game_key').notNull(),pgn:text('pgn').notNull(),created:integer('created').notNull(),
},t=>[index('shared_games_owner_key_idx').on(t.owner,t.gameKey)]);

export const playerMemberships=sqliteTable('player_memberships',{userId:text('user_id').primaryKey(),tier:text('tier').notNull(),expires:integer('expires').notNull().default(0),updated:integer('updated').notNull()});
export const benefitGrants=sqliteTable('benefit_grants',{id:text('id').primaryKey(),userId:text('user_id').notNull(),kind:text('kind').notNull(),setId:text('set_id').notNull().default(''),amount:integer('amount').notNull().default(0),expires:integer('expires').notNull().default(0),reason:text('reason').notNull(),revoked:integer('revoked').notNull().default(0),created:integer('created').notNull()},t=>[index('benefit_grants_user_idx').on(t.userId)]);

// Product usage records contain counters and feature metadata only, never custom positions.
export const usageEvents=sqliteTable('usage_events',{
 id:text('id').primaryKey(),kind:text('kind').notNull(),target:text('target').notNull().default(''),mode:text('mode').notNull().default(''),userId:text('user_id'),visitor:text('visitor').notNull(),day:text('day').notNull(),created:integer('created').notNull(),
},t=>[index('usage_events_day_kind_idx').on(t.day,t.kind),index('usage_events_user_day_idx').on(t.userId,t.day)]);
export const usageSearches=sqliteTable('usage_searches',{
 id:text('id').primaryKey(),userId:text('user_id').notNull(),day:text('day').notNull(),started:integer('started').notNull(),finished:integer('finished'),seconds:integer('seconds').notNull(),increment:integer('increment').notNull().default(0),status:text('status').notNull().default('waiting'),roomId:text('room_id'),
},t=>[index('usage_searches_day_idx').on(t.day),index('usage_searches_status_idx').on(t.status,t.started),index('usage_searches_user_started_idx').on(t.userId,t.started)]);

export const botPlayers=sqliteTable('bot_players',{
 userId:text('user_id').primaryKey(),strength:integer('strength').notNull(),enabled:integer('enabled').notNull().default(1),roomId:text('room_id'),lastPlayed:integer('last_played').notNull().default(0),
},t=>[index('bot_players_available_idx').on(t.enabled,t.roomId,t.lastPlayed)]);

export const teamRooms = sqliteTable('team_rooms', {
  id: text('id').primaryKey(),
  state: text('state').notNull(),
  version: integer('version').notNull().default(0),
});

export const directMessages=sqliteTable('direct_messages',{
 sequence:integer('sequence').primaryKey({autoIncrement:true}),
 thread:text('thread').notNull(),
 sender:text('sender').notNull(),
 recipient:text('recipient').notNull(),
 nonce:text('nonce').notNull(),
 body:text('body').notNull(),
 replyTo:integer('reply_to'),
 created:integer('created').notNull(),
},t=>[
 index('direct_messages_thread_idx').on(t.thread,t.sequence),
 index('direct_messages_recipient_idx').on(t.recipient,t.thread,t.sequence),
 uniqueIndex('direct_messages_nonce_idx').on(t.sender,t.nonce),
]);

export const directMessageState=sqliteTable('direct_message_state',{
 userId:text('user_id').notNull(),
 thread:text('thread').notNull(),
 lastRead:integer('last_read').notNull().default(0),
 muted:integer('muted').notNull().default(0),
},t=>[primaryKey({columns:[t.userId,t.thread]})]);

export const sprintResults=sqliteTable('sprint_results',{
 race:text('race').notNull(),
 player:text('player').notNull(),
 userId:text('user_id').references(()=>playerProfiles.userId,{onDelete:'cascade'}),
 score:integer('score').notNull(),
 finished:integer('finished').notNull(),
},t=>[
 primaryKey({columns:[t.race,t.player]}),
 index('sprint_user_idx').on(t.userId),
 index('sprint_rank_idx').on(t.race,t.score,t.finished),
]);
