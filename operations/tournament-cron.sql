-- The secret must already exist in Vault and Sites. Never put it in this file.
-- Re-running cron.schedule with this name updates the same job.
select cron.schedule(
  'pharchess-tournament-maintenance',
  '* * * * *',
  $job$
    select net.http_post(
      url := 'https://pharchess.com/api/maintenance',
      headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='pharchess_tournament_cron')),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    );
  $job$
);
-- Response bodies contain only operational status. Never select request headers.
-- Inspect net._http_response by request id and cron.job_run_details by job id.
