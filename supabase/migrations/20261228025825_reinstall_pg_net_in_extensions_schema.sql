BEGIN;

-- Keep diagnostic responses while recreating pg_net in the supported schema.
-- Lock both extension tables so workers cannot change the queue during the swap.
LOCK TABLE net.http_request_queue, net._http_response IN ACCESS EXCLUSIVE MODE;

DO $assert_empty_pg_net_queue$
BEGIN
  IF EXISTS (SELECT 1 FROM net.http_request_queue) THEN
    RAISE EXCEPTION 'pg_net has pending requests; refusing to recreate the extension';
  END IF;
END;
$assert_empty_pg_net_queue$;

-- Store responses as JSONB so the temporary backup has no dependency on
-- extension-owned enum or composite types that DROP EXTENSION will remove.
CREATE TEMP TABLE pg_net_http_response_backup (
  payload jsonb NOT NULL
) ON COMMIT DROP;

INSERT INTO pg_temp.pg_net_http_response_backup(payload)
SELECT to_jsonb(response_row)
FROM net._http_response AS response_row;

DROP EXTENSION pg_net;
CREATE EXTENSION pg_net WITH SCHEMA extensions;

DO $verify_pg_net$
BEGIN
  IF pg_catalog.to_regclass('net.http_request_queue') IS NULL
     OR pg_catalog.to_regclass('net._http_response') IS NULL THEN
    RAISE EXCEPTION 'pg_net did not recreate its net queue objects';
  END IF;
END;
$verify_pg_net$;

INSERT INTO net._http_response
SELECT (jsonb_populate_record(NULL::net._http_response, payload)).*
FROM pg_temp.pg_net_http_response_backup;

COMMIT;
